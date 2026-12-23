const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_(?:club_|pay_test_)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'mission-' + randomUUID()
const missionsKey = 'store.loyalty.missions.v1'
const loyaltyKey = 'store.loyalty.v1'
const maintenanceKey = 'site.maintenance.v1'
const sectionKey = 'site.section-access.v1'
const settingKeys = [missionsKey, loyaltyKey, maintenanceKey, sectionKey]
const users = [], roles = [], products = [], ordersCreated = [], posts = []
let store = true
let journal = true
let failAudit = false
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-test-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => id === 'journal' ? journal : id === 'store' ? store : true,
    moduleGuard: async () => store ? null : Response.json({}, { status: 404 }),
  },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }), clientIp: () => '127.0.0.1' },
  '@/platform/audit/server': {
    auditAdminStrict: async (entry, tx) => {
      if (failAudit) throw Error('fixture audit unavailable')
      return tx.auditLog.create({
        data: {
          actorUserId: entry.actor.id, actorEmail: entry.actor.email, action: entry.action,
          targetType: entry.targetType, targetId: entry.targetId, metadata: JSON.stringify(entry.metadata),
        },
      })
    },
  },
})
const { GET_club, POST_club, GET_adminMarketing, POST_adminMarketing } = load('src/modules/store/server/http/marketing.ts')
const { missionPeriod } = load('src/modules/store/domain/club-missions.ts')
const { tehranDay } = load('src/shared/time/day.ts')

async function account(permissions) {
  const role = permissions ? await db.role.create({ data: { name: stamp + permissions, permissions } }) : null
  if (role) roles.push(role.id)
  const user = await db.user.create({
    data: { email: stamp + users.length + '@example.invalid', passwordHash: 'synthetic', role: role ? 'ADMIN' : 'USER', roleId: role?.id, totpEnabledAt: role ? new Date() : undefined },
  })
  users.push(user.id)
  return user.id
}

const send = (handler, who = 0, body) => handler(new NextRequest('http://localhost/api/admin/store/marketing?view=missions', {
  method: body ? 'POST' : 'GET',
  headers: { origin: 'http://localhost', 'content-type': 'application/json', ...(who ? { 'x-test-account': String(who) } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
}))

async function main() {
  const originals = await db.setting.findMany({ where: { key: { in: settingKeys } } })
  try {
    const admin = await account('settings.manage')
    const orders = await account('orders.manage')
    const visitor = await account()
    const other = await account()
    await db.setting.deleteMany({ where: { key: missionsKey } })
    const loyalty = enabled => db.setting.upsert({
      where: { key: loyaltyKey },
      create: { key: loyaltyKey, value: JSON.stringify({ enabled, dailyBonus: 10 }) },
      update: { value: JSON.stringify({ enabled, dailyBonus: 10 }) },
    })
    await loyalty(true)

    const definitions = [
      { id: 'daily-visit', enabled: true, target: 1, points: 10, title: 'Daily fixture' },
      { id: 'weekly-visit', enabled: true, target: 1, points: 20, title: 'Weekly fixture' },
      { id: 'weekly-review', enabled: true, target: 1, points: 30, title: 'Reviews fixture' },
      { id: 'daily-journal-comment', enabled: true, target: 1, points: 25, title: 'Journal daily fixture' },
      { id: 'weekly-journal-comment', enabled: true, target: 2, points: 50, title: 'Journal weekly fixture' },
    ]
    const save = (who, version, rules) => send(POST_adminMarketing, who, { op: 'mission-settings', version, rules })
    assert.equal((await send(GET_club)).status, 401)
    assert.equal((await send(GET_adminMarketing, orders)).status, 403)
    assert.equal((await save(orders, 0, definitions)).status, 403)
    assert.equal((await save(admin, 0, [...definitions, definitions[0]])).status, 400)
    assert.equal((await save(admin, 0, [{ ...definitions[0], target: 2 }])).status, 400)
    assert.equal((await save(admin, 0, [{ ...definitions[0], points: 1001 }])).status, 400)
    const first = await save(admin, 0, definitions)
    assert.equal(first.status, 200)
    const configured = await first.json()
    assert.equal(configured.version, 1)
    assert.equal((await db.auditLog.count({ where: { actorUserId: admin, action: 'store.club_missions.update' } })), 1)
    assert.equal((await save(admin, 0, [])).status, 409)

    assert.equal(missionPeriod('weekly-visit', new Date('2026-12-11T20:29:59Z')).start, '2026-12-05')
    assert.equal(missionPeriod('weekly-visit', new Date('2026-12-11T20:30:00Z')).start, '2026-12-12')
    assert.equal(missionPeriod('daily-visit', new Date('2026-12-11T20:30:00Z')).next, '2026-12-13')

    const today = tehranDay()
    const claim = (who, id, overrides = {}) => send(POST_club, who, {
      op: 'mission', id, version: 1, periodStart: missionPeriod(id, new Date()).start, ...overrides,
    })
    assert.equal((await claim(visitor, 'daily-visit')).status, 409)
    const purchase = async (tag, productId) => {
      const order = await db.order.create({
        data: {
          userId: visitor, status: 'PAID', totalAmount: 100, totalMinor: 100n, currency: 'IRT',
          ...(productId ? { productId } : {}),
          invoice: { create: { number: stamp + tag, userId: visitor, status: 'PAID', totalMinor: 100n, currency: 'IRT', paidAt: new Date() } },
        },
      })
      ordersCreated.push(order.id)
      return order
    }
    const originalOrder = await purchase('-order')
    await db.loyaltyEntry.create({
      data: { userId: visitor, points: 15, kind: 'EARN_ORDER', orderId: originalOrder.id, idempotencyKey: stamp + ':purchase' },
    })
    const visit = await send(POST_club, visitor, { op: 'daily' })
    assert.equal(visit.status, 200)
    assert.equal((await visit.json()).points, 10)
    assert.equal((await claim(other, 'daily-visit', { userId: visitor })).status, 409, 'another account cannot claim activity')
    assert.equal((await claim(visitor, 'daily-visit', { periodStart: '2000-01-01' })).status, 409)
    const initial = await (await send(GET_club, visitor)).json()
    assert.equal(initial.daily.claimed, true)
    assert.equal(initial.missions.find(row => row.id === 'daily-visit').progress, 1)
    assert.equal(initial.missions.find(row => row.id === 'daily-visit').periodStart, today)
    const concurrent = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      claim(visitor, index % 2 ? 'weekly-visit' : 'daily-visit', { points: 1_000_000, progress: 999 })))
    assert.ok(concurrent.every(response => response.status === 200))
    const claims = await Promise.all(concurrent.map(response => response.json()))
    assert.equal(claims.filter(result => result.claimed).length, 2)
    assert.equal(claims.reduce((sum, result) => sum + result.points, 0), 30)
    assert.deepEqual(await db.loyaltyAccount.findUnique({
      where: { userId: visitor }, select: { balance: true, lifetime: true },
    }), { balance: 40, lifetime: 40 })

    const product = await db.product.create({ data: { slug: stamp, name: 'Fixture product', active: true, approval: 'APPROVED' } })
    products.push(product.id)
    const review = await db.productReview.create({ data: { userId: visitor, productId: product.id, rating: 4, body: 'Owned test review' } })
    assert.equal((await claim(visitor, 'weekly-review')).status, 409)
    await db.productReview.update({ where: { id: review.id }, data: { status: 'APPROVED' } })
    await db.product.update({ where: { id: product.id }, data: { access: 'MEMBERS' } })
    assert.equal((await claim(visitor, 'weekly-review')).status, 409)
    await db.product.update({ where: { id: product.id }, data: { access: 'PUBLIC' } })
    assert.equal((await claim(visitor, 'weekly-review')).status, 409, 'approval without a qualifying purchase of this product is insufficient')
    const reviewedOrder = await purchase('-review-product', product.id)
    await db.loyaltyEntry.create({
      data: { userId: visitor, points: -15, kind: 'REVERSE_ORDER', orderId: originalOrder.id, idempotencyKey: stamp + ':refund' },
    })
    assert.equal((await claim(visitor, 'weekly-review')).status, 409, 'fully reversed purchase points do not give eligibility')
    await db.loyaltyEntry.create({
      data: { userId: visitor, points: 1, kind: 'EARN_ORDER', orderId: reviewedOrder.id, idempotencyKey: stamp + ':next-purchase' },
    })
    await db.order.update({ where: { id: reviewedOrder.id }, data: { status: 'CANCELLED' } })
    assert.equal((await claim(visitor, 'weekly-review')).status, 409, 'cancelled orders do not qualify before reversal processing')
    await db.order.update({ where: { id: reviewedOrder.id }, data: { status: 'PAID' } })
    await loyalty(false)
    assert.equal((await claim(visitor, 'weekly-review')).status, 403)
    await loyalty(true)
    store = false
    assert.equal((await claim(visitor, 'weekly-review')).status, 404)
    store = true
    const award = await claim(visitor, 'weekly-review')
    assert.equal(award.status, 200)
    assert.equal((await award.json()).points, 30)

    const article = async (suffix, overrides = {}) => {
      const { id } = await db.post.create({ data: { slug: stamp + suffix, title: 'Journal fixture', content: 'Published article', ...overrides } })
      posts.push(id)
      return id
    }
    const approvedComment = (postId, overrides = {}) => db.postComment.create({ data: {
      userId: visitor, postId, status: 'APPROVED', body: 'Owned fixture comment', ...overrides,
    } })
    const publicPost = await article('-open')
    const secondPost = await article('-second')
    const hiddenPost = await article('-limited', { access: 'MEMBERS' })
    const selfPost = await article('-self', { authorId: visitor })
    const paidPost = await article('-paid')
    const tierPost = await article('-member-rule')
    const oldPost = await article('-old')
    await db.paidItem.create({ data: { ownerType: 'post', ownerId: paidPost, priceMinor: 250n } })
    await db.membershipRule.create({ data: { ownerType: 'post', ownerId: tierPost, minRank: 1 } })
    for (const ignored of [hiddenPost, selfPost, paidPost, tierPost]) await approvedComment(ignored)
    await approvedComment(oldPost, { createdAt: new Date(Date.parse(configured.rules[3].enabledSince) - 1) })
    await approvedComment(publicPost, { status: 'PENDING' })
    await approvedComment(secondPost, { userId: other })
    async function journalProgress() {
      return (await (await send(GET_club, visitor)).json()).missions.find(row => row.id === 'weekly-journal-comment').progress
    }
    assert.equal(await journalProgress(), 0)
    const comment = await approvedComment(publicPost)
    await approvedComment(publicPost)
    assert.equal(await journalProgress(), 1, 'two comments on an article count once')
    assert.equal((await claim(visitor, 'weekly-journal-comment')).status, 409)
    assert.equal((await claim(other, 'daily-journal-comment', { userId: visitor })).status, 409)
    journal = false
    assert.equal((await claim(visitor, 'daily-journal-comment')).status, 409)
    journal = true
    const set = (key, value) => db.setting.upsert({ where: { key }, create: { key, value: JSON.stringify(value) }, update: { value: JSON.stringify(value) } })
    await set(maintenanceKey, { magazine: { enabled: true } })
    assert.equal((await claim(visitor, 'daily-journal-comment')).status, 409)
    await set(maintenanceKey, { site: { enabled: true } })
    assert.equal((await claim(visitor, 'daily-journal-comment')).status, 409)
    await set(maintenanceKey, {})
    await set(sectionKey, { magazine: ['vip'] })
    assert.equal((await claim(visitor, 'daily-journal-comment')).status, 409)
    await set(sectionKey, {})
    const secondComment = await approvedComment(secondPost)
    assert.equal(await journalProgress(), 2)
    await db.postComment.update({ where: { id: secondComment.id }, data: { status: 'REJECTED' } })
    assert.equal((await claim(visitor, 'weekly-journal-comment')).status, 409, 'moderation is rechecked at claim')
    await db.postComment.update({ where: { id: secondComment.id }, data: { status: 'APPROVED' } })
    const journalClaims = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      claim(visitor, index % 2 ? 'weekly-journal-comment' : 'daily-journal-comment', { points: 100_000 })))
    assert.ok(journalClaims.every(response => response.status === 200))
    const journalAwards = await Promise.all(journalClaims.map(response => response.json()))
    assert.equal(journalAwards.filter(result => result.claimed).length, 2)
    assert.equal(journalAwards.reduce((sum, result) => sum + result.points, 0), 75)
    await db.postComment.update({ where: { id: comment.id }, data: { status: 'REJECTED' } })

    failAudit = true
    assert.equal((await save(admin, 1, [])).status, 500)
    assert.deepEqual(await (await send(GET_adminMarketing, admin)).json(), configured)
    failAudit = false
    const editedRules = definitions.map(rule => rule.id === 'daily-visit' ? { ...rule, points: 60 } : rule)
    const edited = await save(admin, 1, editedRules)
    assert.equal(edited.status, 200)
    assert.ok((await edited.json()).rules[0].enabledSince > configured.rules[0].enabledSince)
    const claimedAfterEdit = (await (await send(GET_club, visitor)).json()).missions.find(row => row.id === 'daily-visit')
    assert.deepEqual([claimedAfterEdit.claimed, claimedAfterEdit.points], [true, 10])
    assert.equal((await save(admin, 2, [])).status, 200)
    const recreated = await save(admin, 3, definitions)
    assert.equal(recreated.status, 200)
    assert.equal((await claim(visitor, 'daily-visit')).status, 409)
    assert.equal((await (await claim(visitor, 'daily-visit', { version: 4 })).json()).claimed, false)
    assert.equal(await db.loyaltyEntry.count({ where: { userId: visitor, idempotencyKey: { startsWith: 'mission:' } } }), 5)
    assert.equal((await db.loyaltyAccount.findUniqueOrThrow({ where: { userId: visitor } })).balance, 145)
    console.log('Club missions: authenticated configuration, Tehran boundaries, canonical activity, serialized awards, history and audit rollback passed.')
  } finally {
    await db.invoice.deleteMany({ where: { orderId: { in: ordersCreated } } })
    await db.order.deleteMany({ where: { id: { in: ordersCreated } } })
    await db.product.deleteMany({ where: { id: { in: products } } })
    await db.paidItem.deleteMany({ where: { ownerType: 'post', ownerId: { in: posts } } })
    await db.membershipRule.deleteMany({ where: { ownerType: 'post', ownerId: { in: posts } } })
    await db.post.deleteMany({ where: { id: { in: posts } } })
    await db.loyaltyEntry.deleteMany({ where: { userId: { in: users } } })
    await db.loyaltyAccount.deleteMany({ where: { userId: { in: users } } })
    await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.role.deleteMany({ where: { id: { in: roles } } })
    for (const key of settingKeys) {
      const before = originals.find(row => row.key === key)
      if (before) await db.setting.upsert({ where: { key }, create: before, update: { value: before.value } })
      else await db.setting.deleteMany({ where: { key } })
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
