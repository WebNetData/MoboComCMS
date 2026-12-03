const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/purchase-options.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const out = 'var/professional/purchase-options-browser'
fs.mkdirSync(out, { recursive: true })
const stage = process.argv[2] || 'all'
assert(['all', 'offer', 'consent', 'deposit', 'deposit-order', 'settle', 'express', 'express-order'].includes(stage))

async function browserPage(browser, actor, width, theme) {
  const context = await browser.newContext({
    baseURL: f.baseURL, viewport: { width, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce', colorScheme: theme,
  })
  await context.addCookies(f[actor])
  await context.addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
  await context.routeWebSocket(/\/_next\/webpack-hmr/, socket => socket.close())
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
    if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
    if (url.pathname.startsWith('/api/') && !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$|cart(?:\/checkout)?$|addresses$|delivery\/schedule$|store\/checkout-review$|store\/orders\/\d+\/(?:conversation(?:\/seen)?|services|operations|returns)$|admin\/store\/orders\/\d+(?:\/(?:services|operations))?$|admin\/extensions\/navigation$)/.test(url.pathname)) {
      return route.abort()
    }
    return route.continue()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(110000)
  page.setDefaultNavigationTimeout(175000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  return { context, page, errors }
}

async function inspect(surface, panel, name) {
  await panel.waitFor()
  const { page, errors } = surface
  await page.evaluate(source => {
    if (window.axe) return
    const script = document.createElement('script')
    script.nonce = document.querySelector('script[nonce]')?.nonce || ''
    script.textContent = source
    document.head.appendChild(script)
  }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
  const quality = await panel.evaluate(async node => {
    const result = await window.axe.run(node, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })
    return { violations: result.violations.map(item => item.id), overflow: document.documentElement.scrollWidth > window.innerWidth }
  })
  await panel.screenshot({ path: `${out}/${name}.png`, caret: 'initial' })
  assert.deepEqual(quality, { violations: [], overflow: false })
  assert.deepEqual(errors, [])
}

async function place(browser, option) {
  const express = option === 'express'
  const surface = await browserPage(browser, express ? 'expressBuyer' : 'buyer', express ? 1440 : 390, express ? 'dark' : 'light')
  const { page } = surface
  await page.goto('/checkout/cart', { waitUntil: 'domcontentloaded' })
  await page.getByText('از کیف پول', { exact: true }).waitFor().catch(async error => {
    console.error('Checkout page:', new URL(page.url()).pathname, await page.locator('h1').allTextContents(),
      (await page.locator('.sh-notice, .sh-empty').allTextContents()).slice(0, 3))
    throw error
  })
  const trigger = page.getByRole('button', { name: 'بازبینی نهایی و ادامه' })
  const review = page.getByRole('dialog', { name: 'آخرین نگاه به سفارش' })
  await trigger.click()
  try { await review.waitFor({ timeout: 5000 }) }
  catch { if (!await review.isVisible()) await trigger.click() }
  await review.waitFor()
  const radio = review.getByRole('radio', { name: express ? /سرویس فوری/ : /پرداخت بیعانه/ })
  try { await radio.check() }
  catch (error) {
    console.error('Checkout review status:', (await review.getByRole('alert').allTextContents()).slice(0, 3))
    throw error
  }
  const confirm = review.getByRole('button', { name: express ? 'پرداخت و ثبت سرویس فوری' : 'پرداخت بیعانه و ثبت سفارش' })
  await confirm.waitFor()
  await inspect(surface, review, `${option}-review`)
  const [result] = await Promise.all([
    page.waitForResponse(item => item.url().endsWith('/api/cart/checkout') && item.request().method() === 'POST'),
    confirm.click(),
  ])
  assert.equal(result.status(), 200, result.status() === 200 ? undefined : await result.text())
  const body = await result.json()
  assert.equal(body.paid, express)
  fs.writeFileSync(`${out}/${option}-placed.json`, JSON.stringify({ orderId: body.orderId, invoiceId: body.invoiceId }))
  await checkOrder(surface, option, body.orderId)
  await surface.context.close()
}

async function checkOrder(surface, option, orderId) {
  const { page } = surface
  const express = option === 'express'
  await page.goto(`/dashboard/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
  const panel = page.getByRole('region', { name: express ? 'وضعیت سرویس فوری' : 'پرداخت بیعانه' })
  await inspect(surface, panel, `${option}-order`)
  if (!express) assert.ok((await panel.getByRole('link', { name: 'ادامهٔ پرداخت مانده' }).getAttribute('href')).startsWith('/invoice/'))
}

async function resumeOrderCheck(browser, option) {
  const express = option === 'express'
  const order = JSON.parse(fs.readFileSync(`${out}/${option}-placed.json`, 'utf8'))
  const customer = await browserPage(browser, express ? 'expressBuyer' : 'buyer', express ? 1440 : 390, express ? 'dark' : 'light')
  await checkOrder(customer, option, order.orderId)
  await customer.context.close()
}

async function settleDeposit(browser) {
  const order = JSON.parse(fs.readFileSync(`${out}/deposit-placed.json`, 'utf8'))
  const staff = await browserPage(browser, 'manager', 1440, 'dark')
  const response = await staff.context.request.patch('/api/admin/invoices', {
    headers: { Origin: f.baseURL }, data: { id: order.invoiceId, action: 'markPaid', amount: '3750' },
  })
  assert.equal(response.status(), 200, response.status() === 200 ? undefined : await response.text())
  await staff.context.close()
  const customer = await browserPage(browser, 'buyer', 390, 'light')
  await customer.page.goto(`/dashboard/orders/${order.orderId}`, { waitUntil: 'domcontentloaded' })
  const deposit = customer.page.getByRole('region', { name: 'پرداخت بیعانه' })
  await deposit.getByRole('heading', { name: 'بیعانه و مانده پرداخت شدند' }).waitFor()
  await inspect(customer, deposit, 'deposit-settled')
  await customer.context.close()
}

async function offer(browser) {
  const staff = await browserPage(browser, 'manager', 1440, 'dark')
  await staff.page.goto(`/admin/store/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
  const panel = staff.page.getByRole('region', { name: 'گزینه‌های جایگزین سفارش' })
  await panel.getByLabel('عنوان جایگزین').fill('گزینهٔ آزمایشی ارزان‌تر')
  await panel.getByLabel(/مبلغ کل جایگزین/).fill('4300')
  await panel.getByLabel('تفاوت خدمت و شرایط تحویل').fill('تحویل همین خدمت با امکانات کمتر')
  await inspect(staff, panel, 'alternative-staff')
  const [offered] = await Promise.all([
    staff.page.waitForResponse(item => item.url().endsWith('/services') && item.request().method() === 'POST'),
    panel.getByRole('button', { name: 'ارسال گزینهٔ جایگزین' }).click(),
  ])
  assert.equal(offered.status(), 200, offered.status() === 200 ? undefined : await offered.text())
  await staff.context.close()
}

async function consent(browser) {
  const customer = await browserPage(browser, 'buyer', 390, 'light')
  await customer.page.goto(`/dashboard/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
  const options = customer.page.getByRole('region', { name: 'گزینه‌های جایگزین سفارش' })
  await options.getByRole('button', { name: 'انتخاب این گزینه' }).click()
  await inspect(customer, options, 'alternative-consent')
  const [accepted] = await Promise.all([
    customer.page.waitForResponse(item => item.url().endsWith('/services') && item.request().method() === 'POST'),
    options.getByRole('button', { name: 'تأیید نهایی جایگزین' }).click(),
  ])
  assert.equal(accepted.status(), 200, accepted.status() === 200 ? undefined : await accepted.text())
  await options.getByText('اختلاف قیمت به کیف پول برگشت').waitFor()
  await customer.context.close()
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    if (stage === 'all' || stage === 'offer') { await offer(browser); console.log('Edge alternative offer passed') }
    if (stage === 'all' || stage === 'consent') { await consent(browser); console.log('Edge buyer alternative consent passed') }
    if (stage === 'all' || stage === 'deposit') { await place(browser, 'deposit'); console.log('Edge deposit review and balance passed') }
    if (stage === 'deposit-order') { await resumeOrderCheck(browser, 'deposit'); console.log('Edge deposit balance passed') }
    if (stage === 'all' || stage === 'settle') { await settleDeposit(browser); console.log('Edge paid deposit order passed') }
    if (stage === 'all' || stage === 'express') { await place(browser, 'express'); console.log('Edge express review and deadline passed') }
    if (stage === 'express-order') { await resumeOrderCheck(browser, 'express'); console.log('Edge express deadline passed') }
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
