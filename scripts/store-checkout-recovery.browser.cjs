// Real checkout response-loss regression against the task-owned local fixture only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')
const fixture = JSON.parse(fs.readFileSync(process.argv.slice(2).find(value=>!value.startsWith('--')) || 'var/professional/recovery.private.json', 'utf8'))
assert.equal(fixture.baseURL, 'http://localhost:3128', 'refusing non-fixture target')
const partial = process.argv.includes('--partial')
const results = { storageDenied: true, partialReplayEnvelope: partial, checks: [] }

async function runCase(browser, kind) {
  const entry = fixture.cases[kind]
  const context = await browser.newContext({ baseURL: fixture.baseURL, locale: 'fa-IR', viewport: { width: 1440, height: 980 } })
  await context.addCookies(entry.cookies)
  await context.addInitScript(() => { for(const key of ['getItem','setItem','removeItem']) Object.defineProperty(Storage.prototype,key,{value(){throw new DOMException('Storage denied','SecurityError')}}) })
  await context.route('**/*', route => new URL(route.request().url()).origin === fixture.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  page.on('pageerror',error=>console.log('Page error:',error.message))
  page.on('response',async response=> { if(response.url().endsWith('/api/store/checkout-review')) console.log('Review status',response.status(),response.ok()?'':(await response.text()).slice(0,400)) })
  let reviewCount = 0, committed, replayed
  const requests = []
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/store/checkout-review' && request.method() === 'POST') reviewCount++ })
  const endpoint = kind === 'cart' ? '/api/cart/checkout' : '/api/checkout'
  await page.route(`**${endpoint}`, async route => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    requests.push({ body: request.postData(), key: request.headers()['idempotency-key'] })
    const response = await route.fetch()
    const data = await response.json()
    assert.equal(response.status(), 200, `${kind}: checkout response status ${response.status()}`)
    if (requests.length === 1) { committed = data; await route.abort('failed') }
    else { replayed = data; await route.fulfill(partial ? {status:200,contentType:'application/json',body:JSON.stringify({orderId:data.orderId,paid:false})} : { response }) }
  })
  try {
    const hydrated = page.waitForResponse(response=>response.url().endsWith('/api/auth/session') && response.status()===200,{timeout:120000})
    await page.goto(kind === 'cart' ? '/checkout/cart' : `/checkout/product/${entry.slug}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    if (kind === 'product') assert(page.url().includes('/checkout/product/'), 'direct physical checkout redirected; disable carrier shipping for fixture')
    await hydrated
    await page.getByText('از کیف پول',{exact:true}).waitFor()
    const trigger = page.getByRole('button', { name: 'بازبینی نهایی و ادامه' })
    await trigger.waitFor()
    await page.waitForFunction(() => { const button = [...document.querySelectorAll('button')].find(node => node.textContent?.includes('بازبینی نهایی و ادامه')); return button && !button.disabled }, null, { timeout: 45000 })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'آخرین نگاه به سفارش' })
    await dialog.getByText('روش پرداخت:', { exact: false }).waitFor()
    await dialog.getByRole('button', { name: 'تأیید و ثبت سفارش' }).click()
    const retry = page.getByRole('button', { name: 'بررسی و ادامهٔ سفارش قبلی' })
    await retry.waitFor()
    assert(committed?.orderId > 0, `${kind}: original response did not commit an order`)
    assert(requests[0].key, `${kind}: original request has no idempotency key`)
    const reviewsBeforeRetry = reviewCount
    await retry.click()
    await page.waitForURL(url => !url.pathname.includes('/checkout/'), { timeout: 45000 })
    assert.equal(requests.length, 2, `${kind}: expected two checkout requests`)
    assert.equal(requests[1].body, requests[0].body, `${kind}: retry payload changed`)
    assert.equal(requests[1].key, requests[0].key, `${kind}: retry key changed`)
    assert.equal(reviewCount, reviewsBeforeRetry, `${kind}: retry made a new review request`)
    assert.equal(replayed?.orderId, committed.orderId, `${kind}: retry returned a different order`)
    assert.equal(replayed?.invoiceNumber, committed.invoiceNumber, `${kind}: retry returned a different invoice`)
    if(partial) assert.equal(new URL(page.url()).pathname,`/dashboard/orders/${committed.orderId}`,'partial replay navigates to existing order')
    results.checks.push({kind,sameKey:true,samePayload:true,noNewReview:true,sameOrder:true,sameInvoice:true,destination:new URL(page.url()).pathname})
    console.log(`${kind}: committed response lost; retry reused payload/key without new review and returned the same order and invoice`)
  } catch (error) {
    fs.mkdirSync('var/professional/recovery-browser',{recursive:true})
    await page.screenshot({path:`var/professional/recovery-browser/failure-${kind}.png`,fullPage:true}).catch(()=>{})
    fs.writeFileSync(`var/professional/recovery-browser/failure-${kind}.txt`,(await page.locator('body').innerText()).slice(0,12000))
    throw error
  } finally { await context.close() }
}
;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try { for (const kind of ['cart', 'product']) await runCase(browser, kind) }
  finally { fs.mkdirSync('var/professional/recovery-browser',{recursive:true});fs.writeFileSync(`var/professional/recovery-browser/results${partial?'-partial':''}.json`,JSON.stringify(results,null,2));await browser.close() }
})().catch(error => { console.error(error.message); process.exitCode = 1 })
