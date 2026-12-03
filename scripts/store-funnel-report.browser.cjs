const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { chromium, devices } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/funnel.private.json', 'utf8'))
assert.match(f.baseURL, /^http:\/\/localhost:(3128|3129)$/)
const scope = process.argv[2]
assert(['collect', 'desktop', 'mobile'].includes(scope))
const out = 'var/professional/funnel-browser'
fs.mkdirSync(out, { recursive: true })
const result = { scope, views: [], pageErrors: [], apiErrors: [] }

async function submit(page, endpoint, action) {
  const [response] = await Promise.all([
    page.waitForResponse(item => new URL(item.url()).pathname === endpoint && item.request().method() === 'POST'),
    action(),
  ])
  assert.equal(response.status(), 200, await response.text())
  return response.json()
}

async function collectBuyerStages(page) {
  const view = page.waitForResponse(response => {
    if (!response.url().endsWith('/api/analytics/collect')) return false
    return response.request().postDataJSON()?.p === '/products/' + f.slug
  })
  await page.goto('/products/' + f.slug, { waitUntil: 'domcontentloaded' })
  assert.equal((await view).status(), 204)
  const add = page.locator('.sx-buy').getByRole('button', { name: 'افزودن به سبد خرید', exact: true })
  await add.waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('.sx-buy button')].some(button => button.textContent.trim() === 'افزودن به سبد خرید' && !button.disabled))
  const cart = await submit(page, '/api/cart', () => add.click())
  assert(cart.cart.lines.some(line => line.productId === f.productId))
  await page.goto('/checkout/cart', { waitUntil: 'domcontentloaded' })
  await page.getByText('از کیف پول', { exact: true }).waitFor()
  const review = await submit(page, '/api/store/checkout-review', () => page.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).click())
  assert.equal(review.review.lines.length, 1)
  const dialog = page.getByRole('dialog', { name: 'آخرین نگاه به سفارش' })
  const paid = await submit(page, '/api/cart/checkout', () => dialog.getByRole('button', { name: 'تأیید و ثبت سفارش' }).click())
  assert.equal(paid.paid, true)
  console.log('Real Android-context product view, cart addition, final review and wallet purchase')
}

async function drilldown(page, theme, context) {
  await context.addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
  await page.goto('/admin/analytics', { waitUntil: 'domcontentloaded' })
  const panel = page.locator('#store-funnel-detail')
  const query = panel.getByLabel('نام محصول')
  const device = panel.getByLabel('دستگاه')
  const read = (parameters, action) => Promise.all([
    page.waitForResponse(response => {
      const { pathname, searchParams } = new URL(response.url())
      return pathname === '/api/admin/analytics' && searchParams.get('funnel') === '1' &&
        Object.entries(parameters).every(([key, value]) => searchParams.get(key) === value)
    }),
    action(),
  ]).then(async ([response]) => {
    assert.equal(response.status(), 200, await response.text())
    return response.json()
  })
  const params = { q: f.name, device: 'all' }
  await query.fill(f.name)
  const all = await read(params, () => query.press('Enter'))
  assert.equal(all.products.length, 1)
  assert.equal(all.products[0].paidInvoices, 2)
  assert.equal(all.products[0].productId, f.productId)
  const unknown = await read({ ...params, device: 'unknown' }, () => device.selectOption('unknown'))
  assert.deepEqual(unknown.products, [{ productId: f.productId, name: f.name, views: 0, cartAdds: 0, reviews: 0, paidInvoices: 1 }])
  const mobile = await read({ ...params, device: 'mobile' }, () => device.selectOption('mobile'))
  assert.equal(mobile.products.length, 1)
  assert(mobile.products[0].views >= 1)
  assert.equal(mobile.products[0].cartAdds, 1)
  assert.equal(mobile.products[0].reviews, 1)
  assert.equal(mobile.products[0].paidInvoices, 1)
  await panel.getByRole('heading', { name: f.name }).waitFor()
  await page.evaluate(source => {
    const script = document.createElement('script')
    script.nonce = document.querySelector('script[nonce]')?.nonce || ''
    script.textContent = source
    document.head.appendChild(script)
  }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
  const violations = await panel.evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    .then(value => value.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) }))))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  const name = `${scope}-${theme}`
  await panel.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' })
  result.views.push({ name, overflow, violations })
  assert.deepEqual(violations, [], name)
  assert(!overflow, name)
  console.log('Verified', name, 'using live name/device filters')
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const collect = scope === 'collect'
    const context = await browser.newContext({
      ...(collect ? devices['Pixel 7'] : { viewport: { width: scope === 'mobile' ? 390 : 1440, height: 980 } }),
      baseURL: f.baseURL, locale: 'fa-IR', serviceWorkers: 'block',
    })
    await context.addCookies(collect ? f.buyerCookies : f.adminCookies)
    await context.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    page.setDefaultNavigationTimeout(120000)
    page.on('pageerror', error => result.pageErrors.push(error.message))
    page.on('response', response => {
      const { pathname } = new URL(response.url())
      if (response.status() >= 500 && pathname.startsWith('/api/')) result.apiErrors.push(pathname)
    })
    if (collect) await collectBuyerStages(page)
    else for (const theme of ['light', 'dark']) await drilldown(page, theme, context)
    assert.deepEqual(result.pageErrors, [])
    assert.deepEqual(result.apiErrors, [])
  } finally {
    fs.writeFileSync(path.join(out, scope + '.json'), JSON.stringify(result, null, 2))
    await browser.close()
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
