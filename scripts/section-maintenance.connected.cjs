// Real Setting-row claims through the actual maintenance service. Only this run's key is touched.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript-api'), { PrismaClient } = require('@prisma/client')
const db = new PrismaClient(), key = `test-maintenance-${Date.now()}-${process.pid}`
let reads = 0, release, barrier
function gate() { reads = 0; barrier = new Promise(resolve => { release = resolve }) }
function model(client) { return {
  findUnique: async () => {
    const row = await client.setting.findUnique({ where: { key } })
    if (++reads <= 2) { if (reads === 2) release(); await barrier }
    return row
  },
  create: ({ data }) => client.setting.create({ data: { ...data, key } }),
  updateMany: ({ where, data }) => client.setting.updateMany({ where: { ...where, key }, data }),
} }
const setting = model(db)
const database = { setting, $transaction: (callback, options) => db.$transaction(tx => callback({ ...tx, setting: model(tx) }), options) }
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db: database },
  '@/extensions/generated/catalog': { extensionCatalog: [], extensionPermissionIds: [] },
})
const service = load('src/modules/site/server/maintenance.ts')
const { maintenanceResponse } = load('src/modules/site/server/maintenance-response.ts')
const stored = async () => JSON.parse((await db.setting.findUniqueOrThrow({ where: { key } })).value)

async function checkNoticeTransport() {
  const { NextRequest } = require('next/server')
  const originalOrigin = process.env.INTERNAL_APP_ORIGIN, originalFetch = global.fetch
  const nonce = 'abcdefghijklmnopqrstuv'
  let requests = 0
  try {
    process.env.INTERNAL_APP_ORIGIN = 'http://127.0.0.1:3800'
    global.fetch = async (target, options) => {
      requests++
      assert.equal(target.href, 'http://127.0.0.1:3800/maintenance?section=forum')
      assert.equal(options.cache, 'no-store')
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers.cookie, 'theme=light; lang=fa')
      assert.equal(options.headers.authorization, undefined)
      return new Response('<h1>Rendered notice</h1>', { headers: {
        'content-type': 'text/html; charset=utf-8', 'content-security-policy': `script-src 'nonce-${nonce}'`,
        'set-cookie': 'upstream-marker=ignored', location: 'https://other.invalid',
      } })
    }
    const request = new NextRequest('https://fixture.invalid/forum?site=1', { headers: {
      cookie: 'theme=light; lang=fa; session=isolated-marker', authorization: 'Bearer isolated-marker',
    } })
    const result = await maintenanceResponse(request, 'forum', 3600)
    assert.equal(result.notice.status, 503)
    assert.equal(result.notice.headers.get('retry-after'), '3600')
    assert.equal(result.notice.headers.get('set-cookie'), null)
    assert.equal(result.notice.headers.get('location'), null)
    assert.equal(result.renderedNonce, nonce)
    assert.equal(await result.notice.text(), '<h1>Rendered notice</h1>')
    const head = await maintenanceResponse(new NextRequest(request.url, { method: 'HEAD' }), 'forum', 3600)
    assert.equal(head.notice.status, 503)
    assert.equal(head.notice.body, null)
    assert.equal(requests, 1)

    process.env.INTERNAL_APP_ORIGIN = 'https://other.invalid'
    const fallback = await maintenanceResponse(request, 'site', 60)
    assert.equal(fallback.notice.status, 503)
    assert.equal(fallback.notice.headers.get('retry-after'), '60')
    assert.match(await fallback.notice.text(), /dir="rtl"/)
    assert.equal(fallback.renderedNonce, null)
    assert.equal(requests, 1, 'non-loopback configuration never generates a request')
  } finally {
    if (originalOrigin === undefined) delete process.env.INTERNAL_APP_ORIGIN
    else process.env.INTERNAL_APP_ORIGIN = originalOrigin
    global.fetch = originalFetch
  }
}

async function main() {
  await checkNoticeTransport()
  // Both see the absent row: the unique-key loser must re-read and merge.
  gate()
  await Promise.all([service.saveSectionMaintenance('store', { enabled: true, title: 'store notice' }), service.saveSectionMaintenance('music', { enabled: true, message: 'music notice' })])
  let state = await stored()
  assert.equal(state.store.enabled, true); assert.equal(state.music.enabled, true)
  assert.equal(state.store.title, 'store notice'); assert.equal(state.music.message, 'music notice')
  assert.ok(reads >= 3, 'a losing writer reads the current row again')
  // Both see the same existing row: the value claim loser must re-read and merge.
  gate()
  await Promise.all([service.saveSectionMaintenance('store', { enabled: false }), service.saveSectionMaintenance('music', { title: 'new music notice' })])
  state = await stored()
  assert.equal(state.store.enabled, false); assert.equal(state.store.title, 'store notice')
  assert.equal(state.music.enabled, true); assert.equal(state.music.title, 'new music notice'); assert.equal(state.music.message, 'music notice')
  assert.ok(reads >= 3)
  // Separate fields of the same section also survive a race.
  gate()
  await Promise.all([service.saveSectionMaintenance('music', { title: 'same section title' }), service.saveSectionMaintenance('music', { message: 'same section message' })])
  state = await stored()
  assert.equal(state.music.title, 'same section title'); assert.equal(state.music.message, 'same section message')
  assert.equal((await service.loadMaintenance()).music.message, state.music.message)
  await assert.rejects(() => service.saveSectionMaintenance('unknown', {}), /unknown section/)
  await db.setting.update({ where: { key }, data: { value: 'not json' } })
  await assert.rejects(() => service.saveSectionMaintenance('store', { enabled: true }), /تنظیمات|JSON/)
  assert.equal((await db.setting.findUniqueOrThrow({ where: { key } })).value, 'not json', 'bad stored data is never silently reset')
  database.$transaction = async () => { throw new Error('database unavailable') }
  await assert.rejects(() => service.saveSectionMaintenance('store', { enabled: true }), /database unavailable/)
  console.log('PostgreSQL maintenance: concurrent creation, different sections and same-section field claims preserve each change; invalid stored JSON and database failure cannot write a fallback state')
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await db.setting.deleteMany({ where: { key } }) } finally { await db.$disconnect() }
})
