const assert = require('node:assert/strict'), crypto = require('node:crypto')
const { PrismaClient } = require('@prisma/client'), { NextRequest } = require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
if (process.getuid) assert.notEqual(process.getuid(), 0)
const db = new PrismaClient(), stamp = `expert-sms-${crypto.randomUUID()}`, ids = { users: [], roles: [] }, calls = []
const phone = () => `+989${String(crypto.randomInt(0, 1000000000)).padStart(9, '0')}`
const provider = async (...args) => { calls.push(args); return { ok: true, id: 'synthetic-only', error: '' } }
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/modules/sms/server/ippanel': { sendText: provider, sendPattern: provider, credit: async () => ({ ok: true, credit: 0 }) },
})
const sms = load('src/modules/sms/server/sms.ts'), inbox = load('src/modules/notifications/server/inbox.ts')
const staffRoute = load('src/app/api/admin/store/orders/[id]/expert-ticket/route.ts')
const buyerRoute = load('src/app/api/store/orders/[id]/conversation/route.ts')
let before, last, orderId, productId
async function post(route, actor, body) {
  const res = await route.POST(new NextRequest(`http://localhost/api/store/orders/${orderId}/conversation`, { method: 'POST', headers: { origin: 'http://localhost', 'x-fixture-user': String(actor.id), 'content-type': 'application/json' }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: String(orderId) }) })
  assert.equal(res.status, 200, await res.clone().text())
  return res.json()
}
async function user(name, permissions) {
  const role = permissions ? await db.role.create({ data: { name: `${stamp}-${name}`, permissions } }) : null
  if (role) ids.roles.push(role.id)
  const row = await db.user.create({ data: { name, email: `${stamp}-${name}@example.invalid`, role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id, passwordHash: 'fixture-only', status: 'ACTIVE', phone: phone(), phoneVerifiedAt: new Date(), smsAlerts: true, totpEnabledAt: role ? new Date() : null } })
  ids.users.push(row.id); return row
}
async function main() {
  before = await db.setting.findUnique({ where: { key: 'sms.config.v1' } })
  try {
    const config = await sms.getSmsConfig(), visible = sms.publicSmsConfig(config)
    await sms.saveSmsConfig({ ...visible, revision: visible.revision, enabled: true, apiKey: stamp, fromNumber: '3000505' })
    last = (await db.setting.findUniqueOrThrow({ where: { key: 'sms.config.v1' } })).value
    const buyer = await user('buyer'), expert = await user('expert', 'store.orders.handle')
    const product = await db.product.create({ data: { name: 'خدمت آزمایشی پیامک', slug: stamp, kind: 'VIRTUAL', price: 3000, priceMinor: 3000n } }); productId = product.id
    const order = await db.order.create({ data: { productId, userId: buyer.id, assigneeId: expert.id, status: 'PAID', totalMinor: 3000n, totalAmount: 3000, currency: 'IRT', invoice: { create: { userId: buyer.id, number: stamp, status: 'PAID', total: 3000, totalMinor: 3000n, currency: 'IRT', paidAt: new Date() } }, productDelivery: { create: {} } } }); orderId = order.id
    const first = await post(staffRoute, expert, { purpose: 'detail', message: 'کشور حساب را اعلام کنید', version: null })
    const event = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-order:${orderId}:action:${first.ticket.version}` } })
    assert.equal(calls.length, 0, 'request only queues; no provider call inside its transaction')
    assert.equal((await inbox.deliverInboxCopy(event.id, 'sms')).sent, true)
    assert.equal(calls.length, 1)
    assert.match(calls[0][3], /منتظر پاسخ/)
    assert.equal(calls[0][3].includes('کشور حساب'), false, 'SMS never copies conversation content')
    await inbox.deliverInboxCopy(event.id, 'sms'); assert.equal(calls.length, 1, 'same intent never sends twice')
    const reply = await post(buyerRoute, buyer, { message: 'کشور حساب ترکیه است', version: first.ticket.version })
    const staffEvent = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-order:${orderId}:customer:${reply.ticket.version}` } })
    assert.equal((await inbox.deliverInboxCopy(staffEvent.id, 'sms')).sent, true)
    assert.equal(calls.length, 2)
    const next = await post(staffRoute, expert, { purpose: 'detail', message: 'نام پلن را اعلام کنید', version: reply.ticket.version })
    const stale = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-order:${orderId}:action:${next.ticket.version}` } })
    const nextReply = await post(buyerRoute, buyer, { message: 'پلن ماهانه انتخاب شود', version: next.ticket.version })
    assert.equal((await inbox.deliverInboxCopy(stale.id, 'sms')).skipped, 'order-conversation-changed')
    assert.equal(calls.length, 2, 'customer reply cancels an unsent action SMS')
    await db.user.update({ where: { id: buyer.id }, data: { smsAlerts: false } })
    const muted = await post(staffRoute, expert, { purpose: 'detail', message: 'زمان مناسب برای انجام کار را اعلام کنید', version: nextReply.ticket.version })
    const mutedEvent = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-order:${orderId}:action:${muted.ticket.version}` } })
    assert.equal((await inbox.deliverInboxCopy(mutedEvent.id, 'sms')).sent, false)
    assert.equal(calls.length, 2, 'SMS preferences are respected')
    console.log('store-expert-sms: real queued owners + synthetic IPPanel passed action/reply sends, replay dedupe, stale suppression, preferences and no message-content leakage')
  } finally {
    const notes = await db.userNotification.findMany({ where: { userId: { in: ids.users } }, select: { id: true } })
    await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notes.flatMap(row => ['sms','email','push'].map(channel => `notification:${row.id}:${channel}`)) } } })
    await db.userNotification.deleteMany({ where: { userId: { in: ids.users } } })
    await db.smsLog.deleteMany({ where: { userId: { in: ids.users } } })
    if (orderId) {
      const tickets = await db.ticket.findMany({ where: { orderId }, select: { id: true } })
      await db.ticketMessage.deleteMany({ where: { ticketId: { in: tickets.map(row => row.id) } } })
      await db.ticket.deleteMany({ where: { orderId } }); await db.orderEvent.deleteMany({ where: { orderId } }); await db.invoice.deleteMany({ where: { orderId } }); await db.order.delete({ where: { id: orderId } })
    }
    if (productId) await db.product.delete({ where: { id: productId } })
    await db.auditLog.deleteMany({ where: { actorUserId: { in: ids.users } } }); await db.user.deleteMany({ where: { id: { in: ids.users } } }); await db.role.deleteMany({ where: { id: { in: ids.roles } } })
    if (last !== undefined) assert.equal((before ? await db.setting.updateMany({ where: { key: 'sms.config.v1', value: last }, data: { value: before.value } }) : await db.setting.deleteMany({ where: { key: 'sms.config.v1', value: last } })).count, 1)
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
