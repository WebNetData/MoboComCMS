// Provide three disposable subscriber tokens as a private JSON file: manual, simple and multipart.
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { chromium, request } = require('playwright')

const endpoint = new URL(process.env.MOBOCOM_NEWSLETTER_BASE_URL || 'https://127.0.0.1:3084')
assert.match(endpoint.origin, /^https:\/\/127\.0\.0\.1:\d+$/)
const baseURL = endpoint.origin
const fixture = process.env.MOBOCOM_NEWSLETTER_FIXTURE
assert.ok(fixture, 'Provide disposable newsletter subscriber tokens')

async function main() {
  const tokens = JSON.parse(await fs.readFile(fixture, 'utf8'))
  for (const token of [tokens.manual, tokens.simple, tokens.multipart]) assert.match(token, /^[A-Za-z0-9_-]{10,60}$/)
  const browser = await chromium.launch({ args: ['--no-proxy-server'] })
  const receiver = await request.newContext({ baseURL, ignoreHTTPSErrors: true, maxRedirects: 0 })
  try {
    for (const [mode, payload] of [
      ['simple', { form: { 'List-Unsubscribe': 'One-Click' } }],
      ['multipart', { multipart: { 'List-Unsubscribe': 'One-Click' } }],
    ]) {
      const callback = await receiver.post(`/newsletter/unsubscribe?t=${tokens[mode]}`, payload)
      assert.equal(callback.status(), 200, `one-click ${mode} returned ${callback.status()}, expected 200`)
      assert.equal(callback.headers().location, undefined, 'one-click unexpectedly redirected')
      assert.deepEqual(await callback.json(), { unsubscribed: true })
    }

    const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, viewport: { width: 390, height: 900 } })
    await context.route('**/*', (route) => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort())
    const page = await context.newPage()
    const response = await page.goto(`/newsletter/unsubscribe?t=${tokens.manual}`)
    assert.equal(response.status(), 200)
    await page.getByRole('heading', { name: 'لغو عضویت خبرنامه', exact: true }).waitFor()
    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
    await page.getByRole('button', { name: 'لغو عضویت', exact: true }).focus()
    await page.keyboard.press('Enter')
    await page.waitForURL('**/newsletter/unsubscribe?done=1')
    await page.getByRole('heading', { name: 'عضویت شما لغو شد', exact: true }).waitFor()
    console.log('Newsletter HTTPS compatibility: both one-click form encodings and 390px RTL keyboard confirmation passed.')
  } finally { await receiver.dispose(); await browser.close() }
}
main().catch((error) => { console.error(error.name, error.code || '', error.message.split('\n')[0]); process.exitCode = 1 })
