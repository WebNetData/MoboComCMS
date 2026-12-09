const assert = require('node:assert/strict')
const { expect: baseExpect } = require('@playwright/test')
const expect = baseExpect.configure({ timeout: 45000 })
const endpoint = '/api/repo/mine'
const refreshName = 'دریافت دوبارهٔ لایسنس‌ها'

// Corrected from the Qwen test sketch: retain the actual route/response and use
// documented Playwright APIs. No fabricated business response or private delegate.
async function armEmptyMine(page) {
  let first = true, oldRequest, captured = false, cancelled = false, settled = false, running = false, failure
  let releaseGate
  const gate = new Promise(resolve => { releaseGate = resolve })
  const onResponse = async response => {
    if (response.request() !== oldRequest) return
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
      try { await route.fulfill({ response }) } catch (error) { if (!cancelled) throw error }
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
      releaseGate()
      await expect.poll(() => settled || !!failure).toBeTruthy()
      if (failure) throw failure
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(await page.locator('.pr-campaigns').count(), 1, 'OLD_EMPTY_MINE_RESPONSE_OVERWROTE_NEW_LICENSE')
      return { oldActualEmptyResponse: true, oldRequestCancelled: cancelled, newestLicenseRetained: true }
    },
    async dispose() {
      releaseGate()
      await expect.poll(() => !running).toBeTruthy()
      await page.unroute('**/api/repo/mine', handler)
      page.off('response', onResponse); page.off('requestfailed', onFailed)
    },
  }
}

async function verifyRefresh({ make, unchanged, note }) {
  await unchanged(async () => {
    const view = await make('monthly'), posts = []
    const listener = request => { if (new URL(request.url()).pathname === endpoint && request.method() === 'POST') posts.push(request.method()) }
    view.p.on('request', listener)
    try {
      await view.p.goto('/dashboard/licenses')
      await expect(view.p.locator('.pr-campaigns')).toHaveCount(1)
      await view.p.route('**/api/repo/mine', route => route.request().method() === 'GET' ? route.abort('failed') : route.fallback(), { times: 1 })
      await view.p.getByRole('button', { name: refreshName, exact: true }).click()
      await expect(view.p.getByRole('alert')).toContainText('دریافت لایسنس‌ها ناموفق')
      await expect(view.p.locator('.pr-campaigns')).toHaveCount(0)
      const recovered = view.p.waitForResponse(r => new URL(r.url()).pathname === endpoint && r.request().method() === 'GET')
      await view.p.getByRole('button', { name: refreshName, exact: true }).click()
      assert.equal((await recovered).status(), 200)
      await expect(view.p.locator('.pr-campaigns')).toHaveCount(1)
      await expect(view.p.getByRole('alert')).toHaveCount(0)
      assert.equal(posts.length, 0, 'refresh must never replay a POST')
    } finally { view.p.off('request', listener); await view.close() }
  })
  note('license-read-failure-and-explicit-get-recovery', { staleKeysHidden: true, ownLicenseRecovered: true, noPostReplay: true, financialHashUnchanged: true })
}
module.exports = { armEmptyMine, verifyRefresh }
