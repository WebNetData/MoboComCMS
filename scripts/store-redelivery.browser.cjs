const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/redelivery.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['staff','buyer','public'].includes(stage))
const out = 'var/professional/redelivery-browser'
fs.mkdirSync(out, { recursive: true })
const reason = 'گیرنده در دسترس نبود'
const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const staff = stage === 'staff'
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', reducedMotion: 'reduce', viewport: { width: staff ? 1440 : 390, height: 980 } })
    if (stage !== 'public') await context.addCookies(staff ? f.adminCookies : f.buyerCookies)
    await context.addCookies([{ name: 'theme', value: staff ? 'light' : 'dark', url: f.baseURL }])
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(stage === 'public' ? `/track/${f.waybill}` : `${staff ? '/admin/store' : '/dashboard'}/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
    const panel = page.getByRole('region', { name: 'بسته‌های مرسوله' })
    if (staff) {
      const details = panel.getByText('تلاش تحویل و مراجعهٔ دوباره', { exact: true })
      await details.click()
      const change = async (label, action) => {
        const [response] = await Promise.all([
          page.waitForResponse(item => item.url().endsWith(`/shipments/${f.shipmentId}`) && item.request().method() === 'PATCH' && item.request().postDataJSON().action === action),
          panel.getByRole('button', { name: label, exact: true }).click(),
        ])
        assert.equal(response.status(), 200, await response.text())
        return response.json()
      }
      await panel.getByLabel('علت تحویل ناموفق').selectOption('RECIPIENT_UNAVAILABLE')
      assert.equal((await change('ثبت تلاش ناموفق','failure')).packages[0].attempt.reason, reason)
      await panel.getByLabel('تاریخ برآورد مراجعهٔ دوباره').fill(f.retryDay)
      assert.equal((await change('ثبت زمان مراجعه','reschedule')).packages[0].attempt.retryDay, f.retryDay)
    }
    const expectedDay = date.format(new Date(f.retryDay + 'T00:00:00Z'))
    if (stage === 'public') {
      await page.getByText('مراجعهٔ دوباره برنامه‌ریزی شد', { exact: true }).waitFor()
      assert.equal(await page.getByText(reason, { exact: true }).count(), 0)
      assert.equal(await page.getByText(expectedDay, { exact: true }).count(), 0)
    } else {
      await panel.getByText(reason, { exact: true }).waitFor()
      await panel.getByText(expectedDay, { exact: true }).waitFor()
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
    console.log('Verified redelivery', stage)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
