const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { chromium } = require('playwright')
const f = JSON.parse(fs.readFileSync('var/professional/accounts.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const scope = process.argv[2]
const out = 'var/professional/accounts-browser'
fs.mkdirSync(out, { recursive: true })
const result = { scope, views: [], errors: [], serverErrors: [] }
async function view(page, name, selector) {
  await page.evaluate(source => {
    const script = document.createElement('script')
    script.nonce = document.querySelector('script[nonce]')?.nonce || ''
    script.textContent = source
    document.head.appendChild(script)
  }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
  const region = page.locator(selector).first()
  await region.waitFor()
  const violations = await region.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }).then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  await region.screenshot({path: path.join(out, name + '.png'), animations: 'disabled'})
  result.views.push({ name, overflow, violations })
  assert.deepEqual(violations, [], name); assert(!overflow, name)
  console.log('Checked', name)
}
async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', viewport: { width: 1440, height: 980 } })
    await context.addCookies(['staff', 'deliver', 'delivery-view'].includes(scope) ? f.adminCookies : f.buyerCookies)
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(45000); page.setDefaultNavigationTimeout(120000)
    page.on('pageerror', e => result.errors.push(e.message))
    page.on('response', r => { if (r.status() >= 500 && new URL(r.url()).pathname.startsWith('/api/')) result.serverErrors.push(new URL(r.url()).pathname) })
    const write = (url, method, run) => Promise.all([page.waitForResponse(r => r.url().endsWith(url) && r.request().method() === method), run()]).then(([r]) => r)
    const post = (url, run) => write(url, 'POST', run)
    const theme = async (width, value) => {
      await page.setViewportSize({ width, height: 980 })
      await context.addCookies([{ name: 'theme', value, url: f.baseURL }])
    }
    if (scope === 'purchase') {
      await page.goto('/products/' + f.slug, { waitUntil: 'domcontentloaded' })
      const box = page.locator('.sx-buy')
      const mode = box.getByLabel('ثبت اطلاعات برای حساب جداگانه')
      await mode.check()
      const fill = async name => {
        await box.getByLabel('ایمیل حساب آزمایشی').fill(name + '@example.invalid')
        await box.getByLabel('رمز حساب آزمایشی').fill('synthetic-browser-' + name)
      }
      await fill('one')
      let lostBody
      await page.route('**/api/cart', async route => {
        if (route.request().method() !== 'POST') return route.continue()
        lostBody = route.request().postDataJSON()
        const upstream = await route.fetch()
        assert.equal(upstream.status(), 200)
        await route.abort()
      }, { times: 1 })
      await box.getByRole('button', { name: 'افزودن به سبد خرید', exact: true }).click()
      const retry = box.getByRole('button', { name: 'ارسال دوبارهٔ همان درخواست' })
      await retry.waitFor()
      assert(await box.getByLabel('رمز حساب آزمایشی').isDisabled())
      const replay = await post('/api/cart', () => retry.click())
      assert.equal(replay.status(), 200)
      assert.deepEqual(replay.request().postDataJSON(), lostBody)
      assert.equal((await replay.json()).cart.lines.length, 1)
      await box.getByText('حساب جداگانه به سبد خرید اضافه شد').waitFor()
      assert.equal(await box.getByLabel('رمز حساب آزمایشی').inputValue(), '')
      await view(page, 'product-desktop-light', '.sx-buy')
      await box.getByRole('button', { name: 'افزودن دوباره' }).click()
      if (!await mode.isChecked()) await mode.check()
      await fill('two')
      const added = await post('/api/cart', () => box.getByRole('button', { name: 'افزودن به سبد خرید', exact: true }).click())
      assert.equal(added.status(), 200)
      assert.deepEqual((await added.json()).cart.lines.map(l => l.accountLabel), ['حساب ۱', 'حساب ۲'])
    }
    if (scope === 'purchase' || scope === 'review') {
      for (const [width, value] of [[1440, 'dark'], [390, 'light'], [1440, 'light']]) {
        await theme(width, value)
        await page.goto('/checkout/cart', { waitUntil: 'domcontentloaded' })
        await page.getByText('از کیف پول', { exact: true }).waitFor()
        await page.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).click()
        const dialog = page.getByRole('dialog', { name: 'آخرین نگاه به سفارش' })
        await dialog.waitFor()
        await dialog.getByText('روش پرداخت:', { exact: false }).waitFor()
        for (const label of ['حساب ۱', 'حساب ۲']) await dialog.getByRole('heading', { name: new RegExp(label) }).waitFor()
        assert(!await dialog.getByText(/synthetic-browser-/).count())
        await view(page, `review-${width}-${value}`, 'dialog[open]')
      }
      const paid = await post('/api/cart/checkout', () => page.getByRole('button', { name: 'تأیید و ثبت سفارش' }).click())
      assert.equal(paid.status(), 200)
      const body = await paid.json()
      assert.equal(body.paid, true)
      fs.writeFileSync(path.join(out, 'order-id.txt'), String(body.orderId))
      console.log('Browser placed the paid two-account order')
    }
    if (scope === 'staff') {
      await page.goto('/admin/store/orders/' + f.orderId, { waitUntil: 'domcontentloaded' })
      const picker = page.getByLabel('حساب مربوط به درخواست امن')
      await picker.waitFor()
      const section = page.locator(`section[aria-labelledby="secure-title-${f.orderId}"]`)
      const endpoint = `/api/admin/store/orders/${f.orderId}/secure-requests`
      assert.equal(await picker.locator('option').count(), 3)
      await picker.selectOption(String(f.lineIds[0]))
      await section.getByLabel('چه چیزی از مشتری لازم است؟').fill('کد آزمایشی ورود حساب اول')
      await view(page, 'staff-account-picker-desktop', `section[aria-labelledby="secure-title-${f.orderId}"]`)
      const open = await post(endpoint, () => section.getByRole('button', { name: 'درخواست از مشتری' }).click())
      assert.equal(open.status(), 201)
      assert.equal((await open.json()).request.lineId, f.lineIds[0])
      await picker.selectOption(String(f.lineIds[1]))
      await section.getByLabel('چه چیزی از مشتری لازم است؟').fill('کد آزمایشی ورود حساب دوم')
      const other = await post(endpoint, () => section.getByRole('button', { name: 'درخواست از مشتری' }).click())
      assert.equal(other.status(), 201)
      assert.equal((await other.json()).request.lineId, f.lineIds[1])
    }
    if (scope === 'buyer') {
      await theme(390, 'dark')
      await page.goto('/dashboard/orders/' + f.orderId, { waitUntil: 'domcontentloaded' })
      const account1 = page.getByText('حساب ۱', { exact: true })
      await account1.first().waitFor()
      await page.getByText('حساب ۲', { exact: true }).first().waitFor()
      const section = page.locator('#order-secure-input')
      const endpoint = `/api/store/orders/${f.orderId}/secure-requests`
      await section.getByText('کد آزمایشی ورود حساب اول', { exact: true }).waitFor()
      await view(page, 'buyer-order-mobile-dark', '#order-secure-input')
      for (const [which, code] of [['اول', '013244'], ['دوم', '036655']]) {
        const row = section.locator('li').filter({ hasText: 'کد آزمایشی ورود حساب ' + which })
        await row.getByLabel('کد یک‌بارمصرف').fill(code)
        const response = await post(endpoint, () => row.getByRole('button', { name: 'ارسال امن' }).click())
        assert.equal(response.status(), 200)
        assert(!(await response.text()).includes(code))
      }
    }
    if (scope === 'deliver' || scope === 'delivery-view') {
      await page.goto('/admin/store/orders/' + f.orderId, { waitUntil: 'domcontentloaded' })
      const lines = page.locator('[aria-labelledby="line-delivery-title"]')
      const row = lines.locator('li').filter({ has: page.getByText('حساب ۱', { exact: true }) })
      if (scope === 'deliver') {
        await row.getByRole('button', { name: 'ثبت تحویل این کالا' }).click()
        await row.getByLabel('توضیح برای خریدار', { exact: false }).fill('نتیجهٔ آزمایشی حساب اول')
        const committed = await post(`/api/admin/store/orders/${f.orderId}/lines/${f.lineIds[0]}`, () => row.getByRole('button', { name: 'ثبت نهایی تحویل' }).click())
        assert(committed.ok(), await committed.text())
      }
      await row.getByText('تحویل شده', { exact: true }).waitFor()
      const sibling = lines.locator('li').filter({ has: page.getByText('حساب ۲', { exact: true }) })
      await sibling.getByRole('button', { name: 'ثبت تحویل این کالا' }).waitFor()
      await view(page, 'staff-independent-delivery', '[aria-labelledby="line-delivery-title"]')
      if (scope === 'delivery-view') {
        await theme(390, 'dark')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await row.getByText('تحویل شده', { exact: true }).waitFor()
        await view(page, 'staff-independent-delivery-390-dark', '[aria-labelledby="line-delivery-title"]')
      }
    }
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.serverErrors, [])
  } finally {
    fs.writeFileSync(path.join(out, scope + '.json'), JSON.stringify(result, null, 2))
    await browser.close()
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
