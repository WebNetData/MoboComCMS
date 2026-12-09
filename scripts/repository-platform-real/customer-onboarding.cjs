/* Qwen QA artifact, scoped to the real synthetic account lifecycle by Sol. */
const assert = require('node:assert/strict')
const { expect: baseExpect } = require('@playwright/test')
const expect = baseExpect.configure({ timeout: 45000 })
const history = require('./customer-history.cjs').region
const label = 'اشتراک و لایسنس‌ها'
const funding = 'شارژ کیف پول'
const buy = 'بررسی خرید اشتراک'

function observe(page) {
  const posts = []
  const listener = request => {
    const pathname = new URL(request.url()).pathname
    // The existing vitals reporter posts navigation timing, not a financial command.
    // Every other API write, including subscription and wallet commands, must be absent.
    if (request.method() === 'POST' && pathname === '/api/metrics/vitals') return
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()) && pathname.startsWith('/api/')) posts.push(request.method() + ' ' + pathname)
  }
  page.on('request', listener)
  return { posts, stop: () => page.off('request', listener) }
}
async function navigate(page) {
  await page.goto('/dashboard')
  // Session loading temporarily renders no shell; wait before deciding whether
  // the phone's navigation toggle is visible, rather than skipping it too early.
  await expect(page.locator('.member-shell')).toBeVisible()
  const toggle = page.getByRole('button', { name: 'باز کردن منو', exact: true })
  if (page.viewportSize().width === 390) {
    await expect(toggle).toBeVisible()
    await toggle.click()
    await expect(page.getByRole('button', { name: 'بستن منو', exact: true })).toHaveAttribute('aria-expanded', 'true')
  }
  const link = page.getByRole('link', { name: label, exact: true })
  await expect(link).toHaveAttribute('href', '/dashboard/licenses')
  await link.click()
  await expect(page).toHaveURL('http://localhost:3000/dashboard/licenses')
}
async function empty(page) {
  await expect(history(page).getByText('هنوز رسید موفقی برای نمایش ثبت نشده است.', { exact: true })).toBeVisible()
  await expect(history(page).getByRole('listitem')).toHaveCount(0)
  await expect(page.locator('.pr-campaigns')).toHaveCount(0)
}
async function saleOff({ make, widget, unchanged, note }) {
  await unchanged(async () => {
    const view = await make('poor'), observed = observe(view.p)
    try {
      await navigate(view.p)
      await expect(widget(view.p).getByRole('button', { name: buy, exact: true })).toBeDisabled()
      await expect(widget(view.p).getByRole('link', { name: funding, exact: true })).toHaveCount(0)
      await empty(view.p)
      assert.deepEqual(observed.posts, [])
    } finally { observed.stop(); await view.close() }
  })
  note('new-customer-sale-off-navigation', { emptyLicenseAndHistory: true, fundingHidden: true, noMoneyPost: true, financialHashUnchanged: true })
}
async function insufficient({ make, widget, unchanged, note }) {
  await unchanged(async () => {
    const view = await make('poor'), observed = observe(view.p)
    try {
      await navigate(view.p)
      const w = widget(view.p), link = w.getByRole('link', { name: funding, exact: true })
      await expect(w.getByText('موجودی کیف پول برای این دوره کافی نیست.', { exact: true })).toBeVisible()
      await expect(w.getByRole('button', { name: buy, exact: true })).toBeDisabled()
      await expect(link).toHaveAttribute('href', '/dashboard/wallet')
      const walletRead = view.p.waitForResponse(r => new URL(r.url()).pathname === '/api/wallet' && r.request().method() === 'GET')
      await link.click(); assert.equal((await walletRead).status(), 200)
      await expect(view.p).toHaveURL('http://localhost:3000/dashboard/wallet')
      await expect(view.p.locator('.dt-topup')).toBeVisible()
      const offerRead = view.p.waitForResponse(r => new URL(r.url()).pathname === '/api/repo/platform' && r.request().method() === 'GET')
      await view.p.getByRole('link', { name: label, exact: true }).click(); assert.equal((await offerRead).status(), 200)
      await expect(widget(view.p).getByRole('link', { name: funding, exact: true })).toBeVisible()
      await expect(widget(view.p).getByRole('button', { name: buy, exact: true })).toBeDisabled()
      await empty(view.p)
      assert.deepEqual(observed.posts, [])
    } finally { observed.stop(); await view.close() }
  })
  note('new-customer-wallet-round-trip', { walletAndOfferGet: 200, fixedHrefWithoutQuery: true, explicitReviewStillRequired: true, noMoneyPost: true, noLicenseOrReceipt: true, financialHashUnchanged: true })
}
module.exports = { navigate, saleOff, insufficient }
