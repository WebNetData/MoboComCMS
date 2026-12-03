const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { chromium } = require('playwright')
const f = JSON.parse(fs.readFileSync(process.argv.slice(2).find(value => !value.startsWith('--')) || 'var/professional/fixture.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3128')
const out = path.resolve('var/professional/browser'); fs.mkdirSync(out, { recursive: true })
const scope = process.argv.find(value => value.startsWith('--scope='))?.slice(8) || 'all'
assert(['all', 'review', 'actions', 'product', 'report', 'admin'].includes(scope))
const has = value => scope === 'all' || scope === value
const result = { scope, checks: [], views: [], errors: [] }
const dialogName = 'آخرین نگاه به سفارش'
async function checkView(page, name, selector) {
  await page.evaluate(source => { const script = document.createElement('script'); script.nonce = document.querySelector('script[nonce]')?.nonce || ''; script.textContent = source; document.head.appendChild(script) }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
  const violations = await page.locator(selector).first().evaluate(root => window.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }).then(value => value.violations))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true, animations: 'disabled', caret: 'initial' })
  fs.writeFileSync(path.join(out, name + '.axe.json'), JSON.stringify(violations, null, 2))
  result.views.push({ name, overflow, violations: violations.map(v => v.id) })
  assert.equal(violations.length, 0, name + ': ' + violations.map(v => v.id)); assert(!overflow, name + ' overflow')
}
;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    async function context(cookies = []) {
      const ctx = await browser.newContext({ baseURL: f.baseURL, locale: 'fa-IR', viewport: { width: 1440, height: 980 } })
      await ctx.addCookies(cookies); ctx.setDefaultTimeout(45000); ctx.setDefaultNavigationTimeout(120000)
      await ctx.route('**/*', route => new URL(route.request().url()).origin === f.baseURL || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort())
      const page = await ctx.newPage(); page.on('pageerror', e => result.errors.push(e.message)); return page
    }
    const buyer = await context(f.buyerCookies), admin = await context(f.adminCookies), foreign = await context(f.foreignCookies), visitor = await context()
    for (const [width, theme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
      console.log('Checking', width, theme)
      await buyer.setViewportSize({ width, height: 980 }); await buyer.context().addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
      if (has('review')) {
      await buyer.goto('/checkout/cart', { waitUntil: 'domcontentloaded' }); await buyer.getByText('از کیف پول', { exact: true }).waitFor()
      await buyer.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).click()
      const dialog = buyer.getByRole('dialog', { name: dialogName }); await dialog.getByText('روش پرداخت:', { exact: false }).waitFor()
      await dialog.getByText('خروجی و شرایط این محصول', { exact: true }).click()
      await checkView(buyer, `review-${width}-${theme}`, 'dialog[open]')
      await buyer.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' })
      assert(await buyer.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).evaluate(node => document.activeElement === node), 'Escape restores focus to the review trigger')
      await buyer.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).focus(); await buyer.keyboard.press('Enter'); await dialog.waitFor()
      await buyer.keyboard.press('Escape')
      }
      if (has('actions')) {
      await buyer.goto('/dashboard/orders?tab=action', { waitUntil: 'domcontentloaded' }); await buyer.getByText('نیازمند اقدام شما', { exact: true }).first().waitFor()
      await checkView(buyer, `actions-list-${width}-${theme}`, '.sx-my')
      await buyer.goto(`/dashboard/orders/${f.pending}`, { waitUntil: 'domcontentloaded' }); await buyer.getByRole('heading', { name: 'اقدام‌های لازم برای این سفارش' }).waitFor()
      await checkView(buyer, `actions-detail-${width}-${theme}`, '[aria-labelledby="buyer-action-heading"]')
      await buyer.getByRole('link', { name: /پاسخ به.*درخواست امن/ }).click(); await buyer.locator('#order-secure-input').waitFor()
      }
      if (has('product')) {
      await visitor.setViewportSize({ width, height: 980 }); await visitor.context().addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
      await visitor.goto(`/products/${f.product.slug}`, { waitUntil: 'domcontentloaded' }); await visitor.getByRole('heading', { name: 'مالکیت و شرایط استفاده از حساب' }).waitFor()
      for (const summary of await visitor.locator('section:has(> #purchase-promise-title) summary').all()) await summary.click()
      await checkView(visitor, `product-terms-${width}-${theme}`, 'section:has(> #purchase-promise-title)')
      }
    }
    if (has('review')) {
    result.checks.push('Real checkout dialog, editable return, keyboard Enter/Escape, current-price quotation in both themes and desktop/mobile')
    await buyer.goto('/checkout/cart', { waitUntil: 'domcontentloaded' }); await buyer.getByText('از کیف پول', { exact: true }).waitFor()
    await buyer.route('**/api/store/checkout-review', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'خطای ساختگی دریافت بازبینی' }) }), { times: 1 })
    await buyer.getByRole('button', { name: 'بازبینی نهایی و ادامه' }).click()
    const review = buyer.getByRole('dialog', { name: dialogName }); await review.getByRole('alert').waitFor(); assert(await review.getByRole('button', { name: 'تأیید و ثبت سفارش' }).isDisabled())
    await review.getByRole('button', { name: 'تلاش دوباره' }).click(); await review.getByText('روش پرداخت:', { exact: false }).waitFor()
    await buyer.emulateMedia({ reducedMotion: 'reduce' }); assert.equal(await review.evaluate(node => getComputedStyle(node).animationName), 'none')
    const submitted = buyer.waitForResponse(r => r.url().endsWith('/api/cart/checkout') && r.request().method() === 'POST')
    await review.getByRole('button', { name: 'تأیید و ثبت سفارش' }).click(); assert.equal((await submitted).status(), 200)
    result.checks.push('Failed quote disables placement; explicit retry recovers; reduced-motion dialog; actual approved checkout places a paid order')
    }
    if (has('actions')) result.checks.push('Actual next-action list/detail and secure-input anchor in both themes and desktop/mobile')
    if (has('product')) result.checks.push('Public account terms and guides in both themes and desktop/mobile')
    if (has('report')) {
    await buyer.goto(`/dashboard/orders/${f.completed}`, { waitUntil: 'domcontentloaded' }); await buyer.getByRole('link', { name: 'دریافت گزارش', exact: true }).waitFor()
    const downloadPending = buyer.waitForEvent('download'); await buyer.getByRole('link', { name: 'دریافت گزارش', exact: true }).click(); const download = await downloadPending
    const report = fs.readFileSync(await download.path(), 'utf8'); assert(report.includes('حساب آزمایشی سرویس دیجیتال')); assert(!report.includes('<script')); assert(!report.includes('synthetic-fixture'))
    assert.equal((await foreign.request.get(`/api/store/orders/${f.completed}/completion-report`)).status(), 404)
    assert.equal((await visitor.request.get(`/api/store/orders/${f.completed}/completion-report`)).status(), 401)
    result.checks.push('Actual completion-report download contains allowlisted facts only, foreign/visitor denied')
    }
    if (has('admin')) {
    await admin.goto(`/admin/store/products/${f.product.id}`, { waitUntil: 'domcontentloaded' }); const editor = admin.locator('#sa-purchase-info'); await editor.waitFor()
    const editedDeviceLimit = (await editor.getByLabel('سقف دستگاه‌ها', { exact: true }).inputValue()) === '3' ? '4' : '3'
    await editor.getByLabel('سقف دستگاه‌ها', { exact: true }).fill(editedDeviceLimit)
    await editor.getByLabel('سقف دستگاه‌ها', { exact: true }).press('Tab')
    const saved = admin.waitForResponse(r => r.request().method() === 'PATCH' && r.url().includes('/api/admin/cms?type=products'))
    await admin.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click(); const saveResponse = await saved; assert.equal(saveResponse.status(), 200)
    const sentInfo = saveResponse.request().postDataJSON().purchaseInfo
    assert.equal((typeof sentInfo === 'string' ? JSON.parse(sentInfo) : sentInfo).accountTerms.devices, Number(editedDeviceLimit))
    await admin.reload({ waitUntil: 'domcontentloaded' }); await editor.getByLabel('سقف دستگاه‌ها', { exact: true }).waitFor(); assert.equal(await editor.getByLabel('سقف دستگاه‌ها', { exact: true }).inputValue(), editedDeviceLimit)
    for (const [width, theme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
      await admin.setViewportSize({ width, height: 980 }); await admin.context().addCookies([{ name: 'theme', value: theme, url: f.baseURL }])
      await admin.reload({ waitUntil: 'domcontentloaded' }); await editor.getByLabel('سقف دستگاه‌ها', { exact: true }).waitFor()
      await checkView(admin, `admin-terms-${width}-${theme}`, '#sa-purchase-info')
    }
    const linesResponse = await admin.request.get(`/api/admin/store/orders/${f.completed}/lines`)
    assert.equal(linesResponse.status(), 200)
    const frozenLines = (await linesResponse.json()).lines
    assert.equal(frozenLines[0].purchaseInfo.accountTerms.devices, 2, 'paid terms preserve the earlier two-device restriction')
    result.checks.push('Actual Admin terms save/reload; original paid terms survive a later catalog edit')
    }
    assert.deepEqual(result.errors, [])
  } catch (error) {
    for (const [index, page] of browser.contexts().flatMap(context => context.pages()).entries()) if (page.url() !== 'about:blank') {
      await page.screenshot({ path: path.join(out, `failure-${scope}-${index}.png`), fullPage: true, caret: 'initial' }).catch(() => {})
      fs.writeFileSync(path.join(out, `failure-${scope}-${index}.txt`), (await page.locator('body').innerText().catch(() => '')).slice(0,12000))
    }
    throw error
  } finally { fs.writeFileSync(path.join(out, `results-${scope}.json`), JSON.stringify(result, null, 2)); await browser.close() }
  console.log(JSON.stringify(result))
})().catch(error => { console.error(error); process.exitCode = 1 })
