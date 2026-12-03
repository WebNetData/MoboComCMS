const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/shipping-simulator.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const out = 'var/professional/shipping-simulator-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  const views = [], errors = []
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', reducedMotion: 'reduce' })
    await context.addCookies(f.cookies)
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    page.on('pageerror', error => errors.push(error.message))
    for (const [width, theme] of [[1440, 'light'], [390, 'dark']]) {
      await page.setViewportSize({ width, height: 980 })
      await context.addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
      await page.goto('/admin/shipping-carriers', { waitUntil: 'domcontentloaded' })
      const panel = page.locator('.cr-sim')
      await panel.getByLabel('مبنای محاسبه').selectOption('basket')
      await panel.getByLabel('استان مقصد').selectOption('مازندران')
      await panel.getByLabel('شهر مقصد').fill('قائم‌شهر')
      await panel.getByLabel('عرض مقصد (اختیاری)').fill('36.46')
      await panel.getByLabel('طول مقصد (اختیاری)').fill('52.86')
      await panel.getByLabel('نام کالای فیزیکی').fill(f.name)
      await panel.getByRole('button', { name: 'جست‌وجوی کالا' }).click()
      await panel.getByLabel('انتخاب کالا').selectOption(String(f.productId))
      await panel.getByRole('button', { name: 'افزودن به سبد آزمایشی' }).click()
      await panel.getByLabel('طرح ' + f.name).selectOption(String(f.variantId))
      await panel.getByLabel('تعداد ' + f.name).fill('2')
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/admin/shipping/simulator') && item.request().method() === 'POST'),
        panel.getByRole('button', { name: 'محاسبهٔ سبد آزمایشی' }).click(),
      ])
      assert.equal(response.status(), 200, await response.text())
      const quote = await response.json()
      assert.equal(quote.subtotal, 7000)
      assert.equal(quote.options.find(item => item.carrierId === 'sim-courier').free, true)
      assert.equal(quote.options.find(item => item.carrierId === 'sim-freight').total, 7100)
      await panel.getByText('جمع کالاها', { exact: false }).waitFor()
      await page.evaluate(source => {
        const script = document.createElement('script')
        script.nonce = document.querySelector('script[nonce]')?.nonce || ''
        script.textContent = source
        document.head.appendChild(script)
      }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
      const violations = await panel.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
        .then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
      const name = `simulator-${width}-${theme}`
      await panel.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' })
      views.push({ name, overflow, violations })
      assert.deepEqual(violations, [], name); assert(!overflow, name)
      console.log('Verified', name)
    }
    assert.deepEqual(errors, [])
  } finally {
    fs.writeFileSync(`${out}/views.json`, JSON.stringify({ views, errors }, null, 2))
    await browser.close()
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
