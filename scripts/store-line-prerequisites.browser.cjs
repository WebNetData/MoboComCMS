const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/line-prerequisite.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['configure', 'ready'].includes(stage))
const folder = 'var/professional/line-prerequisite-browser'
fs.mkdirSync(folder, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, viewport: { width: stage === 'ready' ? 390 : 1440, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce' })
    await context.addCookies(f.staff)
    await context.addCookies([{ name: 'theme', value: stage === 'ready' ? 'light' : 'dark', url: f.baseURL }])
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') && !/^\/api\/(auth\/|me$|admin\/store\/orders\/\d+(?:\/(?:lines|files)(?:\/\d+)?)?$)/.test(url.pathname)) return route.abort()
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`/admin/store/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
    const panel = page.getByRole('region', { name: 'تحویل هر کالای مجازی' })
    const row = panel.locator('ul').first().locator(':scope > li').filter({ has: page.getByText('ردیف مقصد آزمایشی', { exact: true }) })
    const deliver = row.getByRole('button', { name: 'ثبت تحویل این کالا' })
    if (stage === 'configure') {
      await row.getByText('تنظیم پیش‌نیاز تحویل', { exact: true }).click()
      await row.getByLabel('مرحلهٔ لازم').selectOption('verification')
      await row.getByLabel('ردیف لازم').selectOption(String(f.firstLine))
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith(`/lines/${f.secondLine}`) && item.request().method() === 'PATCH'),
        row.getByRole('button', { name: 'ذخیرهٔ پیش‌نیاز' }).click(),
      ])
      assert.equal(response.status(), 200, response.status() === 200 ? undefined : await response.text())
      await row.getByText('ابتدا مرحلهٔ پیش‌نیاز را تکمیل کنید').waitFor()
      assert(await deliver.isDisabled())
      await row.getByText('تنظیم پیش‌نیاز تحویل', { exact: true }).click()
      assert.equal(await row.getByLabel('مرحلهٔ لازم').inputValue(), 'verification')
      assert.equal(await row.getByLabel('ردیف لازم').inputValue(), String(f.firstLine))
    } else {
      await row.getByLabel('پیش‌نیازهای تحویل').waitFor()
      assert(await deliver.isEnabled())
      await deliver.click()
      await row.getByRole('button', { name: 'ثبت نهایی تحویل' }).waitFor()
    }

    await page.evaluate(source => {
      const script = document.createElement('script')
      script.nonce = document.querySelector('script[nonce]')?.nonce || ''
      script.textContent = source
      document.head.appendChild(script)
    }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
    const violations = await panel.evaluate(root => window.axe.run(root, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    }).then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await panel.screenshot({ path: `${folder}/${stage}.png`, animations: 'disabled' })
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    fs.writeFileSync(`${folder}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    console.log('Verified line prerequisite', stage)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
