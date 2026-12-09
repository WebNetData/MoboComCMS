const assert = require('node:assert/strict')
const { expect: baseExpect } = require('@playwright/test')
const expect = baseExpect.configure({ timeout: 45000 })
const endpoint = '/api/repo/mine'
const refreshName = 'دریافت دوبارهٔ لایسنس‌ها'
async function capture(page, output, file) {
  const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  const target = path.join(output, file)
  await page.screenshot({ path: target, fullPage: true, caret: 'initial', style: '.pr-actions code { visibility: hidden !important; }', mask: [page.locator('.pr-actions code')] })
  return { file, sha256: crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex'), theme: await page.locator('html').getAttribute('data-theme'), width: page.viewportSize().width }
}

// Corrected from the Qwen test sketch: retain the actual route/response and use
// documented Playwright APIs. No fabricated business response or private delegate.
async function armEmptyMine(page) {
  let first = true, oldRequest, captured = false, cancelled = false, settled = false, running = false, fulfilled = false, newerNonemptyGets = 0, failure
  let releaseGate
  const gate = new Promise(resolve => { releaseGate = resolve })
  const onResponse = async response => {
    if (response.request() !== oldRequest) {
      if (oldRequest && new URL(response.url()).pathname === endpoint && response.request().method() === 'GET' && response.status() === 200) {
        try { const body = await response.json(); if (Array.isArray(body.licenses) && body.licenses.length === 1) newerNonemptyGets += 1 } catch (error) { failure = error }
      }
      return
    }
    try { await response.finished() } catch (error) { failure = error } finally { settled = true }
  }
  const onFailed = request => { if (request === oldRequest) { cancelled = true; settled = true } }
  const handler = async route => {
    if (!first || route.request().method() !== 'GET') return route.fallback()
    first = false; oldRequest = route.request(); running = true
    try {
      const response = await route.fetch()
      assert.equal(response.status(), 200)
      const initial = await response.json()
      assert.equal(Array.isArray(initial.licenses) ? initial.licenses.length : -1, 0, 'initial snapshot must really be empty')
      captured = true
      await gate
      try { await route.fulfill({ response }); fulfilled = true } catch (error) { if (!cancelled) throw error }
    } catch (error) {
      failure = error
      await route.abort('failed').catch(() => {})
    } finally { running = false }
  }
  page.on('response', onResponse); page.on('requestfailed', onFailed)
  await page.route('**/api/repo/mine', handler)
  return {
    async ready() { await expect.poll(() => captured || !!failure).toBeTruthy(); if (failure) throw failure },
    async finish() {
      await expect(page.locator('.pr-campaigns')).toHaveCount(1)
      await expect.poll(() => newerNonemptyGets).toBeGreaterThan(0)
      releaseGate()
      await expect.poll(() => settled || !!failure).toBeTruthy()
      await expect.poll(() => !running).toBeTruthy()
      if (failure) throw failure
      assert(fulfilled || cancelled, 'held old response must be delivered or actually cancelled')
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(await page.locator('.pr-campaigns').count(), 1, 'OLD_EMPTY_MINE_RESPONSE_OVERWROTE_NEW_LICENSE')
      return { oldActualEmptyResponse: true, oldResponseFulfilled: fulfilled, oldRequestCancelled: cancelled, newerNonemptyGets, newestLicenseRetained: true }
    },
    async dispose() {
      releaseGate()
      await expect.poll(() => !running).toBeTruthy()
      await page.unroute('**/api/repo/mine', handler)
      page.off('response', onResponse); page.off('requestfailed', onFailed)
    },
  }
}

async function verifyRefresh({ make, unchanged, note, output }) {
  let stateScreenshot
  await unchanged(async () => {
    const view = await make('monthly'), posts = []
    const listener = request => { if (new URL(request.url()).pathname === endpoint && request.method() === 'POST') posts.push(request.method()) }
    view.p.on('request', listener)
    try {
      await view.p.goto('/dashboard/licenses')
      await expect(view.p.locator('.pr-campaigns')).toHaveCount(1)
      await view.p.route('**/api/repo/mine', route => route.request().method() === 'GET' ? route.abort('failed') : route.fallback(), { times: 1 })
      await view.p.getByRole('button', { name: refreshName, exact: true }).click()
      await expect(view.p.locator('.pr-portal').getByRole('alert')).toContainText('دریافت لایسنس‌ها ناموفق')
      await expect(view.p.locator('.pr-campaigns')).toHaveCount(0)
      stateScreenshot = await capture(view.p, output, 'license-read-error.png')
      const recovered = view.p.waitForResponse(r => new URL(r.url()).pathname === endpoint && r.request().method() === 'GET')
      await view.p.getByRole('button', { name: refreshName, exact: true }).click()
      assert.equal((await recovered).status(), 200)
      await expect(view.p.locator('.pr-campaigns')).toHaveCount(1)
      await expect(view.p.locator('.pr-portal').getByRole('alert')).toHaveCount(0)
      assert.equal(posts.length, 0, 'refresh must never replay a POST')
    } finally { view.p.off('request', listener); await view.close() }
  })
  note('license-read-failure-and-explicit-get-recovery', { staleKeysHidden: true, ownLicenseRecovered: true, noPostReplay: true, financialHashUnchanged: true, stateScreenshot })
}
async function verifyRelease({ make, fixture, unchanged, note, output }) {
  const stateScreenshots = []
  const bound = fixture('bind-monthly-site'); assert.equal(bound.active, true)
  await unchanged(async () => {
    const view = await make('monthly'), posts = []; let confirmations = 0
    const listener = request => { if (new URL(request.url()).pathname === endpoint && request.method() === 'POST') posts.push(request.postDataJSON().op) }
    view.p.on('request', listener)
    view.p.on('dialog', async dialog => { confirmations += 1; await dialog.accept() })
    const button = () => view.p.getByRole('button', { name: 'برداشتن از این سایت', exact: true })
    const refresh = () => view.p.getByRole('button', { name: refreshName, exact: true })
    const rejection = async route => {
      if (route.request().method() !== 'POST') return route.fallback()
      const response = await route.fetch({ headers: { ...route.request().headers(), origin: 'https://example.invalid' } })
      assert.equal(response.status(), 403, 'real Origin guard must reject before release')
      await route.fulfill({ response })
    }
    try {
      await view.p.goto('/dashboard/licenses'); await expect(button()).toHaveCount(1)
      await view.p.route('**/api/repo/mine', rejection)
      await button().evaluate(element => { element.click(); element.click() })
      await expect(view.p.locator('.pr-portal').getByRole('alert')).toContainText('درخواست برداشتن لایسنس پذیرفته نشد')
      await expect(refresh()).toBeEnabled(); await expect(button()).toHaveCount(1)
      assert.equal(fixture('monthly-site-state').active, true)
      assert.equal(posts.length, 1); assert.equal(confirmations, 1)
      stateScreenshots.push(await capture(view.p, output, 'license-release-rejected.png'))
      await view.p.unroute('**/api/repo/mine', rejection)
      let committed = false
      const lost = async route => {
        if (route.request().method() !== 'POST') return route.fallback()
        const response = await route.fetch(); assert.equal(response.status(), 200)
        assert.equal((await response.json()).ok, true); committed = true
        await route.abort('failed')
      }
      await view.p.route('**/api/repo/mine', lost)
      await button().evaluate(element => { element.click(); element.click() })
      await expect(view.p.locator('.pr-portal').getByRole('alert')).toContainText('نتیجهٔ برداشتن لایسنس مشخص نیست')
      await expect(refresh()).toBeEnabled(); await expect(button()).toHaveCount(0)
      assert(committed); assert.equal(fixture('monthly-site-state').active, false)
      assert.equal(posts.length, 2); assert.equal(confirmations, 2)
      assert.deepEqual(posts, ['release-site', 'release-site'])
      stateScreenshots.push(await capture(view.p, output, 'license-release-unknown.png'))
      await view.p.unroute('**/api/repo/mine', lost)
      await refresh().click(); await expect(refresh()).toBeEnabled(); assert.equal(posts.length, 2)
    } finally { view.p.off('request', listener); await view.close() }
  })
  note('license-release-rejection-and-lost-response', { originRejection403: true, rejectedActivationRetained: true, committedResponseLost: true, currentActivationInactive: true, explicitUnknownOutcome: true, twoExplicitCommandsOnly: true, duplicateClicksIgnored: true, financialHashUnchanged: true, stateScreenshots })
}
module.exports = { armEmptyMine, verifyRefresh, verifyRelease }
