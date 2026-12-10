const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = `campaign-${randomUUID().slice(0, 8)}`
const origin = 'http://localhost'
const staff = { id: -1, role: 'ADMIN', roleId: null }
const permits = new Set(['popups.manage', 'promotions.manage', 'settings.manage', 'software.manage'])
let disabled = ''
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: (fn) => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': {
    isModuleEnabled: async (id) => id !== disabled,
    moduleGuard: async (id) => id === disabled ? new Response(null, { status: 404 }) : null,
  },
  '@/modules/identity/server/access': { requirePerm: async (req, perm) => req.headers.get('x-fixture-staff') === 'full' && permits.has(perm) ? staff : null },
  '@/modules/site/server/builder': { listUserTemplates: async () => [] },
  '@/modules/account/server/site-groups': { siteGroupCatalog: async () => [] },
})
const popups = load('src/modules/popups/server/http.ts')
const promotions = load('src/modules/promotions/server/http/admin/promotions/route.ts')
const notifications = load('src/modules/notifications/server/http/admin/policy/route.ts')
const taxonomy = load('src/modules/taxonomy/server/http/routes.ts')
const { adminPopups } = load('src/modules/popups/server/popups.ts')
const { promotionDiscount } = load('src/modules/promotions/server/promotions.ts')
const { deliveryFailureQueue } = load('src/modules/notifications/server/policy.ts')
const { filterAdminTree } = load('src/modules/taxonomy/domain/admin-tree.ts')
const routes = [
  [popups.GET_admin, '/api/admin/popups'],
  [promotions.GET, '/api/admin/promotions'],
  [notifications.GET, '/api/admin/notifications'],
  [taxonomy.GET, '/api/admin/taxonomy'],
]

const request = (path, params, role = 'full') => new NextRequest(`${origin}${path}?${new URLSearchParams(params)}`, { headers: role ? { 'x-fixture-staff': role } : {} })
async function get([route, path], query = {}) {
  const response = await route(request(path, query))
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function main() {
  const user = await db.user.create({ data: { email: `${stamp}@example.invalid`, passwordHash: 'synthetic', role: 'ADMIN' } })
  staff.id = user.id
  const now = new Date()
  const day = 86_400_000
  const tomorrow = new Date(+now + day)
  const yesterday = new Date(+now - day)
  try {
    const makePopup = (suffix, status, audience, times = {}) => db.sitePopup.create({ data: { title: `${stamp} ${suffix}`, status, audience, ...times } })
    const live = await makePopup('Live %_', 'ACTIVE', 'MEMBERS', { startsAt: now, endsAt: tomorrow, priority: 10 })
    const muted = await makePopup('Low priority', 'ACTIVE', 'MEMBERS', { priority: 1 })
    const ended = await makePopup('Ended', 'ACTIVE', 'MEMBERS', { startsAt: yesterday, endsAt: now })
    const future = await makePopup('Future', 'ACTIVE', 'GUESTS', { startsAt: tomorrow })
    await makePopup('Paused', 'PAUSED', 'MEMBERS', { startsAt: yesterday })
    const liveData = await adminPopups(new URLSearchParams({ q: stamp, timing: 'LIVE', audience: 'MEMBERS', sort: 'priority', page: '9999' }), now)
    assert.deepEqual(liveData.popups.map(row => [row.id, row.status, row.timing]), [[live.id, 'ACTIVE', 'LIVE'], [muted.id, 'ACTIVE', 'LIVE']])
    assert.equal(liveData.page, 1)
    assert.deepEqual((await adminPopups(new URLSearchParams({ q: stamp, timing: 'ENDED' }), now)).popups.map(row => row.id), [ended.id])
    assert.deepEqual((await get(routes[0], { q: stamp.toUpperCase(), timing: 'SCHEDULED', audience: 'GUESTS' })).popups.map(row => row.id), [future.id])
    assert.equal((await get(routes[0], { q: 'live %_' })).total, 1)
    assert.equal(Object.hasOwn(await get(routes[0]), 'page'), false)
    console.log('Popups: title, audience, exact timing, priority, bounds and legacy list verified')

    const code = stamp.toUpperCase().replace(/-/g, '_')
    const makeCode = (suffix, partial = {}) => db.promotion.create({ data: {
      code: `${code}_${suffix}`, kind: 'PERCENT', percentBps: 1000, currency: 'IRT', salesChannel: 'ONLINE', ...partial,
    } })
    const counter = await makeCode('COUNTER', { salesChannel: 'COUNTER', kind: 'FIXED', amountMinor: 1200n, startsAt: yesterday, endsAt: tomorrow })
    const both = await makeCode('BOTH', { salesChannel: 'BOTH', startsAt: tomorrow })
    const expired = await makeCode('EXPIRED', { endsAt: now })
    await makeCode('OFF', { active: false })
    const coupon = await get(routes[1], { q: code.toLowerCase(), channel: 'COUNTER', timing: 'CURRENT', kind: 'FIXED', page: '9999' })
    assert.deepEqual(coupon.promotions.map(row => [row.id, row.timing, row.value]), [[counter.id, 'CURRENT', 1200]])
    assert.equal(coupon.page, 1)
    assert.deepEqual((await get(routes[1], { q: code, timing: 'SCHEDULED' })).promotions.map(row => row.id), [both.id])
    assert.deepEqual((await get(routes[1], { q: code, timing: 'ENDED' })).promotions.map(row => row.id), [expired.id])
    assert.equal((await get(routes[1], { q: code, channel: 'ONLINE', kind: 'FIXED' })).total, 0)
    assert.equal((await get(routes[1], { q: code.replace('_', '%') })).total, 0)
    const legacy = await get(routes[1])
    assert.ok(legacy.plans && legacy.vipPlans)
    assert.equal(Object.hasOwn(legacy.promotions[0], 'timing'), false)
    const item = { channel: 'COUNTER', planId: null, currency: 'IRT', amountMinor: 10_000n }
    assert.equal(promotionDiscount(counter, item, now).ok, true)
    assert.equal(promotionDiscount(counter, { ...item, channel: 'ONLINE' }, now).code, 'PROMOTION_CHANNEL')
    assert.equal(promotionDiscount(expired, { ...item, channel: 'ONLINE' }, now).code, 'PROMOTION_INACTIVE')
    assert.equal((await db.promotion.findUniqueOrThrow({ where: { id: counter.id } })).reservedCount, 0)
    console.log('Promotions: literal code, timing, configured channel, amount kind, legacy shape and checkout rules verified')

    const makeJob = (suffix, status, payload, createdAt = now, attempts = 2) => db.backgroundJob.create({ data: {
      dedupeKey: `${stamp}-${suffix}`, kind: 'notification.deliver', createdAt, status, attempts, payload,
      runAt: tomorrow, lastError: 'Provider failed for person@example.invalid token=secret-test-only',
    } })
    const retry = await makeJob('retry', 'QUEUED', '{"channel":"sms"}')
    const atCutoff = await makeJob('cutoff', 'QUEUED', '{"channel": "sms"}', yesterday)
    await makeJob('old', 'QUEUED', '{"channel":"sms"}', new Date(+yesterday - 1))
    await makeJob('untouched', 'QUEUED', '{"channel":"sms"}', now, 0)
    await makeJob('other', 'QUEUED', '{"channel":"push"}')
    await makeJob('invalid', 'FAILED', '[')
    for (let i = 0; i < 21; i++) await makeJob(`email-${i}`, 'FAILED', '{"channel":"email"}')
    const current = await deliveryFailureQueue(new URLSearchParams({ days: '1', channel: 'sms', state: 'RETRY' }), now)
    assert.deepEqual(current.failures.map(row => row.id), [retry.id, atCutoff.id])
    assert.ok(current.failures.every(({ error }) => !/person@example|secret-test-only/i.test(error)))
    assert.equal((await deliveryFailureQueue(new URLSearchParams({ state: 'FAILED' }), now)).total, 22)
    const final = await get(routes[2], { view: 'failures', days: 3, channel: 'email', state: 'FAILED', page: '6500' })
    assert.deepEqual([final.page, final.pages, final.total, final.failures.length], [2, 2, 21, 1])
    assert.equal(final.failures[0].retrying, false)
    assert.equal((await db.backgroundJob.findUniqueOrThrow({ where: { id: retry.id } })).attempts, 2)
    console.log('Notification failures: exact window, channel isolation, job state, redaction and stable pages verified')

    const parent = await db.taxonomyTerm.create({ data: { name: `${stamp} والد`, slug: `${stamp}-parent`, taxonomy: 'software', count: 8, inMenu: true } })
    const child = await db.taxonomyTerm.create({ data: { name: `${stamp} نرم‌افزار گرافیکی`, slug: `${stamp}-child`, taxonomy: 'software', parentId: parent.id, count: 0, inMenu: false } })
    const sibling = await db.taxonomyTerm.create({ data: { name: `${stamp} نرم افزار کاربردی`, slug: `${stamp}-sibling`, taxonomy: 'software', parentId: parent.id, count: 8, inMenu: true, seoTitle: 'Title', seoDescription: 'Description' } })
    const list = await get(routes[3], { tax: 'software' })
    const match = filterAdminTree(list.tree, { q: 'نرمافزار گرافیكي', menu: 'hidden', seo: true, empty: true })
    assert.deepEqual([...match.matchedIds], [child.id])
    assert.deepEqual(match.tree.map(({ id, children }) => [id, children.map(node => node.id)]), [[parent.id, [child.id]]])
    assert.deepEqual(list.tree.find(row => row.id === parent.id).children.map(row => row.id).sort(), [child.id, sibling.id].sort())
    assert.equal((await get(routes[3], { tax: 'software', options: 1 })).options.some(row => row.id === child.id), true)
    console.log('Taxonomy: normalized search, menu flag, missing SEO, counts and parent context verified')

    for (const [route, path] of routes) {
      for (const role of ['', 'limited']) assert.equal((await route(request(path, { tax: 'software', view: 'failures' }, role))).status, 403, path)
    }
    disabled = 'popups'
    assert.equal((await popups.GET_admin(request(routes[0][1], { page: 1 }))).status, 404)
    disabled = 'software'
    assert.equal((await taxonomy.GET(request(routes[3][1], { tax: 'software' }))).status, 404)
  } finally {
    await db.sitePopup.deleteMany({ where: { title: { startsWith: stamp } } })
    await db.promotion.deleteMany({ where: { code: { startsWith: stamp.toUpperCase().replace(/-/g, '_') } } })
    await db.backgroundJob.deleteMany({ where: { dedupeKey: { startsWith: stamp } } })
    await db.taxonomyTerm.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.user.delete({ where: { id: user.id } })
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
