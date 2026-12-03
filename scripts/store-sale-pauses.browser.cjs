const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { chromium } = require('playwright')
const f = JSON.parse(fs.readFileSync('var/professional/sale-pauses.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const scope = process.argv[2]
assert(['pause','buyer','resume','reopened'].includes(scope))
const staff = scope === 'pause' || scope === 'resume'
const out = 'var/professional/sale-pauses-browser'
fs.mkdirSync(out, { recursive: true })
const result = { scope, views: [], apiErrors: [], pageErrors: [] }
const notice = 'سرویس آزمایشی برای بررسی موقت در دسترس نیست.'

async function view(page, region, name) {
  await region.waitFor()
  await page.evaluate(source => {
    const script = document.createElement('script')
    script.nonce = document.querySelector('script[nonce]')?.nonce || ''
    script.textContent = source
    document.head.appendChild(script)
  }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
  const violations = await region.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    .then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  await region.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' })
  result.views.push({ name, overflow, violations })
  assert.deepEqual(violations, [], name); assert(!overflow, name)
  console.log('Checked', name)
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', viewport: { width: 1440, height: 980 } })
    await context.addCookies(staff ? f.adminCookies : f.buyerCookies)
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    page.on('pageerror', error => result.pageErrors.push(error.message))
    page.on('response', r => { if (r.status() >= 500 && new URL(r.url()).pathname.startsWith('/api/')) result.apiErrors.push(new URL(r.url()).pathname) })
    const save = async (endpoint, run) => {
      const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith(endpoint) && r.request().method() === 'POST'), run()])
      assert.equal(response.status(), 200, await response.text())
      return response.json()
    }
    if (staff) {
      await page.goto(`/admin/store/products/${f.productId}`, { waitUntil: 'domcontentloaded' })
      const panel = page.locator('#sa-sale-pauses')
      await panel.getByLabel('محدودهٔ توقف').selectOption(String(f.variants[0].id))
      const endpoint = `/api/admin/store/products/${f.productId}/sale-pauses`
      if (scope === 'pause') {
        await panel.getByLabel('پیام قابل مشاهده برای خریدار').fill(notice)
        const body = await save(endpoint, () => panel.getByRole('button', { name: 'ثبت توقف فروش' }).click())
        assert.deepEqual(body.rules, [{ variantId: f.variants[0].id, notice, until: null }])
        await panel.getByText('توقف فروش ثبت شد.', { exact: true }).waitFor()
        await view(page, panel, 'staff-pause-light')
      } else {
        assert.equal(await panel.getByLabel('پیام قابل مشاهده برای خریدار').inputValue(), notice)
        const body = await save(endpoint, () => panel.getByRole('button', { name: 'برداشتن توقف' }).click())
        assert.deepEqual(body.rules, [])
        await panel.getByText('توقف فروش این گزینه برداشته شد.', { exact: true }).waitFor()
        await view(page, panel, 'staff-resumed-light')
      }
    } else {
      for (const [width, theme] of scope === 'buyer' ? [[1440,'dark'],[390,'light']] : [[390,'dark']]) {
        await page.setViewportSize({ width, height: 980 })
        await context.addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
        await page.goto('/products/' + f.slug, { waitUntil: 'domcontentloaded' })
        const box = page.locator('.sx-buy')
        await page.waitForFunction(() => [...document.querySelectorAll('.sx-buy button')].some(button => button.textContent.trim() === 'افزودن به سبد خرید' && !button.disabled))
        await box.getByRole('button', { name: new RegExp(f.variants[0].name) }).click()
        const add = box.getByRole('button', { name: 'افزودن به سبد خرید', exact: true })
        if (scope === 'buyer') {
          await box.getByText(notice, { exact: false }).waitFor()
          await add.waitFor({ state: 'hidden' })
        } else {
          await add.waitFor()
          assert.equal(await box.getByText(notice, { exact: false }).count(), 0)
        }
        await view(page, box, `shop-${scope}-${width}-${theme}`)
      }
      if (scope === 'buyer') {
        const box = page.locator('.sx-buy')
        await box.getByRole('button', { name: f.variants[1].name, exact: true }).click()
        const added = await save('/api/cart', () => box.getByRole('button', { name: 'افزودن به سبد خرید', exact: true }).click())
        assert.equal(added.cart.lines.length, 2)
        assert.equal(added.cart.lines.find(row => row.variantId === f.variants[0].id).issue, notice)
        assert.equal(added.cart.lines.find(row => row.variantId === f.variants[1].id).issue, '')
      }
      await page.goto('/cart', { waitUntil: 'domcontentloaded' })
      const combined = page.locator('main')
      await combined.getByText(f.variants[0].name, { exact: true }).waitFor()
      if (scope === 'buyer') await combined.getByText(notice, { exact: true }).waitFor()
      else assert.equal(await combined.getByText(notice, { exact: true }).count(), 0)
    }
    assert.deepEqual(result.apiErrors, [])
    assert.deepEqual(result.pageErrors, [])
  } finally {
    fs.writeFileSync(path.join(out, scope + '.json'), JSON.stringify(result, null, 2))
    await browser.close()
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
