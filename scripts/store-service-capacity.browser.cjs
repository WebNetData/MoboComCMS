const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/service-capacity.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['configure', 'available', 'queued'].includes(stage))
const out = 'var/professional/service-capacity-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const staff = stage === 'configure'
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', reducedMotion: 'reduce', viewport: { width: staff ? 1440 : 390, height: 980 } })
    await context.addCookies(staff ? f.adminCookies : f.buyerCookies)
    await context.addCookies([{ name: 'theme', value: staff ? 'light' : 'dark', url: f.baseURL }])
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(staff ? '/admin/store/orders' : '/products/' + f.slug, { waitUntil: 'domcontentloaded' })
    let panel
    if (staff) {
      await page.getByText('کارشناسان، ظرفیت و مراحل خدمت', { exact: true }).click()
      panel = page.locator('form').filter({ has: page.getByText(f.name, { exact: true }) }).filter({ has: page.getByLabel('نمایش وضعیت پذیرش در صفحهٔ محصول') })
      await panel.getByLabel('نمایش وضعیت پذیرش در صفحهٔ محصول').check()
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/admin/store/expert-operations') && item.request().method() === 'POST'),
        panel.getByRole('button', { name: 'ذخیرهٔ روند محصول' }).click(),
      ])
      assert.equal(response.status(), 200, await response.text())
      assert.equal((await response.json()).policy.templates.find(item => item.productId === f.productId).showCapacity, true)
    } else {
      panel = page.locator('.sx-buy')
      await panel.getByText(stage === 'available' ? 'کارشناس واجد شرایط ظرفیت دارد.' : 'ظرفیت فعلی تکمیل است و سفارش در صف قرار می‌گیرد.', { exact: false }).waitFor()
      await panel.getByRole('button', { name: 'افزودن به سبد خرید', exact: true }).waitFor()
      assert.equal(await panel.getByText('کارشناس ظرفیت آزمایشی').count(), 0)
    }
    await page.evaluate(source => {
      const script = document.createElement('script')
      script.nonce = document.querySelector('script[nonce]')?.nonce || ''
      script.textContent = source
      document.head.appendChild(script)
    }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
    const violations = await panel.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await panel.screenshot({ path: `${out}/${stage}.png`, animations: 'disabled' })
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    console.log('Verified capacity', stage)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
