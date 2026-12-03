const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/ready-first.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['checkout', 'staff', 'tracking'].includes(stage))
const out = 'var/professional/ready-first-browser'
fs.mkdirSync(out, { recursive: true })
const code = 'SYN-READY-PARCEL'

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const staff = stage === 'staff'
    const context = await browser.newContext({
      baseURL: f.baseURL, viewport: { width: staff ? 1440 : 390, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce',
    })
    await context.addCookies(f[staff ? 'manager' : 'buyer'])
    await context.addCookies([{ name: 'theme', value: staff || stage === 'tracking' ? 'dark' : 'light', url: f.baseURL }])
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') && !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$|addresses(?:\/|$)|shipping\/quotes$|delivery\/schedule$|cart\/checkout$|store\/checkout-review$|store\/orders\/\d+\/(?:shipment-consolidation|returns)$|admin\/cms$|admin\/store\/orders\/\d+(?:\/packing)?$|admin\/shipping\/(?:carriers$|shipments(?:\/\d+)?$|orders\/\d+\/consolidation$))/.test(url.pathname)) {
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const checkout = stage === 'checkout'
    let orderId = checkout ? null : JSON.parse(fs.readFileSync(`${out}/checkout.json`, 'utf8')).orderId
    await page.goto(checkout ? '/checkout/cart' : `${staff ? '/admin/store' : '/dashboard'}/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
    let panel
    if (checkout) {
      const reviewButton = page.getByRole('button', { name: 'بازبینی نهایی و ادامه' })
      await reviewButton.waitFor()
      try { await reviewButton.click({ timeout: 30000 }) } catch (error) {
        console.error('Checkout availability:', (await page.locator('.sh-muted.sh-center, .sh-notice.is-error').allTextContents()).slice(0, 5))
        throw error
      }
      panel = page.getByRole('dialog', { name: 'آخرین نگاه به سفارش' })
      const choice = panel.getByRole('radio', { name: /ارسال کالاهای آماده زودتر/ })
      await choice.check()
      await panel.getByText('بستهٔ کالاهای آماده', { exact: true }).waitFor()
      await panel.getByText('بستهٔ پیش‌سفارش', { exact: true }).waitFor()
      await panel.getByText(/برآورد آماده‌شدن/).waitFor()
    } else if (staff) {
      const packing = page.getByRole('region', { name: 'چک‌لیست بسته‌بندی و تحویل' })
      await packing.getByLabel('بستهٔ مورد بررسی').waitFor()
      const draft = packing.getByRole('checkbox')
      assert.equal(await draft.count(), 5)
      for (const tick of await draft.all()) await tick.check()
      const [packed] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/packing') && item.request().method() === 'POST'),
        packing.getByRole('button', { name: 'ثبت کنترل این بسته' }).click(),
      ])
      assert.equal(packed.status(), 200)
      assert.deepEqual((await packed.json()).dispatchGroups.map(row => row.verified), [true, false])
      const issue = page.getByRole('region', { name: 'صدور بارنامه', exact: true })
      await issue.getByLabel('کد رهگیری شرکت حمل (اختیاری)').fill(code)
      const [made] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/admin/shipping/shipments') && item.request().method() === 'POST'),
        issue.getByRole('button', { name: 'صدور بارنامه', exact: true }).click(),
      ])
      assert.equal(made.status(), 201, made.status() === 201 ? undefined : await made.text())
      const shipment = await made.json()
      panel = page.getByRole('region', { name: 'بسته‌های مرسوله' })
      const ready = panel.getByRole('listitem').filter({ hasText: 'بستهٔ کالاهای آماده' })
      const move = button => Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/admin/shipping/shipments/' + shipment.id) && item.request().method() === 'PATCH'),
        ready.getByRole('button', { name: button, exact: true }).click(),
      ])
      const [handoff] = await move('تحویل به حمل‌کننده')
      assert.equal(handoff.status(), 200)
      const [delivery] = await move('تحویل شد')
      assert.equal(delivery.status(), 200)
      await ready.getByText('تحویل گیرنده شد', { exact: true }).waitFor()
    } else {
      panel = page.getByRole('region', { name: 'بسته‌های مرسوله' })
      const ready = panel.getByRole('listitem').filter({ hasText: 'بستهٔ کالاهای آماده' })
      const pending = panel.getByRole('listitem').filter({ hasText: 'بستهٔ پیش‌سفارش' })
      await ready.getByText('تحویل گیرنده شد', { exact: true }).waitFor()
      await ready.getByText(f.readyName, { exact: false }).waitFor()
      await pending.getByText('هنوز ارسال نشده').waitFor()
      await pending.getByText(f.delayedName, { exact: false }).waitFor()
      assert.equal(await pending.getByText(code).count(), 0)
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
    if (checkout) {
      const [purchase] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/api/cart/checkout') && item.request().method() === 'POST'),
        panel.getByRole('button', { name: 'تأیید و ثبت سفارش' }).click(),
      ])
      const body = await purchase.json()
      assert.equal(purchase.status(), 200, purchase.status() === 200 ? undefined : JSON.stringify(body))
      assert(body.paid === true && body.orderId > 0)
      orderId = body.orderId
    }
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, orderId, violations, overflow, errors }))
    console.log('Ready-first browser experience passed', stage)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
