const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/shipment-consolidation.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['buyer', 'staff', 'first', 'second'].includes(stage))
const out = 'var/professional/shipment-consolidation-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const staff = stage === 'staff'
    const context = await browser.newContext({
      baseURL: f.baseURL, viewport: { width: staff ? 1440 : 390, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce',
    })
    await context.addCookies(f[staff ? 'manager' : 'buyer'])
    await context.addCookies([{ name: 'theme', value: staff || stage === 'second' ? 'dark' : 'light', url: f.baseURL }])
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') && !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$|store\/orders\/\d+\/shipment-consolidation$|admin\/cms$|admin\/store\/orders\/\d+$|admin\/shipping\/(?:carriers$|shipments(?:\/\d+)?$|orders\/\d+\/consolidation$))/.test(url.pathname)) {
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const orderId = f.orderIds[stage === 'second' || staff ? 1 : 0]
    await page.goto(`${staff ? '/admin/store' : '/dashboard'}/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
    let panel
    let waybill
    if (stage === 'buyer') {
      panel = page.getByRole('region', { name: 'ارسال مشترک سفارش‌ها' })
      await panel.waitFor()
      const withdraw = panel.getByRole('button', { name: 'پس گرفتن درخواست' })
      if (await withdraw.isVisible()) {
        const [response] = await Promise.all([
          page.waitForResponse(item => item.url().endsWith('/shipment-consolidation') && item.request().method() === 'POST'),
          withdraw.click(),
        ])
        assert.equal(response.status(), 200)
        await panel.getByText('درخواست پس گرفته شد.').waitFor()
      }
      const button = panel.getByRole('button', { name: 'درخواست ارسال مشترک' })
      await panel.getByRole('checkbox', { name: /سفارش.*کالای ارسال مشترک/ }).check()
      assert(await button.isDisabled())
      await panel.getByRole('checkbox', { name: /هزینهٔ پرداخت‌شده/ }).check()
      const [made] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/shipment-consolidation') && item.request().method() === 'POST'),
        button.click(),
      ])
      assert.equal(made.status(), 200, made.status() === 200 ? undefined : await made.text())
      assert.deepEqual((await made.json()).request.orderIds, f.orderIds)
      await panel.getByText('در انتظار بررسی فروشگاه').waitFor()
    } else if (staff) {
      const issue = page.getByRole('region', { name: 'صدور بارنامه', exact: true })
      await issue.getByLabel('کد رهگیری شرکت حمل (اختیاری)').fill(f.code)
      assert.equal(await issue.getByRole('region', { name: 'درخواست ارسال مشترک' }).getByRole('link').count(), 2)
      const [made] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/admin/shipping/shipments') && item.request().method() === 'POST'),
        issue.getByRole('button', { name: 'صدور بارنامهٔ مشترک' }).click(),
      ])
      assert.equal(made.status(), 201, made.status() === 201 ? undefined : await made.text())
      const result = await made.json()
      waybill = result.waybill
      panel = page.locator('.sh-shipment')
      const [handoff] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/admin/shipping/shipments/' + result.id) && item.request().method() === 'PATCH'),
        panel.getByRole('button', { name: 'تحویل مرسوله‌رسان شد', exact: true }).click(),
      ])
      assert.equal(handoff.status(), 200, handoff.status() === 200 ? undefined : await handoff.text())
      await panel.getByText('وضعیت مرسوله: تحویل مرسوله‌رسان شد').waitFor()
    } else {
      panel = page.locator('section.sx-my-card').filter({ has: page.getByRole('heading', { name: 'ارسال مرسوله', exact: true }) })
      await panel.getByText(f.code, { exact: false }).first().waitFor()
      waybill = (await panel.locator('a[href^="/track/"]').getAttribute('href')).split('/').pop()
      assert.equal(waybill, JSON.parse(fs.readFileSync(`${out}/staff.json`, 'utf8')).waybill)
      await page.getByText('بارنامهٔ مشترک صادر شد', { exact: true }).waitFor()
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
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors, waybill }))
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    console.log('Shared shipment browser experience passed', stage)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
