const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const sourceLoader = require('./connected-source-loader.cjs')

assert.ok(process.env.DATABASE_URL, 'explicit disposable DATABASE_URL required; this check does not load .env')
const database = new URL(process.env.DATABASE_URL)
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /test|check/i, 'disposable PostgreSQL database required')
if (process.getuid) assert.notEqual(process.getuid(), 0, 'run connected checks as a non-root user')

const db = new PrismaClient()
const stamp = `secure-${randomUUID()}`
const ids = { users: [], roles: [], orders: [] }
const inbox = [], audits = []
let moduleOn = true
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/extensions/server/modules': { isModuleEnabled: async () => moduleOn, moduleGuard: async id => id === 'store' && !moduleOn ? Response.json({ error: 'off' }, { status: 404 }) : null },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  '@/modules/notifications/server/inbox': { createInboxEvent: async event => { inbox.push(event) } },
  '@/platform/audit/server': { auditAdminStrict: async event => { audits.push(event) } },
})
const route = load('src/modules/store/server/http/secure-requests.ts')
const svc = load('src/modules/store/server/secure-requests.ts')
const { orderConversationNoticeCurrent } = load('src/modules/store/server/order-conversation/notifications.ts')
const url = (id, admin) => `${admin ? '/api/admin' : '/api'}/store/orders/${id}/secure-requests`
const base = 'http://localhost'

async function call(method, orderId, actor, body, { admin = false, origin = base } = {}) {
  const headers = { 'x-fixture-user': String(actor.id), 'content-type': 'application/json', ...(origin ? { origin } : {}) }
  const req = new NextRequest(base + url(orderId, admin), { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const res = await route[`${method}_${admin ? 'admin' : 'customer'}`](req, { params: Promise.resolve({ id: String(orderId) }) })
  return { status: res.status, data: await res.json() }
}

async function user(name, permissions) {
  const role = permissions ? await db.role.create({ data: { name: `${stamp}-${name}`, permissions } }) : null
  if (role) ids.roles.push(role.id)
  const row = await db.user.create({ data: { email: `${stamp}-${name}@example.invalid`, name, role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id, passwordHash: 'fixture-only', status: 'ACTIVE', totpEnabledAt: role ? new Date() : null } })
  ids.users.push(row.id)
  return row
}

async function order(buyer, product) {
  const row = await db.order.create({ data: { userId: buyer.id, productId: product.id, status: 'PAID', currency: 'IRT', totalAmount: 3000, totalMinor: 3000n } })
  ids.orders.push(row.id)
  await db.invoice.create({ data: { number: `${stamp}-${row.id}`, orderId: row.id, userId: buyer.id, status: 'PAID', paidAt: new Date(), total: 3000, totalMinor: 3000n, currency: 'IRT' } })
  await db.productDelivery.create({ data: { orderId: row.id, status: 'PROCESSING' } })
  return row
}

async function mustOne(rows, message) {
  const result = rows.find(row => row.status === 200)
  assert.ok(result, message || JSON.stringify(rows))
  assert.equal(rows.filter(row => row.status === 200).length, 1, JSON.stringify(rows))
  return result
}

async function checkDocuments(first, second, buyer, stranger, specialist, colleague) {
  const bytes = Buffer.from('%PDF-1.4\nSynthetic document content\n%%EOF')
  const revised = Buffer.from('%PDF-1.4\nSynthetic revised document\n%%EOF')
  const request = async orderId => {
    const result = await call('POST', orderId, specialist, { action: 'request', requestKey: randomUUID(), label: 'مدرک آزمایشی', kind: 'DOCUMENT' }, { admin: true })
    assert.equal(result.status, 201, JSON.stringify(result.data))
    return result.data.request.id
  }
  const id = await request(first.id)
  const initialNotice = inbox.at(-1)
  assert.equal(await orderConversationNoticeCurrent(initialNotice), true)
  async function upload(orderId, actor, docRequest, { content = bytes, key = randomUUID(), expected = 0, origin = base } = {}) {
    const req = new NextRequest(base + url(orderId, false) + `?document=${docRequest}&expected=${expected}`, {
      method: 'POST', headers: { 'x-fixture-user': String(actor.id), 'content-type': 'application/octet-stream', 'x-upload-key': key, ...(origin ? { origin } : {}) },
      body: content, ...(content instanceof ReadableStream ? { duplex: 'half' } : {}),
    })
    return (await route.POST_customer(req, { params: Promise.resolve({ id: String(orderId) }) })).status
  }
  async function download(actor, docId) {
    const req = new NextRequest(base + url(first.id, true) + `?request=${id}&document=${docId}`, {
      headers: { 'x-fixture-user': String(actor.id) },
    })
    return route.GET_admin(req, { params: Promise.resolve({ id: String(first.id) }) })
  }
  assert.equal((await call('POST', first.id, buyer, { id, value: 'use document upload' })).status, 404)
  assert.equal(await upload(first.id, stranger, id), 404)
  assert.equal(await upload(second.id, buyer, id), 409)
  assert.equal(await upload(first.id, buyer, id, { origin: '' }), 403)
  assert.equal(await upload(first.id, buyer, id, { content: Buffer.from('<html>synthetic</html>') }), 415)
  assert.equal(await upload(first.id, buyer, id, {
    content: new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); controller.close() } }),
  }), 413)

  const key = randomUUID()
  const responses = await Promise.all([upload(first.id, buyer, id, { key }), upload(first.id, buyer, id, { key })])
  assert.deepEqual(responses.sort(), [200, 201])
  assert.equal(await upload(first.id, buyer, id, { key, content: revised }), 409)
  const original = await db.orderSecureDocument.findFirstOrThrow({ where: { requestId: id } })
  const submissionNotice = inbox.at(-1)
  assert.equal(await orderConversationNoticeCurrent(initialNotice), false)
  assert.equal(await orderConversationNoticeCurrent(submissionNotice), true)
  assert.equal(await upload(first.id, buyer, id, { key, expected: original.id }), 409)
  assert.equal(original.version, 1)
  assert(original.encryptedBytes.startsWith('store:v1:'))
  assert(!original.encryptedBytes.includes(bytes.toString('base64')))
  const view = (await call('GET', first.id, buyer)).data.requests.find(row => row.id === id)
  assert.deepEqual(view.documents, [{ id: original.id, version: 1, status: 'SUBMITTED', correction: null, format: 'pdf' }])
  assert.equal((await download(colleague, original.id)).status, 403, 'unassigned specialist cannot retrieve document')
  assert.equal((await download(buyer, original.id)).status, 403)
  const read = await download(specialist, original.id)
  assert.equal(read.status, 200)
  assert.match(read.headers.get('Content-Disposition'), /^attachment/)
  assert.equal(read.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(Buffer.from(await read.arrayBuffer()), bytes)

  const review = (documentId, action, reason) => call('POST', first.id, specialist, { id, action, documentId, reason }, { admin: true })
  assert.equal((await review(original.id, 'document-correct', 'free text')).status, 400)
  assert.equal((await review(original.id, 'document-correct', 'ILLEGIBLE')).status, 200)
  const correctionNotice = inbox.at(-1)
  assert.equal(await orderConversationNoticeCurrent(initialNotice), false, 'initial reminder stays obsolete after reopening')
  assert.equal(await orderConversationNoticeCurrent(submissionNotice), false)
  assert.equal(await orderConversationNoticeCurrent(correctionNotice), true)
  assert.equal(await orderConversationNoticeCurrent({ ...correctionNotice, userId: stranger.id }), false)
  assert.equal((await download(specialist, original.id)).status, 409)
  assert.equal(await upload(first.id, buyer, id, { content: revised }), 409, 'an earlier upload form cannot replace a returned revision')
  assert.equal(await upload(first.id, buyer, id, { key, expected: original.id }), 409, 'consumed key cannot create a later revision')
  assert.equal(await upload(first.id, buyer, id, { content: revised, expected: original.id }), 201)
  assert.equal(await orderConversationNoticeCurrent(correctionNotice), false)
  const versions = await db.orderSecureDocument.findMany({ where: { requestId: id }, orderBy: { version: 'asc' } })
  assert.equal(versions[0].status, 'RETURNED')
  assert.equal(versions[0].encryptedBytes, '')
  assert.equal(versions[0].correction, 'ILLEGIBLE')
  assert.equal((await review(original.id, 'document-accept')).status, 409, 'review compares the exact revision')
  assert.equal((await review(versions[1].id, 'document-accept')).status, 200)
  assert.equal((await download(specialist, versions[1].id)).status, 409)
  assert.equal((await db.orderSecureDocument.findUniqueOrThrow({ where: { id: versions[1].id } })).encryptedBytes, '')

  const expiring = await request(first.id)
  const retained = await request(second.id)
  assert.equal(await upload(first.id, buyer, expiring), 201)
  assert.equal(await upload(second.id, buyer, retained), 201)
  await db.orderSecureRequest.update({ where: { id: expiring }, data: { expiresAt: new Date(Date.now() - 10_000) } })
  await svc.cleanupExpiredOrderSecureRequests()
  const expiredDocument = await db.orderSecureDocument.findFirstOrThrow({ where: { requestId: expiring } })
  assert.equal(expiredDocument.status, 'CLOSED')
  assert.equal(expiredDocument.encryptedBytes, '')
  const active = await db.orderSecureDocument.findFirstOrThrow({ where: { requestId: retained } })
  assert(active.encryptedBytes, 'expiry cleanup preserves another active document')
  assert.equal((await call('POST', second.id, specialist, { action: 'cancel', id: retained }, { admin: true })).status, 200)
  assert.equal((await db.orderSecureDocument.findUniqueOrThrow({ where: { id: active.id } })).encryptedBytes, '')
  assert(inbox.some(event => event.dedupeKey === `store-secure-document:${original.id}:correction` && event.userId === buyer.id))
  assert(!JSON.stringify({ inbox, audits }).includes('Synthetic document content'))
  console.log('Protected documents: bounded upload, ownership, replay, download, correction, erasure and exact review passed')
}

async function main() {
  process.env.STORE_DELIVERY_KEY = process.env.STORE_DELIVERY_KEY || 'cd'.repeat(32)
  const [buyer, stranger, specialist, colleague] = await Promise.all([
    user('buyer'), user('stranger'), user('specialist', 'store.orders.handle'), user('colleague', 'store.orders.handle'),
  ])
  const product = await db.product.create({ data: { slug: stamp, name: 'Virtual secure service', kind: 'VIRTUAL', price: 3000, priceMinor: 3000n } })
  ids.product = product.id
  const first = await order(buyer, product), second = await order(buyer, product), third = await order(buyer, product)
  await db.order.updateMany({ where: { id: { in: ids.orders } }, data: { assigneeId: specialist.id } })

  const off = await call('GET', first.id, buyer, undefined)
  assert.equal(off.status, 200)
  moduleOn = false
  assert.equal((await call('GET', first.id, buyer)).status, 404, 'disabled Store blocks secure input')
  moduleOn = true
  assert.equal((await call('POST', first.id, buyer, { id: 1, value: 'x' }, { origin: '' })).status, 403, 'buyer write requires same-site Origin')
  assert.equal((await call('POST', first.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'کد ورود', kind: 'CODE' }, { admin: true, origin: '' })).status, 403, 'staff write requires same-site Origin')

  const key = randomUUID()
  const unassigned = await order(buyer, product)
  assert.equal((await call('POST', unassigned.id, colleague, { action: 'request', requestKey: randomUUID(), label: 'کد', kind: 'CODE' }, { admin: true })).status, 403)
  assert.equal((await call('GET', first.id, stranger)).status, 404, 'another customer cannot read this order')
  assert.equal((await call('POST', first.id, stranger, { id: 1, value: 'x' })).status, 404)
  assert.equal((await call('GET', first.id, colleague, undefined, { admin: true })).status, 403, 'colleague cannot read the holder queue')

  const requested = await call('POST', first.id, specialist, { action: 'request', requestKey: key, label: 'کد ورود دو مرحله‌ای', kind: 'CODE' }, { admin: true })
  assert.equal(requested.status, 201)
  assert.equal(requested.data.request.status, 'OPEN')
  assert.ok(Date.parse(requested.data.request.expiresAt) > Date.now())
  assert.ok(Date.parse(requested.data.request.expiresAt) <= Date.now() + 5 * 60_000)
  assert.equal(Object.hasOwn(requested.data.request, 'encryptedValue'), false)
  assert.equal(inbox.at(-1).kind, 'STORE_ACTION_REQUIRED')
  assert.equal(inbox.at(-1).dedupeKey, `store-secure:${requested.data.request.id}:request`)
  assert.equal(inbox.at(-1).expiresAt.toISOString(), requested.data.request.expiresAt)
  assert.equal(JSON.stringify(inbox.at(-1)).includes('کد ورود دو مرحله‌ای'), false)
  const saved = await db.orderSecureRequest.findUniqueOrThrow({ where: { id: requested.data.request.id } })
  assert.equal(saved.encryptedValue, '')
  assert.equal(JSON.stringify(requested.data).includes('encryptedValue'), false, 'view must never expose ciphertext')
  const repeated = await call('POST', first.id, specialist, { action: 'request', requestKey: key, label: 'کد ورود دو مرحله‌ای', kind: 'CODE' }, { admin: true })
  assert.equal(repeated.status, 200)
  assert.equal(repeated.data.replayed, true, 'same requestKey is idempotent')
  assert.equal((await call('POST', first.id, specialist, { action: 'request', requestKey: key, label: 'کد دیگر', kind: 'CODE' }, { admin: true })).data.code, 'REQUEST_KEY_CONFLICT')
  assert.equal((await call('POST', first.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'کد ورود', kind: 'CODE', minutes: 6 }, { admin: true })).status, 400)
  assert.equal((await call('GET', first.id, buyer)).data.requests.some(row => row.id === saved.id), true)
  assert.equal((await call('GET', first.id, stranger)).data.requests, undefined)

  const limitedOrder = await order(buyer, product)
  await db.order.update({ where: { id: limitedOrder.id }, data: { assigneeId: specialist.id } })
  for (let index = 0; index < 3; index++) {
    assert.equal((await call('POST', limitedOrder.id, specialist, { action: 'request', requestKey: randomUUID(), label: `مقدار ${index + 1}`, kind: 'TEXT' }, { admin: true })).status, 201)
  }
  assert.equal((await call('POST', limitedOrder.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'مقدار چهارم', kind: 'TEXT' }, { admin: true })).data.code, 'REQUEST_LIMIT')

  const answerValue = 'TWO-FA-918273'
  const answerResults = await Promise.all([
    call('POST', first.id, buyer, { id: saved.id, value: answerValue }),
    call('POST', first.id, buyer, { id: saved.id, value: answerValue }),
  ])
  const answer = await mustOne(answerResults, 'one concurrent secure answer wins')
  assert.ok(answerResults.find(row => row.status !== 200).status >= 400)
  assert.equal(JSON.stringify(answer.data).includes(answerValue), false, 'customer receives only request state')
  const encrypted = await db.orderSecureRequest.findUniqueOrThrow({ where: { id: saved.id } })
  assert.equal(encrypted.status, 'ANSWERED')
  assert.notEqual(encrypted.encryptedValue, answerValue)
  assert.equal(encrypted.encryptedValue.startsWith('store:v1:'), true)
  assert.equal(JSON.stringify(await call('GET', first.id, buyer)).includes(answerValue), false, 'customer read stays metadata-only')
  assert.equal(inbox.at(-1).kind, 'STORE_CUSTOMER_REPLY')
  assert.equal(inbox.at(-1).userId, specialist.id)
  assert.equal(inbox.at(-1).dedupeKey, `store-secure:${saved.id}:answer`)

  const consume = () => call('POST', first.id, specialist, { action: 'consume', id: saved.id }, { admin: true })
  const consumed = await mustOne(await Promise.all([consume(), consume()]), 'one specialist can consume the answer once')
  assert.equal(consumed.data.value, answerValue)
  assert.equal(consumed.data.requests.find(row => row.id === saved.id).status, 'CONSUMED')
  const cleared = await db.orderSecureRequest.findUniqueOrThrow({ where: { id: saved.id } })
  assert.equal(cleared.encryptedValue, '', 'consume clears ciphertext atomically')
  assert.equal((await consume()).status, 409)

  await db.order.update({ where: { id: unassigned.id }, data: { assigneeId: specialist.id } })
  const cancellable = await call('POST', unassigned.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'کد قابل لغو', kind: 'CODE' }, { admin: true })
  const cancellableId = cancellable.data.request.id
  assert.equal((await call('POST', unassigned.id, specialist, { action: 'cancel', id: cancellableId }, { admin: true })).status, 200)
  assert.equal((await db.orderSecureRequest.findUniqueOrThrow({ where: { id: cancellableId } })).encryptedValue, '')
  assert.equal((await call('GET', unassigned.id, buyer)).data.requests.find(row => row.id === cancellableId).status, 'CANCELLED')

  const textRequest = await call('POST', second.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'نام دقیق طرح', kind: 'TEXT', minutes: 30 }, { admin: true })
  assert.equal(textRequest.status, 201)
  assert.ok(Date.parse(textRequest.data.request.expiresAt) <= Date.now() + 30 * 60_000)
  const textId = textRequest.data.request.id
  assert.equal((await call('POST', second.id, buyer, { id: textId, value: 'expiry cleanup secret' })).status, 200)
  await db.orderSecureRequest.update({ where: { id: textId }, data: { expiresAt: new Date(Date.now() - 1000) } })
  assert.equal((await call('GET', second.id, buyer)).data.requests.find(row => row.id === textId).status, 'CANCELLED')
  assert.equal((await db.orderSecureRequest.findUniqueOrThrow({ where: { id: textId } })).encryptedValue, '', 'read cleanup erases expired payload')
  assert.equal((await call('POST', second.id, buyer, { id: textId, value: 'late' })).status, 404)

  const stale = await call('POST', third.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'کد تازه', kind: 'CODE' }, { admin: true })
  assert.equal(stale.status, 201)
  const staleId = stale.data.request.id
  await db.order.update({ where: { id: third.id }, data: { assigneeId: colleague.id } })
  assert.equal((await call('GET', third.id, buyer)).data.requests.find(row => row.id === staleId).status, 'CANCELLED', 'reassignment cancels prior holder requests')
  assert.equal((await call('POST', third.id, buyer, { id: staleId, value: 'stale' })).status, 404)

  const cleanupRequest = await call('POST', second.id, specialist, { action: 'request', requestKey: randomUUID(), label: 'کد پاک‌شونده', kind: 'CODE' }, { admin: true })
  const cleanupId = cleanupRequest.data.request.id
  assert.equal((await call('POST', second.id, buyer, { id: cleanupId, value: 'cleanup secret' })).status, 200)
  await db.orderSecureRequest.update({ where: { id: cleanupId }, data: { expiresAt: new Date(Date.now() - 1000) } })
  assert.equal((await svc.cleanupExpiredOrderSecureRequests()).count >= 1, true)
  assert.equal((await db.orderSecureRequest.findUniqueOrThrow({ where: { id: cleanupId } })).encryptedValue, '')

  assert.ok(audits.every(item => !JSON.stringify(item.metadata || {}).includes(answerValue)), 'audit metadata excludes the submitted secret')
  assert.equal(await db.orderSecureRequest.count({ where: { orderId: { in: ids.orders }, encryptedValue: answerValue } }), 0)
  await checkDocuments(first, second, buyer, stranger, specialist, colleague)
  console.log('Store secure requests: holder isolation, same-site writes, expiry, encryption, safe views, one-time consumption and cleanup passed')
}

async function cleanup() {
  const tickets = await db.ticket.findMany({ where: { orderId: { in: ids.orders } }, select: { id: true } })
  await db.ticketMessage.deleteMany({ where: { ticketId: { in: tickets.map(ticket => ticket.id) } } })
  await db.ticket.deleteMany({ where: { id: { in: tickets.map(ticket => ticket.id) } } })
  await db.orderSecureRequest.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.orderEvent.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.invoice.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.order.deleteMany({ where: { id: { in: ids.orders } } })
  if (ids.product) await db.product.delete({ where: { id: ids.product } })
  await db.user.deleteMany({ where: { id: { in: ids.users } } })
  await db.role.deleteMany({ where: { id: { in: ids.roles } } })
}

main().catch(error => { console.error(error); process.exitCode = 1 })
  .finally(async () => {
    try { await cleanup() } catch (error) { console.error(error); process.exitCode = 1 } finally { await db.$disconnect() }
  })
