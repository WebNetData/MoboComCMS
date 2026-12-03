const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/code-batch.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['recall', 'replace', 'buyer'].includes(stage))
const staff = stage !== 'buyer'
const out = 'var/professional/code-batch-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, viewport: { width: staff ? 1440 : 390, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce' })
    await context.addCookies(f[staff ? 'staff' : 'buyer'])
    await context.addCookies([{ name: 'theme', value: staff ? 'dark' : 'light', url: f.baseURL }])
    await context.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') &&
        !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$|admin\/cms$|admin\/store\/products\/\d+(?:\/codes)?$|store\/orders\/\d+\/lines\/\d+$)/.test(url.pathname)) {
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(staff ? `/admin/store/products/${f.productId}` : `/dashboard/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
    const batch = page.getByRole('region', { name: 'سری‌های کد' })
    const item = batch.locator('details').filter({ has: page.locator('summary').filter({ hasText: `سری ${f.batchId.toLocaleString('fa-IR')} ·` }) })
    if (staff) {
      await item.locator('summary').click()
      const action = stage === 'recall' ? 'recall-batch' : 'replace'
      if (stage === 'recall') await item.getByLabel('دلیل فراخوان سری', { exact: false }).selectOption('INVALID')
      const button = item.getByRole('button', { name: stage === 'recall' ? 'ثبت فراخوان این سری' : /جایگزینی کد سفارش/ })
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/codes') && item.request().method() === 'POST' && item.request().postDataJSON().action === action),
        button.click(),
      ])
      assert.equal(response.status(), 200, response.status() === 200 ? undefined : await response.text())
      if (stage === 'recall') await item.locator('summary').filter({ hasText: 'فراخوان شد' }).waitFor()
      else await item.getByText('پس گرفته شد', { exact: false }).waitFor()
    } else {
      await page.getByText('فراخوان کد سفارش', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'نمایش جزئیات تحویل', exact: true }).click()
      await page.getByText('SYNTHETIC-NEW-CODE', { exact: true }).first().waitFor()
      assert.equal(await page.getByText('SYNTHETIC-OLD-CODE', { exact: true }).count(), 0)
    }

    await page.evaluate(source => {
      const script = document.createElement('script')
      script.nonce = document.querySelector('script[nonce]')?.nonce || ''
      script.textContent = source
      document.head.appendChild(script)
    }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
    const panel = staff ? batch : page.locator('.sx-timeline').filter({ has: page.getByText('فراخوان کد سفارش', { exact: true }) })
    const violations = await panel.evaluate(root => window.axe.run(root, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    }).then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await panel.screenshot({ path: `${out}/${stage}.png`, animations: 'disabled' })
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    console.log('Verified code batch', stage)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
