const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/preorder.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const stage = process.argv[2]
assert(['admin', 'buy', 'owner', 'staff'].includes(stage))
const out = 'var/professional/preorder-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  const views = [], errors = []
  async function check(page, panel, name) {
    await page.evaluate(source => {
      const script = document.createElement('script')
      script.nonce = document.querySelector('script[nonce]')?.nonce || ''
      script.textContent = source
      document.head.appendChild(script)
    }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
    const violations = await panel.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await panel.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' })
    views.push({ name, violations, overflow })
    assert.deepEqual(violations, [], name); assert(!overflow, name)
  }
  try {
    const staff = stage === 'admin' || stage === 'staff'
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', reducedMotion: 'reduce', viewport: { width: staff ? 1440 : 390, height: 980 } })
    await context.addCookies(staff ? f.adminCookies : f.buyerCookies)
    await context.addCookies([{ name: 'theme', value: staff ? 'light' : 'dark', url: f.baseURL }])
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    page.on('pageerror', error => errors.push(error.message))
    const submit = async (endpoint, action, method = 'POST') => {
      const [response] = await Promise.all([page.waitForResponse(item => new URL(item.url()).pathname === endpoint && item.request().method() === method), action()])
      assert.equal(response.status(), 200, await response.text())
      return response.json()
    }
    if (stage === 'admin') {
      await page.goto(`/admin/store/products/${f.productId}`, { waitUntil: 'domcontentloaded' })
      const panel = page.locator('#sa-purchase-info')
      await page.getByRole('region', { name: 'فایل‌های فروشی محصول' }).waitFor()
      await panel.getByLabel('دریافت پیش‌سفارش').check()
      await panel.getByLabel('تاریخ برآورد آماده‌سازی').fill(f.preorder.expectedOn)
      await panel.getByLabel('شرایط تأخیر و انصراف').fill(f.preorder.delayPolicy)
      await submit('/api/admin/cms', () => page.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click(), 'PATCH')
      await page.getByText('تغییرات ذخیره شد', { exact: true }).waitFor()
      await check(page, panel.getByRole('group', { name: 'پیش‌سفارش' }), 'admin')
    } else if (stage === 'buy') {
      await page.goto('/products/' + f.slug, { waitUntil: 'domcontentloaded' })
      const box = page.locator('.sx-buy')
      await box.getByText(f.preorder.delayPolicy, { exact: true }).waitFor()
      const add = box.getByRole('button', { name: 'افزودن پیش‌سفارش به سبد' })
      await submit('/api/cart', () => add.click())
      await check(page, box, 'product')
      await page.goto('/checkout/cart', { waitUntil: 'domcontentloaded' })
      await page.getByText('از کیف پول', { exact: true }).waitFor()
      await submit('/api/store/checkout-review', () => page.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).click())
      const dialog = page.getByRole('dialog', { name: 'آخرین نگاه به سفارش' })
      await dialog.getByText(f.preorder.delayPolicy, { exact: true }).waitFor()
      await check(page, dialog, 'review')
      const paid = await submit('/api/cart/checkout', () => dialog.getByRole('button', { name: 'تأیید و ثبت سفارش' }).click())
      assert(paid.paid)
    } else {
      await page.goto(`${staff ? '/admin/store' : '/dashboard'}/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
      const policy = page.getByText(f.preorder.delayPolicy, { exact: true })
      await policy.waitFor()
      await check(page, policy.locator('..'), stage)
    }
    assert.deepEqual(errors, [])
    console.log('Verified preorder', stage)
  } finally {
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ views, errors }, null, 2))
    await browser.close()
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
