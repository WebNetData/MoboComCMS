const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'customer-ops-' + randomUUID().slice(0, 8)
const staff = { id: -1, role: 'ADMIN', roleId: null }
const specialist = { id: -2, role: 'ADMIN', roleId: 7, permissions: ['store.orders.handle'] }
let disabled = ''
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work() },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => id !== disabled,
    moduleGuard: async id => id === disabled ? new Response(null, { status: 404 }) : null,
  },
  '@/modules/identity/server/access': {
    requirePerm: async (req, permission) => {
      const role = req.headers.get('x-fixture-staff')
      if (role === 'full') return staff
      return role === 'specialist' && specialist.permissions.includes(permission) ? specialist : null
    },
  },
})
const { adminShipments } = load('src/modules/shipping/server/carriers/read.ts')
const { GET_shipments } = load('src/modules/shipping/server/http/carriers.ts')
const { GET: getPickup } = load('src/modules/store/server/http/pickup.ts')
const { GET_admin } = load('src/modules/community/server/http/routes.ts')
const { filterConsultationInbox } = load('src/modules/store/domain/consultations.ts')
const request = (params, role = 'full') => new NextRequest('http://localhost/?' + new URLSearchParams(params), {
  headers: role ? { 'x-fixture-staff': role } : {},
})
const persian = id => '#' + String(id).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
async function get(route, params, role) {
  const res = await route(request(params, role))
  assert.equal(res.status, 200, await res.clone().text())
  return res.json()
}

async function main() {
  const userIds = []
  const orderIds = []
  const now = new Date()
  const boundary = new Date(+now - 86_400_000)
  async function createOrder(suffix, { paid = true, invoicePaid = true, assigneeId = null } = {}) {
    const row = await db.order.create({ data: {
      userId: staff.id, assigneeId, customerName: stamp + ' ' + suffix, status: paid ? 'PAID' : 'PENDING',
      totalAmount: 100, totalMinor: 100n, currency: 'IRT', invoice: { create: {
        number: stamp + '-' + suffix, userId: staff.id, status: invoicePaid ? 'PAID' : 'UNPAID', total: 100,
        totalMinor: 100n, currency: 'IRT', paidAt: invoicePaid ? now : null,
      } },
    } })
    orderIds.push(row.id)
    return row.id
  }
  try {
    for (const actor of [staff, specialist]) {
      const row = await db.user.create({ data: { email: randomUUID() + '@example.invalid', role: 'ADMIN', passwordHash: 'synthetic' } })
      actor.id = row.id
      userIds.push(row.id)
    }

    async function shipment(suffix, status, createdAt, trackingCode, otherParcel) {
      return db.shipment.create({ data: {
        orderId: await createOrder(suffix), waybill: stamp + '-' + suffix, carrier: 'post', status, createdAt, trackingCode,
        ...(otherParcel !== undefined && { parcels: 2, packages: { create: [
          { position: 1, carrier: 'post', carrierName: 'Fixture post', trackingCode },
          { position: 2, carrier: 'post', carrierName: 'Fixture post', trackingCode: otherParcel },
        ] } }),
      } })
    }
    const first = await shipment('%_', 'PICKED_UP', boundary, 'FIRST', '')
    const second = await shipment('AB', 'OUT_FOR_DELIVERY', boundary, 'SECOND', 'PARCEL-TWO')
    const transit = await shipment('transit', 'IN_TRANSIT', now, '')
    await shipment('yesterday', 'DELIVERED', new Date(+boundary - 1), '')
    await shipment('future', 'READY', new Date(+now + 1), '')
    const desk = await adminShipments({ q: stamp, carrier: 'post', days: 1, sort: 'oldest', status: 'IN_TRANSIT', desk: true, page: 500 }, now)
    assert.deepEqual(desk.rows.map(row => row.id), [first.id, second.id, transit.id])
    assert.deepEqual([desk.total, desk.page, desk.counts], [3, 1, { PICKED_UP: 1, OUT_FOR_DELIVERY: 1, IN_TRANSIT: 1 }])
    assert.deepEqual((await adminShipments({ q: stamp, desk: true, days: 1, tracking: 'missing', sort: 'oldest' }, now)).rows.map(row => row.id), [first.id, transit.id])
    assert.deepEqual((await adminShipments({ q: stamp, desk: true, days: 1, tracking: 'recorded' }, now)).rows.map(row => row.id), [second.id])
    assert.deepEqual((await get(GET_shipments, { q: 'PARCEL-TWO', desk: 1 })).rows.map(row => row.id), [second.id])
    assert.deepEqual((await get(GET_shipments, { q: '%_', desk: 1 })).rows.map(row => row.id), [first.id])
    assert.deepEqual((await get(GET_shipments, { q: persian(second.orderId), desk: 1 })).rows.map(row => row.id), [second.id])
    assert.deepEqual((await get(GET_shipments, { q: stamp, status: 'IN_TRANSIT' })).rows.map(row => row.id), [transit.id])
    console.log('Shipments: date boundaries, group scope, all parcel codes, literal search, exact order, stable sorting and legacy status passed')

    async function pickup(suffix, options, status = 'WAITING', attempts = 0) {
      const orderId = await createOrder(suffix, options)
      await db.storePickup.create({ data: {
        orderId, status, attempts, codeHash: 'synthetic-not-for-response', codeSecret: 'synthetic-not-for-response',
        createdAt: now, ...(status === 'READY' && { readyAt: now }),
        ...(status === 'COLLECTED' && { readyAt: now, collectedAt: now, collectedById: staff.id }),
      } })
      return orderId
    }
    const waiting = await pickup('waiting', { assigneeId: specialist.id })
    const ready = await pickup('ready', {}, 'READY', 10)
    const foreign = await pickup('foreign', { assigneeId: staff.id }, 'READY', 10)
    await pickup('unpaid-invoice', { invoicePaid: false }, 'READY', 10)
    await pickup('unpaid-order', { paid: false, invoicePaid: false })
    await pickup('collected', {}, 'COLLECTED')
    const scoped = await get(getPickup, { q: stamp, page: 999 }, 'specialist')
    assert.deepEqual([scoped.orders.map(row => row.orderId), scoped.counts, scoped.total, scoped.page, scoped.manager], [[waiting, ready], { READY: 1, WAITING: 1 }, 2, 1, false])
    assert.equal(JSON.stringify(scoped).includes('synthetic-not-for-response'), false)
    assert.deepEqual((await get(getPickup, { q: stamp, locked: 1, status: 'READY' }, 'specialist')).orders.map(row => row.orderId), [ready])
    assert.deepEqual((await get(getPickup, { q: persian(foreign) }, 'specialist')).counts, {})
    assert.equal((await get(getPickup, { q: stamp })).total, 3)
    assert.deepEqual((await get(getPickup, { q: (stamp + '-waiting').toUpperCase() }, 'specialist')).orders.map(row => row.orderId), [waiting])
    assert.equal((await get(getPickup, { q: stamp + '-waitin' }, 'specialist')).total, 0)
    assert.deepEqual(Object.keys(await get(getPickup, {})).sort(), ['manager', 'orders'])
    console.log('Pickup: exact invoice/order, literal customer, locked threshold, counts, paid invoice and assignee scope passed')

    const post = await db.communityPost.create({ data: { authorId: staff.id, content: stamp + ' Post %_' } })
    const comment = await db.communityComment.create({ data: { authorId: staff.id, postId: post.id, content: stamp + ' Comment' } })
    const report = data => db.communityReport.create({ data: { reporterId: specialist.id, createdAt: now, reason: 'SPAM', ...data } })
    const postReport = await report({ postId: post.id })
    const commentReport = await report({ commentId: comment.id })
    await report({ postId: post.id, status: 'RESOLVED' })
    await report({ postId: post.id, reason: 'ABUSE', status: 'DISMISSED' })
    const business = await db.businessProfile.create({ data: {
      name: stamp, slug: stamp, kind: 'EXTERNAL', domain: stamp + '.example', website: 'https://' + stamp + '.example', status: 'PUBLISHED', representativeId: staff.id,
    } })
    const review = await db.itemReview.create({ data: { userId: staff.id, itemType: 'business', itemId: business.id, rating: 5 } })
    await report({ businessId: business.id, itemReviewId: review.id, businessReviewDigest: 'a'.repeat(64), note: stamp })
    const query = { section: 'reports', q: stamp, reason: 'SPAM', sort: 'oldest', page: 999 }
    const reports = await get(GET_admin, query)
    assert.deepEqual([reports.reports.map(row => row.id), reports.total, reports.page, reports.counts],
      [[postReport.id, commentReport.id], 2, 1, { OPEN: 2, RESOLVED: 1 }])
    assert.deepEqual((await get(GET_admin, { ...query, target: 'comment' })).counts, { OPEN: 1 })
    assert.equal((await get(GET_admin, { ...query, q: '%_' })).reports[0].id, postReport.id)
    assert.equal((await get(GET_admin, { ...query, q: persian(commentReport.id) })).reports[0].id, commentReport.id)
    assert.equal(Object.hasOwn(await get(GET_admin, { section: 'reports' }), 'pages'), false)
    console.log('Community: exact ID, literal note/target text, reason, target counts, ordering and business separation passed')

    const rows = [
      { id: 2, topic: 'PROCEDURE', status: 'REQUESTED', question: 'نرم‌افزار نسخهٔ ۲', answer: null, expiresAt: now.toISOString() },
      { id: 1, topic: 'PROCEDURE', status: 'REQUESTED', question: 'نرم افزار نسخه 2', answer: null, expiresAt: now.toISOString() },
      { id: 3, topic: 'COMPATIBILITY', status: 'ANSWERED', question: 'پرسش', answer: 'نرم افزار نسخه 2', expiresAt: boundary.toISOString() },
    ]
    assert.deepEqual(filterConsultationInbox(rows, { q: 'نرم افزار نسخه 2', topic: 'PROCEDURE', state: 'REQUESTED', sort: 'due' }).map(row => row.id), [1, 2])
    assert.deepEqual(filterConsultationInbox(rows, { q: 'نسخهٔ ۲', topic: '', state: 'ANSWERED', sort: 'due' }).map(row => row.id), [3])
    assert.deepEqual(rows.map(row => row.id), [2, 1, 3])
    console.log('Consultations: normalized question/answer, topic, state, nonmutating due priority and tie ordering passed')

    for (const [route, params, module] of [[GET_shipments, { desk: 1 }, 'store'], [getPickup, { q: stamp }, 'store'], [GET_admin, query, 'community']]) {
      assert.equal((await route(request(params, ''))).status, 403)
      if (route !== getPickup) assert.equal((await route(request(params, 'specialist'))).status, 403)
      disabled = module
      assert.equal((await route(request(params))).status, 404)
      disabled = ''
    }
  } finally {
    await db.communityReport.deleteMany({ where: { reporterId: { in: userIds } } })
    await db.businessProfile.deleteMany({ where: { slug: stamp } })
    await db.storePickup.deleteMany({ where: { orderId: { in: orderIds } } })
    await db.shipment.deleteMany({ where: { orderId: { in: orderIds } } })
    await db.invoice.deleteMany({ where: { orderId: { in: orderIds } } })
    await db.order.deleteMany({ where: { id: { in: orderIds } } })
    await db.user.deleteMany({ where: { id: { in: userIds } } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
