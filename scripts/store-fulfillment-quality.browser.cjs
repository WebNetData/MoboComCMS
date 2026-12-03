const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/quality.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const scope = process.argv[2]
assert(['buyer', 'manager'].includes(scope))
const out = 'var/professional/quality-browser'
fs.mkdirSync(out, { recursive: true })
const result = { scope, views: [], apiErrors: [], pageErrors: [], writes: [] }
const date = new Intl.DateTimeFormat('fa-IR')
const title = 'ارزیابی کیفیت انجام سفارش'

async function view(page, panel, name) {
  await page.evaluate(source => {
    const script = document.createElement('script')
    script.nonce = document.querySelector('script[nonce]')?.nonce || ''
    script.textContent = source
    document.head.appendChild(script)
  }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
  const violations = await panel.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    .then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(node => node.target) }))))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  await panel.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' })
  result.views.push({ name, overflow, violations })
  assert.deepEqual(violations, [], name)
  assert(!overflow, name)
  console.log('Checked', name)
}

async function submit(page, row, lineId, rating) {
  const selector = row.getByRole('radio', { name: new RegExp(`^${rating.toLocaleString('fa-IR')} از ۵`) })
  await selector.focus()
  await page.keyboard.press('Space')
  assert(await selector.isChecked())
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith(`/lines/${lineId}/fulfillment-quality`) && r.request().method() === 'POST'),
    row.getByRole('button', { name: 'ثبت امتیاز' }).click(),
  ])
  assert.equal(response.status(), 200)
  const { evaluation } = await response.json()
  assert.equal(evaluation.rating, rating)
  assert(date.format(new Date(evaluation.recordedAt)))
  await row.getByRole('status').getByText('امتیاز شما ثبت شد').waitFor()
  const focused = await row.getByRole('status').evaluate(element => document.activeElement === element)
  assert(focused, 'focus moves to the result after the form is replaced')
  result.writes.push(rating)
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const context = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', reducedMotion: 'reduce', viewport: { width: 1440, height: 980 } })
    await context.addCookies(scope === 'buyer' ? f.buyerCookies : f.adminCookies)
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    page.on('pageerror', error => result.pageErrors.push(error.message))
    page.on('response', r => { if (r.status() >= 500 && new URL(r.url()).pathname.startsWith('/api/')) result.apiErrors.push(new URL(r.url()).pathname) })
    const path = scope === 'buyer' ? `/dashboard/orders/${f.orderId}` : `/admin/store/orders/${f.orderId}`
    const panel = page.getByRole('region', { name: title })
    for (const [width, theme] of [[1440, 'light'], [1440, 'dark'], [390, 'light']]) {
      await page.setViewportSize({ width, height: 980 })
      await context.addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await panel.waitFor()
      const first = panel.getByRole('listitem').filter({ hasText: f.accounts[0] })
      const second = panel.getByRole('listitem').filter({ hasText: f.accounts[1] })
      assert.equal(await panel.getByText(f.accounts[2], { exact: true }).count(), 0)
      if (scope === 'buyer' && width === 1440 && theme === 'light') {
        await page.getByRole('region', { name: 'وضعیت تحویل هر کالای مجازی' }).waitFor()
        await first.getByRole('radio', { name: '۴ از ۵، خیلی خوب' }).focus()
        await page.keyboard.press('Space')
        await view(page, panel, 'buyer-unsubmitted-1440-light')
        await submit(page, first, f.lineIds[0], 4)
      }
      if (scope === 'buyer' && width === 390) {
        await page.getByRole('region', { name: 'وضعیت تحویل هر کالای مجازی' }).waitFor()
        await submit(page, second, f.lineIds[1], 2)
      }
      await first.getByText('۴ از ۵ · خیلی خوب', { exact: true }).waitFor()
      if (scope === 'manager' || width === 390) await second.getByText('۲ از ۵ · متوسط', { exact: true }).waitFor()
      await view(page, panel, `${scope}-${width}-${theme}`)
    }
    if (scope === 'buyer') {
      await page.reload({ waitUntil: 'domcontentloaded' })
      await panel.getByText('امتیاز ثبت‌شده', { exact: true }).nth(1).waitFor()
      assert.equal(await panel.getByText('امتیاز ثبت‌شده', { exact: true }).count(), 2)
      assert.equal(await panel.getByRole('radio').count(), 0)
    }
    assert.deepEqual(result.apiErrors, [])
    assert.deepEqual(result.pageErrors, [])
  } finally {
    fs.writeFileSync(`${out}/${scope}.json`, JSON.stringify(result, null, 2))
    await browser.close()
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
