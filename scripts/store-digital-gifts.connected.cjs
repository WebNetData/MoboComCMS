const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { Readable } = require('node:stream')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async key => key === 'store' },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
})
const media = load('src/modules/media/server/private-files.ts')
const { tehranGiftMoment } = load('src/modules/store/domain/digital-gift.ts')
const { assignLine } = load('src/modules/store/server/digital-codes.ts')
const { encryptDigitalDelivery } = load('src/modules/catalog/server/digital-delivery.ts')
const { recallCodeBatch } = load('src/modules/store/server/code-batches.ts')
const { runQueue } = load('src/modules/operations/server/queue.ts')
const api = load('src/modules/store/server/http/digital-gifts.ts')
const prefix = 'gift' + randomUUID().slice(0, 8)
const users = [], products = [], orders = [], gifts = [], blobs = []
const base = 'http://localhost:3000'
const now = Date.now()
const future = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' }).format(new Date(now + 3600000)).replace(' ', 'T')
const code = 'SYNTHETIC-GIFT-ONLY'

async function user(tag, role = 'CUSTOMER') {
  const username = prefix + tag
  const row = await db.user.create({ data: {
    email: username + '@example.invalid', passwordHash: 'synthetic-only', role, totpEnabledAt: role === 'ADMIN' ? new Date() : null,
    smsAlerts: false, emailAlerts: false, pushAlerts: false, userProfile: { create: { username } },
  } })
  users.push(row.id)
  return { id: row.id, username }
}

async function order(buyer, mode) {
  const product = await db.product.create({ data: {
    slug: prefix + '-' + mode.toLowerCase(), name: 'Synthetic ' + mode, kind: 'VIRTUAL', digitalMode: mode,
    price: 789123, priceMinor: 789123n, currency: 'IRT', active: true,
  } })
  products.push(product.id)
  const row = await db.order.create({ data: {
    status: 'PAID', productId: product.id, userId: buyer.id, totalAmount: 789123, totalMinor: 789123n,
    meta: JSON.stringify({ private: 'DO-NOT-SHARE-PAYER-DETAIL' }),
    invoice: { create: { number: prefix + mode, userId: buyer.id, kind: 'BILLING', status: 'PAID', paidAt: new Date(), total: 789123, totalMinor: 789123n } },
    lines: { create: { line: 0, name: product.name, productId: product.id, kind: 'VIRTUAL', deliveryMode: mode,
      purchaseInfo: JSON.stringify({ format: mode === 'CODES' ? 'CODE' : 'FILES' }),
      unitPriceMinor: 789123n, listPriceMinor: 789123n, totalMinor: 789123n,
    } },
  }, include: { lines: true } })
  orders.push(row.id)
  return { ...row, line: row.lines[0] }
}

async function call(handler, userId, id, body, { origin = true, query = '' } = {}) {
  const req = new NextRequest(`${base}/api/fixture${query}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(userId ? { 'x-fixture-user': String(userId) } : {}), 'content-type': 'application/json', ...(origin ? { Origin: base } : {}) },
    ...(body && { body: JSON.stringify(body) }),
  })
  return handler(req, { params: Promise.resolve({ id: String(id) }) })
}

async function schedule(buyer, line, recipient, extra = {}) {
  const result = await call(api.POST_scheduled, buyer.id, line.orderId, {
    action: 'schedule', lineId: line.id, username: recipient.username, message: 'هدیهٔ آزمایشی',
    releaseAt: future, requestKey: randomUUID(), ...extra,
  })
  const body = await result.json()
  if (body.gift && !gifts.includes(body.gift.id)) gifts.push(body.gift.id)
  return { status: result.status, ...body }
}

async function release(gift) {
  const releaseAt = new Date(Date.now() - 15000)
  await db.storeDigitalGift.update({ where: { id: gift.id }, data: { releaseAt, createdAt: new Date(releaseAt.getTime() - 15000) } })
  await db.backgroundJob.update({ where: { dedupeKey: `store-digital-gift:${gift.id}` }, data: { runAt: releaseAt } })
}

async function main() {
  const [buyer, receiver, outsider] = await Promise.all([user('buyer'), user('receiver'), user('outsider')])
  const license = await order(buyer, 'CODES')
  const admin = await user('admin', 'ADMIN')
  const batch = await db.storeCodeBatch.create({ data: { productId: license.productId } })
  const cipher = encryptDigitalDelivery(code)
  await db.productDigitalCode.create({ data: { productId: license.productId, batchId: batch.id, secret: cipher, fingerprint: prefix } })
  assert.equal(await assignLine(license.id, { productId: license.productId, line: 0, variantId: null, quantity: 1 }), 0)
  assert.equal(tehranGiftMoment('2026-12-03T11:30').toISOString(), '2026-12-03T08:00:00.000Z')
  assert.throws(() => tehranGiftMoment('2026-02-31T12:00'))
  assert.equal((await schedule(outsider, license.line, receiver)).status, 404)
  assert.equal((await schedule(buyer, license.line, buyer)).status, 404)
  assert.equal((await schedule(buyer, license.line, receiver, { releaseAt: '2021-01-15T12:00' })).status, 400)
  assert.equal((await call(api.POST_scheduled, buyer.id, license.id, { action: 'cancel', id: 1 }, { origin: false })).status, 403)

  const first = await schedule(buyer, license.line, receiver)
  assert.equal(first.status, 200, first.error)
  assert.equal((await call(api.GET_receivedGift, receiver.id, first.gift.id)).status, 404)
  assert.deepEqual((await (await call(api.GET_received, receiver.id)).json()).gifts, [])
  assert.deepEqual((await (await call(api.GET_scheduled, outsider.id, license.id)).json()).gifts, [])
  const job = await db.backgroundJob.findUniqueOrThrow({ where: { dedupeKey: `store-digital-gift:${first.gift.id}` } })
  assert.equal(job.runAt.toISOString(), first.gift.releaseAt)
  assert.deepEqual(Object.keys(JSON.parse(job.payload)), ['giftId'])
  assert.equal((await schedule(buyer, license.line, receiver)).status, 409)
  assert.equal((await call(api.POST_scheduled, outsider.id, license.id, { action: 'cancel', id: first.gift.id })).status, 404)
  assert.equal((await call(api.POST_scheduled, buyer.id, license.id, { action: 'cancel', id: first.gift.id })).status, 200)
  assert.equal((await db.storeDigitalGift.findUniqueOrThrow({ where: { id: first.gift.id } })).message, '')

  const requestKey = randomUUID()
  const parallel = await Promise.all([schedule(buyer, license.line, receiver, { requestKey }), schedule(buyer, license.line, receiver)])
  assert.deepEqual(parallel.map(result => result.status).sort(), [200, 409])
  let final = parallel[0]
  if (final.status !== 200) {
    assert.equal((await call(api.POST_scheduled, buyer.id, license.id, { action: 'cancel', id: parallel[1].gift.id })).status, 200)
    final = await schedule(buyer, license.line, receiver, { requestKey })
  }
  assert.equal(final.status, 200, final.error)
  await db.userProfile.update({ where: { userId: receiver.id }, data: { username: prefix + 'renamed' } })
  await db.userProfile.update({ where: { userId: outsider.id }, data: { username: receiver.username } })
  assert.equal((await schedule(buyer, license.line, receiver, { requestKey })).gift.id, final.gift.id, 'retry follows the frozen identity')
  await release(final.gift)
  assert.equal((await call(api.POST_scheduled, buyer.id, license.id, { action: 'cancel', id: final.gift.id })).status, 409)
  await Promise.all([runQueue(45000, ['store.digital-gift']), runQueue(45000, ['store.digital-gift'])])
  assert.equal(await db.userNotification.count({ where: { userId: receiver.id, dedupeKey: `store:gift:${final.gift.id}` } }), 1)
  const notice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store:gift:${final.gift.id}` } })
  assert.equal(notice.href, '/dashboard/purchases')
  assert.equal(notice.deliveryChannels, '-')
  const summaries = await (await call(api.GET_received, receiver.id)).json()
  assert.deepEqual(summaries.gifts.map(item => item.id), [final.gift.id])
  assert(!JSON.stringify(summaries).includes(code))
  assert.equal((await call(api.GET_receivedGift, outsider.id, final.gift.id)).status, 404)
  const delivered = await call(api.GET_receivedGift, receiver.id, final.gift.id)
  assert.match(delivered.headers.get('cache-control'), /no-store/)
  const { gift } = await delivered.json()
  assert.deepEqual(gift.codes, [code])
  assert.deepEqual(Object.keys(gift).sort(), ['codes', 'files', 'id', 'message', 'name', 'releaseAt', 'variant'])
  const adminRequest = new NextRequest(base, { headers: { 'x-fixture-user': String(admin.id) } })
  assert.equal((await recallCodeBatch(adminRequest, license.productId, batch.id, 'INVALID')).affectedOrders, 1)
  assert.equal((await call(api.GET_receivedGift, receiver.id, final.gift.id)).status, 404)
  assert.deepEqual((await (await call(api.GET_received, receiver.id)).json()).gifts, [])

  const fileOrder = await order(buyer, 'FILES')
  const blob = await media.writePrivateFile(Readable.from([Buffer.from('synthetic file bytes')]), { maxBytes: 32 })
  blobs.push(blob.storageKey)
  const file = await db.productFile.create({ data: { ...blob, productId: fileOrder.productId, label: 'Synthetic file', filename: 'synthetic.txt' } })
  const fileGift = await schedule(buyer, fileOrder.line, { ...receiver, username: prefix + 'renamed' })
  assert.equal(fileGift.status, 200, fileGift.error)
  await release(fileGift.gift)
  const query = `?file=${file.id}`
  const detail = await (await call(api.GET_receivedGift, receiver.id, fileGift.gift.id)).json()
  assert.deepEqual(detail.gift.files, [{ id: file.id, label: file.label, sizeBytes: file.sizeBytes.toString() }])
  assert.equal((await call(api.GET_receivedGift, outsider.id, fileGift.gift.id, null, { query })).status, 404)
  assert.equal((await call(api.GET_receivedGift, receiver.id, fileGift.gift.id, null, { query: `?file=${file.id + 1}` })).status, 404)
  const download = await call(api.GET_receivedGift, receiver.id, fileGift.gift.id, null, { query })
  assert.equal(download.status, 200)
  assert.equal(await download.text(), 'synthetic file bytes')
  assert.equal(await db.orderProductFileAccess.count({ where: { fileId: file.id, orderId: fileOrder.id } }), 1)
  await db.order.updateMany({ where: { id: fileOrder.id, status: 'PAID' }, data: { status: 'REFUNDED' } })
  assert.equal((await call(api.GET_receivedGift, receiver.id, fileGift.gift.id, null, { query })).status, 404)
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: fileOrder.id } })).totalMinor, 789123n)
  console.log('Digital gifts: Tehran release, buyer and recipient scope, cancellation and parallel replay, queue claim, privacy, code recall and private file refund gate passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.userNotification.deleteMany({ where: { userId: { in: users } } })
  await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: gifts.map(id => `store-digital-gift:${id}`) } } })
  await db.productDigitalCode.deleteMany({ where: { productId: { in: products } } })
  await db.storeCodeBatch.deleteMany({ where: { productId: { in: products } } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  await db.productFile.deleteMany({ where: { productId: { in: products } } })
  await db.product.deleteMany({ where: { id: { in: products } } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  for (const key of blobs) await media.discardPrivateFile(key)
  await db.$disconnect()
})
