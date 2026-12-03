const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/input-readiness.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const stage = process.argv[2]
assert(['ready', 'staff', 'withdraw'].includes(stage))
const out = 'var/professional/input-readiness-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const staff = stage === 'staff'
    const context = await browser.newContext({ baseURL: f.baseURL, viewport: { width: staff ? 1440 : 390, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce' })
    await context.addCookies(staff ? f.adminCookies : f.buyerCookies)
    await context.addCookies([{ name: 'theme', value: staff ? 'dark' : 'light', url: f.baseURL }])
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${staff ? '/admin/store' : '/dashboard'}/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
    const panel = page.getByRole('region', { name: 'درخواست امن اطلاعات' })
    if (!staff) {
      const start = stage === 'ready'
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith('/input-readiness') && item.request().method() === 'POST'),
        panel.getByRole('button', { name: start ? 'آمادهٔ پاسخ هستم' : 'برداشتن اعلام آمادگی' }).click(),
      ])
      assert.equal(response.status(), 200, await response.text())
      const { readiness } = await response.json()
      assert.equal(Boolean(readiness.expiresAt), start)
    }
    await panel.getByText(staff ? 'خریدار آمادهٔ پاسخ است تا' : stage === 'ready' ? 'آمادگی شما به کارشناس اعلام شد تا' : 'آمادگی خود را برای پاسخ‌گویی', { exact: false }).waitFor()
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
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    console.log('Verified readiness', stage)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
