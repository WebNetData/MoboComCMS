const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/file-recall.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['catalog', 'catalog-recalled', 'manual', 'buyer'].includes(stage))
const out = 'var/professional/file-recall-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const staff = stage !== 'buyer'
    const context = await browser.newContext({ baseURL: f.baseURL, viewport: { width: staff ? 1440 : 390, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce' })
    await context.addCookies(f[staff ? 'staff' : 'buyer'])
    await context.addCookies([{ name: 'theme', value: staff ? 'dark' : 'light', url: f.baseURL }])
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') &&
        !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$|admin\/cms$|admin\/store\/(?:products|orders)\/\d+(?:\/files)?$|store\/files\/\d+$|store\/orders\/\d+\/(?:files|lines)\/\d+$)/.test(url.pathname)) return route.abort()
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const catalogStage = stage.startsWith('catalog')
    const route = catalogStage ? `/admin/store/products/${f.productId}` : `${staff ? '/admin/store' : '/dashboard'}/orders/${f.orderId}`
    await page.goto(route, { waitUntil: 'domcontentloaded' })
    const catalogUrl = `/api/store/files/${f.catalogId}?order=${f.orderId}`
    const manualUrl = `/api/store/orders/${f.orderId}/files/${f.manualId}`
    let panel
    if (stage === 'catalog-recalled') {
      panel = page.getByRole('region', { name: 'فایل‌های فروشی محصول' })
      await panel.getByText('فراخوان‌شده', { exact: false }).first().waitFor()
    } else if (staff) {
      const buyer = await browser.newContext({ baseURL: f.baseURL })
      try {
        await buyer.addCookies(f.buyer)
        const download = await buyer.request.get(stage === 'catalog' ? catalogUrl : manualUrl)
        assert.equal(download.status(), 200)
        assert.equal(await download.text(), 'Synthetic recall fixture')
      } finally { await buyer.close() }
      if (stage === 'catalog') {
        panel = page.getByRole('region', { name: 'فایل‌های فروشی محصول' })
      } else {
        const summary = page.getByText('سلامت فایل‌های سفارش', { exact: true })
        panel = page.locator('details').filter({ has: summary })
        await summary.click()
      }
      await panel.getByText('فراخوان فایل', { exact: true }).click()
      await panel.getByLabel('دلیل فراخوان', { exact: false }).selectOption('CORRUPT')
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/files') && item.request().method() === 'POST'),
        panel.getByRole('button', { name: 'ثبت فراخوان این فایل', exact: true }).click(),
      ])
      assert.equal(response.status(), 200, response.status() === 200 ? undefined : await response.text())
      await panel.getByText('فراخوان‌شده', { exact: false }).first().waitFor()
    } else {
      assert.equal((await context.request.get(catalogUrl)).status(), 404)
      assert.equal((await context.request.get(manualUrl)).status(), 404)
      panel = page.locator('.sx-timeline')
      await panel.getByText('فراخوان فایل سفارش', { exact: true }).first().waitFor()
      assert.equal(await panel.getByText('فراخوان فایل سفارش', { exact: true }).count(), 2)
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
    await panel.screenshot({ path: `${out}/${stage}.png`, animations: 'disabled' })
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    console.log('Verified file recall', stage)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
