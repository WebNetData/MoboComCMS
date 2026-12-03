const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/file-integrity.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const scope = process.argv[2]
assert(['catalog', 'order'].includes(scope))
const out = 'var/professional/file-integrity-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  const views = [], errors = []
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', reducedMotion: 'reduce' })
    await context.addCookies(f.adminCookies)
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.on('pageerror', error => errors.push(error.message))
    for (const [width, theme] of [[1440, 'light'], [390, 'dark']]) {
      await page.setViewportSize({ width, height: 980 })
      await context.addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
      await page.goto(scope === 'catalog' ? `/admin/store/products/${f.productId}` : `/admin/store/orders/${f.orderId}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
      let panel
      if (scope === 'catalog') {
        panel = page.getByRole('region', { name: 'فایل‌های فروشی محصول' })
        await panel.getByText('فایل سالم است', { exact: false }).waitFor()
      } else {
        const summary = page.getByText('سلامت فایل‌های سفارش', { exact: true })
        panel = page.locator('details').filter({ has: summary })
        await page.waitForFunction(() => [...document.querySelectorAll('summary')].some(s => s.textContent === 'سلامت فایل‌های سفارش'))
        await summary.click()
        await panel.getByText('محتوای فایل با نسخهٔ بارگذاری‌شده متفاوت است', { exact: false }).waitFor()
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
      const name = `${scope}-${width}-${theme}`
      await panel.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' })
      views.push({ name, violations, overflow })
      assert.deepEqual(violations, [], name)
      assert(!overflow, name)
    }
    assert.deepEqual(errors, [])
  } finally {
    fs.writeFileSync(`${out}/${scope}.json`, JSON.stringify({ views, errors }, null, 2))
    await browser.close()
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
