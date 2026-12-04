// Run against a privately bound HTTPS app with an empty or freshly migrated PostgreSQL database.
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { chromium } = require('playwright')

const origin = new URL(process.env.MOBOCOM_INSTALL_BROWSER_ORIGIN || 'https://phase-zero.example.invalid:3084').origin
assert.match(origin, /^https:\/\/phase-zero\.example\.invalid:\d+$/, 'only the reserved browser fixture hostname is supported')
const token = process.env.MOBOCOM_INSTALL_BROWSER_TOKEN
assert.ok(token?.length >= 32, 'the disposable installer needs a token')
const initialMode = process.env.MOBOCOM_INSTALL_BROWSER_MODE || 'needs-admin'
assert.ok(['needs-admin', 'needs-schema'].includes(initialMode))
const email = 'core-magazine-owner@example.invalid'
const password = `Quartz8-${randomBytes(18).toString('base64url')}`
const title = 'آزمون انتشار و بازگشت مجله'
const slug = 'core-magazine-lifecycle'
const article = `/blog/${slug}`
const comments = `/api/blog/${slug}/comments`

// Request through Chromium so the fixture hostname resolves to loopback and writes carry the browser's real Origin.
function requestsFrom(page) {
  return Object.fromEntries(['GET', 'POST', 'PATCH', 'DELETE'].map(method => [method.toLowerCase(), async (url, { headers, data } = {}) => {
    const result = await page.evaluate(async ({ url, method, headers, data }) => {
      const response = await fetch(url, { method, headers: { ...(data && { 'content-type': 'application/json' }), ...headers }, body: data && JSON.stringify(data), cache: 'no-store' })
      return { status: response.status, url: response.url, body: await response.text() }
    }, { url, method, headers, data })
    return { status: () => result.status, url: () => result.url, json: () => JSON.parse(result.body) }
  }]))
}

async function check(pending, expected = 200) {
  const response = await pending
  assert.equal(response.status(), expected, new URL(response.url()).pathname)
  return response
}

async function verifyPage(page, url, expected = 200) {
  const response = await check(page.goto(url, { waitUntil: 'domcontentloaded' }), expected)
  assert.equal(new URL(response.url()).pathname, url)
  if (expected !== 200) return
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl', url)
  assert.equal(await page.locator('html').getAttribute('lang'), 'fa', url)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `horizontal overflow on ${url}`)
}

async function install(page) {
  await verifyPage(page, '/install')
  const request = requestsFrom(page)
  await check(request.get('/api/install'), 401)
  const readInstall = async () => (await check(request.get('/api/install', { headers: { 'x-install-token': token } }))).json()
  assert.equal((await readInstall()).mode, initialMode)
  await page.locator('input[type=password]').fill(token)
  await page.getByRole('button', { name: 'ادامه', exact: true }).click()
  await page.getByRole('button', { name: 'شروع نصب', exact: true }).click()
  if (initialMode === 'needs-schema') {
    const schema = page.waitForResponse(response => new URL(response.url()).pathname === '/api/install' && response.request().method() === 'POST', { timeout: 120_000 })
    await page.getByRole('button', { name: 'ساخت جدول‌ها', exact: true }).click()
    assert.equal((await (await check(schema)).json()).mode, 'needs-admin')
  }
  const catalog = await readInstall()
  assert.equal(catalog.mode, 'needs-admin')
  assert.equal(catalog.provider, 'postgresql')
  const journal = catalog.modules.find(module => module.id === 'journal')
  const reseller = catalog.modules.find(module => module.id === 'reseller')
  assert.ok(journal?.defaultEnabled)
  assert.equal(reseller?.defaultEnabled, false)
  assert.equal(catalog.modules.find(module => module.id === 'vpn')?.defaultEnabled, false)
  await page.getByPlaceholder('مثلاً موبوکام').fill('آزمایش نصب مجله')
  await page.locator('input[type=url]').fill(origin)
  await page.getByRole('button', { name: 'ادامه', exact: true }).click()
  await page.locator('input[autocomplete=name]').fill('مدیر آزمایشی')
  await page.locator('input[type=email]').fill(email)
  const passwords = page.locator('input[autocomplete=new-password]')
  await passwords.nth(0).fill(password)
  await passwords.nth(1).fill(password)
  await page.getByRole('button', { name: 'ادامه', exact: true }).click()
  const features = page.locator('.features input[type=checkbox]')
  assert.equal(await features.count(), catalog.modules.length)
  for (const input of await features.all()) if (await input.isChecked()) await input.uncheck()
  await page.locator('label.feature').filter({ has: page.getByText(journal.name, { exact: true }) }).locator('input').check()
  const resellerInput = page.locator('label.feature').filter({ has: page.getByText(reseller.name, { exact: true }) }).locator('input')
  await resellerInput.check()
  await page.getByRole('button', { name: 'ادامه', exact: true }).click()
  const submit = async expected => {
    const installation = page.waitForResponse(response => new URL(response.url()).pathname === '/api/install' && response.request().method() === 'POST')
    await page.getByRole('button', { name: 'نصب سایت', exact: true }).click()
    return (await check(installation, expected)).json()
  }
  await submit(409)
  await page.getByRole('alert').filter({ hasText: reseller.name }).waitFor()
  assert.equal((await readInstall()).mode, 'needs-admin')
  await page.getByRole('button', { name: 'قبلی', exact: true }).click()
  await resellerInput.uncheck()
  await page.getByRole('button', { name: 'ادامه', exact: true }).click()
  const result = await submit(200)
  assert.equal(result.ok, true)
  assert.deepEqual(result.warnings, [])
  await page.getByRole('heading', { name: /نصب کامل شد/ }).waitFor()
  await check(request.get('/api/install', { headers: { 'x-install-token': token } }), 404)
  await check(request.get('/install'), 404)
  return catalog.modules
}

async function lifecycle(page, modules) {
  const request = requestsFrom(page)
  await check(page.goto('/login?next=/admin'))
  const passwordMode = page.getByRole('button', { name: 'رمز عبور', exact: true })
  if (await passwordMode.count()) await passwordMode.click()
  await page.locator('#login-email').fill(email)
  await page.locator('#login-password').fill(password)
  await page.locator('[data-surface=login] .hc-line.is-done').waitFor()
  const signedIn = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/callback/credentials')
  await page.locator('form').filter({ has: page.locator('#login-password') }).locator('button[type=submit]').click()
  await check(signedIn)
  await page.waitForURL('**/admin')
  const session = await (await check(request.get('/api/auth/session'))).json()
  assert.equal(session.user?.email, email)
  const { extensions } = await (await check(request.get('/api/admin/extensions'))).json()
  const effective = extensions.filter(({ manifest }) => modules.some(module => module.id === manifest.id))
  assert.deepEqual(effective.filter(({ state }) => state.requestedEnabled).map(({ manifest }) => manifest.id), ['journal'])
  assert.deepEqual(effective.filter(({ state }) => state.enabled).map(({ manifest }) => manifest.id), ['journal'])
  for (const url of ['/products', '/music', '/forum', '/software']) await check(request.get(url), 404)
  await check(request.get('/api/health/ready'))
  await verifyPage(page, '/admin')
  await verifyPage(page, '/blog')

  const category = await (await check(request.post('/api/admin/cms?type=postcats', { data: { name: 'آزمون مجله', slug } }))).json()
  const post = await (await check(request.post('/api/admin/cms?type=posts', { data: {
    slug, title, status: 'PUBLISHED', categoryId: category.id, cover: '/images/journal-editorial-fallback.webp',
    excerpt: 'این مطلب برای آزمون نگهداری نوشته‌های مجله پس از غیرفعال‌سازی منتشر شده است.',
    content: `<p>${'این متن فارسی باید پس از فعال‌سازی دوبارهٔ مجله با همان عنوان، شناسه و نشانی برای خواننده نمایش داده شود. '.repeat(9).trim()}</p>`,
  } }))).json()
  await verifyPage(page, article)
  await page.getByRole('heading', { name: title, exact: true }).waitFor()
  await check(request.get(comments))

  await check(request.patch('/api/admin/extensions', { data: { id: 'journal', enabled: false } }))
  for (const url of ['/blog', article, comments, '/api/admin/journal/dashboard']) await check(request.get(url), 404)
  const cms = '/api/admin/cms?type=posts'
  await check(request.get(`/api/public/cms?type=post&slug=${slug}`), 404)
  await check(request.get('/api/public/cms?type=posts'), 404)
  await check(request.get(`${cms}&id=${post.id}`), 404)
  await check(request.get('/api/admin/cms?type=postcats'), 404)
  await check(request.get('/api/admin/comments'), 404)
  await check(request.post(cms, { data: { slug: `${slug}-disabled`, title, content: '<p>نباید ذخیره شود</p>', status: 'DRAFT' } }), 404)
  await check(request.patch(cms, { data: { id: post.id, title: 'نباید تغییر کند' } }), 404)
  await check(request.delete(`${cms}&id=${post.id}`), 404)
  await check(request.post('/api/admin/cms/bulk?type=posts', { data: { ids: [post.id], action: 'draft' } }), 404)
  await check(request.get('/'))
  await check(request.get('/api/health/ready'))
  await verifyPage(page, '/admin')

  await check(request.patch('/api/admin/extensions', { data: { id: 'journal', enabled: true } }))
  const [restored] = await (await check(request.get(`${cms}&id=${post.id}`))).json()
  for (const key of ['id', 'slug', 'title', 'content', 'status', 'authorId']) assert.equal(restored[key], post[key], key)
  await verifyPage(page, article)
  await page.getByRole('heading', { name: title, exact: true }).waitFor()
  await check(request.get(comments))
}

async function main() {
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP phase-zero.example.invalid 127.0.0.1'] })
  try {
    const context = await browser.newContext({ baseURL: origin, ignoreHTTPSErrors: true, viewport: { width: 390, height: 900 }, serviceWorkers: 'block' })
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    const page = await context.newPage()
    page.on('pageerror', error => console.error(`Browser error: ${error.message}`))
    await lifecycle(page, await install(page))
    console.log(`Chromium 390px (${initialMode}): wizard, first-owner login, Core/Magazine routes, inactive sections, article creation and retention after reactivation passed.`)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
