const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const fs = require('node:fs')
const path = require('node:path')
const { Readable } = require('node:stream')
const sourceLoader = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL)
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /mobocom_pay_test_/i, 'must use a disposable connected PostgreSQL database')
if (process.getuid) assert.notEqual(process.getuid(), 0, 'must run as a non-root database user')
process.env.STORE_DELIVERY_KEY ||= 'a'.repeat(64) // synthetic-only fallback; never reads an env file

const db = new PrismaClient()
const stamp = `line-delivery-${randomUUID()}`
const ids = { users: [], roles: [], products: [], orders: [], blobs: [] }
const keep = process.argv.includes('--keep')
const mocks = {
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
}
const load = sourceLoader(mocks)
const { completeOrderLine } = load('src/modules/store/server/line-delivery/commands.ts')
const { customerOrderLineDeliveries } = load('src/modules/store/server/line-delivery.ts')
const { listVirtualPurchases } = load('src/modules/store/server/virtual-purchases.ts')
const { refundReturn } = load('src/modules/store/server/returns.ts')
const lineRoute = load('src/modules/store/server/http/line-delivery.ts')
const deliveryFilesRoute = load('src/modules/store/server/http/delivery-files.ts')
const productFileRoute = load('src/app/api/store/files/[id]/route.ts')
const productFileAdminRoute = load('src/modules/store/server/http/product-files.ts')
const { notifyCatalogFileRecalls } = load('src/modules/store/server/file-recall.ts')
const { encryptDigitalDelivery } = load('src/modules/catalog/server/digital-delivery.ts')
const privateFiles = load('src/modules/media/server/private-files.ts')
const base = 'http://localhost'

async function user(name, permission) {
  const role = permission ? await db.role.create({ data: { name: `${stamp}-${name}`, permissions: permission } }) : null
  if (role) ids.roles.push(role.id)
  const row = await db.user.create({ data: { email: `${stamp}-${name}@example.invalid`, name, role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id ?? null, passwordHash: 'synthetic-only', status: 'ACTIVE', totpEnabledAt: role ? new Date() : null } })
  ids.users.push(row.id)
  return row
}

async function product(name, mode) {
  const purchaseInfo = mode === 'MANUAL'
    ? { format: 'ACCOUNT', includes: ['حساب آزمایشی'], preparationHours: 24, requirements: 'مرورگر به‌روز', support: 'پشتیبانی نمونه', instructions: 'راهنمای آزمایشی برای استفاده از حساب', validityDays: 30 }
    : { format: mode === 'FILES' ? 'FILE' : 'CODE', includes: ['تحویل آزمایشی'], preparationHours: 0, requirements: '', support: '', instructions: 'راهنمای آزمایشی', validityDays: 0 }
  const row = await db.product.create({ data: { slug: `${stamp}-${name.toLowerCase().replace(/\s+/g, '-')}`, name: `محصول آزمایشی — ${name}`, kind: 'VIRTUAL', digitalMode: mode, purchaseInfo: JSON.stringify(purchaseInfo), price: 2500, priceMinor: 2500n, currency: 'IRT', active: true, approval: 'APPROVED' } })
  ids.products.push(row.id)
  return row
}

async function order(buyer, worker, item, lineSpecs, { legacy = false } = {}) {
  const row = await db.order.create({ data: {
    userId: buyer.id, productId: item.id, assigneeId: worker?.id ?? null, status: 'PAID', totalAmount: 2500, totalMinor: 2500n, currency: 'IRT',
    productDelivery: { create: { status: 'PENDING' } },
    invoice: { create: { number: `${stamp}-${randomUUID()}`, userId: buyer.id, status: 'PAID', total: 2500, totalMinor: 2500n, currency: 'IRT', kind: 'BILLING', paidAt: new Date() } },
  } })
  ids.orders.push(row.id)
  let lines = []
  if (!legacy && lineSpecs.length) {
    await db.orderLine.createMany({ data: lineSpecs.map((spec, line) => ({
      orderId: row.id, line, productId: spec.productId ?? item.id, name: spec.name || item.name, variantName: '', image: '', kind: spec.kind || 'VIRTUAL',
      deliveryMode: spec.mode || item.digitalMode, purchaseInfo: JSON.stringify(spec.purchaseInfo || JSON.parse(item.purchaseInfo || '{}')), quantity: spec.quantity || 1,
      unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT',
    })) })
    lines = await db.orderLine.findMany({ where: { orderId: row.id }, orderBy: { line: 'asc' } })
  }
  return { ...row, lines }
}

function staffReq(actor) {
  return new NextRequest(`${base}/api/admin/store/orders`, { headers: { origin: base, 'x-fixture-user': String(actor.id) } })
}

async function privateBlob(contents) {
  const blob = await privateFiles.writePrivateFile(Readable.from([Buffer.from(contents)]), { maxBytes: 16_384 })
  ids.blobs.push(blob.storageKey)
  return blob
}

async function finish(actor, row, line, requestKey = randomUUID(), secret = 'synthetic-only-account-secret') {
  return completeOrderLine(staffReq(actor), actor, row.id, line.id, { requestKey, version: 0, details: { items: [{ label: 'Account', value: 'fixture@example.invalid', secret: false }, { label: 'Password', value: secret, secret: true }], note: 'Fixture only' } })
}

async function checkPrerequisites(buyer, worker, manager, product, foreignLine) {
  const row = await order(buyer, worker, product, [{ name: 'Prerequisite first' }, { name: 'Prerequisite second' }, { name: 'Prerequisite last' }])
  const [first, second, last] = row.lines
  await db.storeExpertWork.create({ data: {
    orderId: row.id, template: JSON.stringify([{ key: 'verification', label: 'Fixture verification', skill: 'review' }, { key: 'activation', label: 'Fixture activation', skill: 'review' }]),
  } })
  async function patch(line, payload, actor = manager) {
    const request = new NextRequest(base + '/api/admin/store/orders', { method: 'PATCH',
      headers: { origin: base, 'content-type': 'application/json', 'x-fixture-user': String(actor.id) },
      body: JSON.stringify({ action: 'save-prerequisite', version: 0, dependsOn: null, stepKey: null, ...payload }),
    })
    return lineRoute.PATCH_admin(request, { params: Promise.resolve({ id: String(row.id), lineId: String(line.id) }) })
  }
  assert.equal((await patch(first, { stepKey: 'verification' }, worker)).status, 403)
  assert.equal((await patch(first, { stepKey: 'foreign-step' })).status, 400)
  assert.equal((await patch(first, { dependsOn: second.id })).status, 400)
  assert.equal((await patch(second, { dependsOn: foreignLine.id })).status, 400)
  await assert.rejects(() => db.orderLine.update({ where: { id: second.id }, data: { prerequisiteLineId: foreignLine.id } }), 'same-order dependency constraint')
  assert.equal((await patch(first, { stepKey: 'verification' })).status, 200)
  assert.equal((await patch(first, { stepKey: 'activation' })).status, 409)
  assert.equal((await patch(second, { stepKey: 'verification', dependsOn: first.id })).status, 200)
  assert.equal((await patch(last, { dependsOn: second.id })).status, 200)
  await assert.rejects(() => finish(worker, row, first), error => error.code === 'LINE_PREREQUISITE', 'unfinished stage blocks delivery')
  await db.storeExpertWork.update({ where: { orderId: row.id }, data: { stepIndex: 1 } })
  await assert.rejects(() => finish(worker, row, second), error => error.code === 'LINE_PREREQUISITE', 'undelivered earlier line blocks exact release')
  assert.equal((await finish(worker, row, first)).status, 'DELIVERED', 'finished prerequisite permits partial line delivery')
  assert.equal((await finish(worker, row, second)).status, 'DELIVERED')
  assert.equal((await patch(second, { version: 1, stepKey: 'activation' })).status, 409)
  await assert.rejects(() => finish(worker, row, last), error => error.code === 'EXPERT_WORK_INCOMPLETE', 'last line retains full-procedure gate')
  await db.storeExpertWork.update({ where: { orderId: row.id }, data: { stepIndex: 2, status: 'READY_TO_DELIVER' } })
  assert.equal((await finish(worker, row, last)).status, 'DELIVERED')
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: row.id } })).status, 'DELIVERED')
  assert.equal((await db.storeExpertWork.findUniqueOrThrow({ where: { orderId: row.id } })).status, 'COMPLETED')
}

async function main() {
  const buyer = await user('buyer', '')
  const foreign = await user('foreign', '')
  const worker = await user('worker', 'store.orders.handle')
  const browserAdmin = await user('browser-admin', 'store.orders.handle,orders.manage,cms.products')
  const [manual, codes, files, books] = await Promise.all([
    product('Manual synthetic account', 'MANUAL'), product('Code synthetic gift license', 'CODES'), product('File synthetic download', 'FILES'), product('Cursor synthetic library', 'MANUAL'),
  ])
  const productBlob = await privateBlob('synthetic private product archive')
  const productFile = await db.productFile.create({ data: { productId: files.id, ...productBlob, label: 'Synthetic product archive', filename: 'synthetic-archive.txt' } })

  // Two manual lines are independent; the aggregate order closes only after both lines complete.
  const paired = await order(buyer, worker, manual, [{ name: 'Manual account A' }, { name: 'Manual gift license B' }])
  await checkPrerequisites(buyer, worker, browserAdmin, manual, paired.lines[0])
  await finish(worker, paired, paired.lines[0], randomUUID(), 'synthetic-first-secret')
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: paired.id } })).status, 'PENDING', 'parent stays open while a sibling virtual line is pending')
  const key = randomUUID()
  await finish(worker, paired, paired.lines[1], key, 'synthetic-second-secret')
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: paired.id } })).status, 'DELIVERED', 'all virtual lines complete the parent')
  const replay = await finish(worker, paired, paired.lines[1], key, 'synthetic-second-secret')
  assert.equal(replay.status, 'DELIVERED', 'same request key and payload is an idempotent replay')
  const safe = await customerOrderLineDeliveries(buyer.id, paired.id, false)
  assert.equal(safe.length, 2)
  assert(safe.every(line => line.canAccess && line.details === null && line.codes.length === 0 && line.files.length === 0))
  const orderBlob = await privateBlob('synthetic private order guide')
  const privateFile = await db.orderDeliveryFile.create({ data: { orderId: paired.id, lineId: paired.lines[0].id, ...orderBlob, label: 'Synthetic account guide', filename: 'guide.txt' } })
  assert.deepEqual(await customerOrderLineDeliveries(foreign.id, paired.id, false), [], 'foreign buyer cannot read another buyer’s lines')
  const list = await listVirtualPurchases(buyer.id, { q: 'Manual', type: 'MANUAL', status: 'available' })
  assert.equal(list.items.length, 2)
  assert.equal(list.items[0].purchaseInfo.instructions, 'راهنمای آزمایشی برای استفاده از حساب', 'listing uses the safe validated purchase-info projection')
  assert(!JSON.stringify(list).includes('synthetic-second-secret'), 'list DTO never contains plaintext delivery secrets')
  const full = await customerOrderLineDeliveries(buyer.id, paired.id, true)
  assert(full.some(line => line.details?.items.some(item => item.value === 'synthetic-second-secret')))
  assert.equal(full.find(line => line.lineId === paired.lines[1].id).version, 1, 'line delivery version begins at the persisted initial revision')
  assert(full.find(line => line.lineId === paired.lines[0].id).files.some(file => file.id === privateFile.id && file.href === `/api/store/orders/${paired.id}/files/${privateFile.id}`))
  const detailRequest = actor => lineRoute.GET_buyer(new NextRequest(`${base}/api/store/orders/${paired.id}/lines/${paired.lines[0].id}`, { headers: { 'x-fixture-user': String(actor.id) } }), { params: Promise.resolve({ id: String(paired.id), lineId: String(paired.lines[0].id) }) })
  const detailResponse = await detailRequest(buyer)
  assert.equal(detailResponse.status, 200); assert.match(detailResponse.headers.get('cache-control'), /no-store/)
  assert.equal((await detailResponse.json()).line.files[0].id, privateFile.id)
  assert.equal((await detailRequest(foreign)).status, 404, 'foreign user cannot resolve the line or its attached delivery files')
  const routeContext = { params: Promise.resolve({ id: String(paired.id), lineId: String(paired.lines[0].id) }) }
  const writeRequest = origin => new NextRequest(`${base}/api/admin/store/orders/${paired.id}/lines/${paired.lines[0].id}`, { method: 'POST', headers: { ...(origin ? { origin } : {}), 'x-fixture-user': String(worker.id), 'content-type': 'application/json' }, body: '{}' })
  for (const origin of ['', 'https://foreign.invalid']) assert.equal((await lineRoute.POST_admin(writeRequest(origin), routeContext)).status, 403, 'line completion requires explicit same-site Origin')
  const disabled = sourceLoader({ ...mocks, '@/extensions/server/modules': { moduleGuard: async () => Response.json({ error: 'off' }, { status: 404 }) } })('src/modules/store/server/http/line-delivery.ts')
  assert.equal((await disabled.GET_buyer(new NextRequest(base, { headers: { 'x-fixture-user': String(buyer.id) } }), routeContext)).status, 404, 'module-off blocks result reads')
  const restricted = sourceLoader({ ...mocks, '@/modules/account/server/section-access': { userOpensSection: async () => false } })('src/modules/store/server/http/line-delivery.ts')
  assert.equal((await restricted.GET_buyer(new NextRequest(base, { headers: { 'x-fixture-user': String(buyer.id) } }), routeContext)).status, 403, 'section access blocks result reads')
  const orderFileRequest = actor => deliveryFilesRoute.GET_buyer(new NextRequest(`${base}/api/store/orders/${paired.id}/files/${privateFile.id}`, { headers: { 'x-fixture-user': String(actor.id) } }), String(paired.id), String(privateFile.id))
  const orderFileResponse = await orderFileRequest(buyer)
  assert.equal(orderFileResponse.status, 200); assert.equal(Buffer.from(await orderFileResponse.arrayBuffer()).toString(), 'synthetic private order guide')
  assert.equal((await orderFileRequest(foreign)).status, 404, 'foreign user cannot download an order delivery file')
  if (!keep) {
    const requestRecall = actor => deliveryFilesRoute.POST_admin(new NextRequest(base + '/api/admin/store/orders/files', {
      method: 'POST', headers: { origin: base, 'content-type': 'application/json', 'x-fixture-user': String(actor.id) },
      body: JSON.stringify({ action: 'recall', fileId: privateFile.id, reason: 'CORRUPT' }),
    }), String(paired.id))
    assert.equal((await requestRecall(worker)).status, 403)
    assert.equal((await requestRecall(browserAdmin)).status, 200)
    assert.equal((await requestRecall(browserAdmin)).status, 200)
    assert.equal((await orderFileRequest(buyer)).status, 404, 'an order attachment stops serving immediately after recall')
    assert((await customerOrderLineDeliveries(buyer.id, paired.id, true)).every(line => line.files.every(file => file.id !== privateFile.id)), 'recalled attachments disappear from buyer file projection')
    assert.equal(await db.orderEvent.count({ where: { orderId: paired.id, status: 'DELIVERY_FILE_RECALLED' } }), 1)
  }
  // An unassigned order cannot be completed by an otherwise authorized specialist.
  const unassigned = await order(buyer, null, manual, [{ name: 'Unassigned manual account' }])
  await assert.rejects(() => finish(worker, unassigned, unassigned.lines[0]), error => error.status === 403 || error.code === 'NOT_YOUR_WORK')
  const pendingLine = unassigned.lines[0]
  const deliveryFixture = { orderId: unassigned.id, lineId: pendingLine.id, completionKey: randomUUID(), completionHash: 'synthetic-constraint', digitalDelivery: '' }
  await assert.rejects(() => db.orderLineDelivery.create({ data: { ...deliveryFixture, status: 'INVALID' } }), 'delivery status database constraint')
  await assert.rejects(() => db.orderLineDelivery.create({ data: { ...deliveryFixture, completionKey: randomUUID(), version: 0 } }), 'delivery version must stay positive')
  await assert.rejects(() => db.orderLineDelivery.create({ data: { ...deliveryFixture, orderId: paired.id, completionKey: randomUUID() } }), 'line delivery composite key rejects a line from another order')
  await assert.rejects(() => db.orderDeliveryFile.create({ data: { orderId: paired.id, lineId: pendingLine.id, label: 'foreign synthetic file', filename: 'foreign.txt', storageKey: `${stamp}-foreign-file`, sizeBytes: 1n, sha256: 'c'.repeat(64) } }), 'order file composite key rejects a line from another order')
  const raceOrder = await order(buyer, worker, manual, [{ name: 'Racing manual line' }])
  const race = await Promise.allSettled([
    finish(worker, raceOrder, raceOrder.lines[0], randomUUID(), 'synthetic-race-one'),
    finish(worker, raceOrder, raceOrder.lines[0], randomUUID(), 'synthetic-race-two'),
  ])
  assert.equal(race.filter(result => result.status === 'fulfilled').length, 1, 'one competing completion wins')
  assert.equal(race.filter(result => result.status === 'rejected').length, 1, 'different request key cannot overwrite the winning delivery')

  // An audit refusal rolls back the delivery row, conversation, notification, timeline, and parent transition together.
  const rollbackOrder = await order(buyer, worker, manual, [{ name: 'Audit rollback line' }])
  const failingAuditLoader = sourceLoader({ ...mocks, '@/platform/audit/server': { auditAdminStrict: async () => { throw new Error('synthetic audit refusal') } } })
  const failingCommands = failingAuditLoader('src/modules/store/server/line-delivery/commands.ts')
  await assert.rejects(() => failingCommands.completeOrderLine(staffReq(worker), worker, rollbackOrder.id, rollbackOrder.lines[0].id,
    { requestKey: randomUUID(), version: 0, details: { items: [{ label: 'Password', value: 'synthetic-rollback-secret', secret: true }] } }), /synthetic audit refusal/)
  assert.equal(await db.orderLineDelivery.count({ where: { orderId: rollbackOrder.id } }), 0)
  assert.equal(await db.ticket.count({ where: { orderId: rollbackOrder.id } }), 0)
  assert.equal(await db.orderEvent.count({ where: { orderId: rollbackOrder.id } }), 0)
  assert.equal(await db.userNotification.count({ where: { userId: buyer.id, dedupeKey: `store-line:${rollbackOrder.lines[0].id}:delivered` } }), 0)
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: rollbackOrder.id } })).status, 'PENDING')

  // A physical sibling remains in its own fulfilment path after a virtual line is delivered.
  const mixed = await order(buyer, worker, manual, [{ name: 'Mixed manual line' }, { name: 'Physical parcel sibling', kind: 'PHYSICAL', mode: 'PHYSICAL' }])
  await finish(worker, mixed, mixed.lines[0])
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: mixed.id } })).status, 'PENDING', 'virtual completion does not close an order with physical fulfilment remaining')

  // Automatic FILES and CODES lines expose ready state independently of the manual parent path.
  const fileOrder = await order(buyer, null, files, [{ mode: 'FILES', name: 'Independent file line' }])
  const fileView = await customerOrderLineDeliveries(buyer.id, fileOrder.id, false)
  assert.equal(fileView[0].mode, 'FILES'); assert.equal(fileView[0].status, 'DELIVERED'); assert.deepEqual(fileView[0].files, [])
  const fileFull = await customerOrderLineDeliveries(buyer.id, fileOrder.id, true)
  assert.equal(fileFull[0].files[0].id, productFile.id)
  assert.equal(fileFull[0].files[0].href, `/api/store/files/${productFile.id}?order=${fileOrder.id}`)
  const productDownload = (actor, scopedOrder) => productFileRoute.GET(new NextRequest(`${base}/api/store/files/${productFile.id}${scopedOrder ? '?order=' + scopedOrder : ''}`, { headers: { 'x-fixture-user': String(actor.id) } }), { params: Promise.resolve({ id: String(productFile.id) }) })
  const downloadResponse = await productDownload(buyer)
  assert.equal(downloadResponse.status, 200); assert.equal(Buffer.from(await downloadResponse.arrayBuffer()).toString(), 'synthetic private product archive')
  assert.notEqual((await productDownload(foreign)).status, 200, 'foreign user cannot download a paid product file')
  if (!keep) {
    const secondFileOrder = await order(buyer, null, files, [{ mode: 'FILES', name: 'Another eligible order' }])
    assert.equal((await productDownload(buyer, paired.id)).status, 404, 'an unrelated paid order cannot claim attribution')
    const ambiguous = await productDownload(buyer)
    assert.equal(ambiguous.status, 200)
    await ambiguous.arrayBuffer()
    assert.equal(await db.orderProductFileAccess.count({ where: { fileId: productFile.id } }), 1, 'ambiguous product-page download records no new order')
    const explicit = await productDownload(buyer, secondFileOrder.id)
    assert.equal(explicit.status, 200)
    await explicit.arrayBuffer()
    assert.equal(await db.orderProductFileAccess.count({ where: { fileId: productFile.id } }), 2)
    const staffHeaders = { origin: base, 'content-type': 'application/json', 'x-fixture-user': String(browserAdmin.id) }
    const before = await productFileAdminRoute.GET_files(new NextRequest(base, { headers: staffHeaders }), String(files.id))
    const { revision } = await before.json()
    const recall = await productFileAdminRoute.POST_files(new NextRequest(base, { method: 'POST', headers: staffHeaders,
      body: JSON.stringify({ action: 'recall', fileId: productFile.id, reason: 'WRONG_FILE', revision }),
    }), String(files.id))
    assert.equal(recall.status, 200)
    assert.equal((await productDownload(buyer, fileOrder.id)).status, 404, 'a catalog file stops serving after recall')
    await notifyCatalogFileRecalls(async () => {})
    await notifyCatalogFileRecalls(async () => {})
    assert.equal(await db.userNotification.count({ where: { userId: buyer.id, dedupeKey: { startsWith: `store-file-recall:catalog:${productFile.id}:` } } }), 2)
    assert.equal(await db.orderEvent.count({ where: { orderId: { in: [fileOrder.id, secondFileOrder.id] }, status: 'DELIVERY_FILE_RECALLED' } }), 2)
    assert.equal((await db.invoice.findUniqueOrThrow({ where: { orderId: fileOrder.id } })).status, 'PAID')
  }
  const codeOrder = await order(buyer, null, codes, [{ mode: 'CODES', name: 'Independent code line' }])
  await db.productDigitalCode.create({ data: { productId: codes.id, orderId: codeOrder.id, orderLine: 0, secret: encryptDigitalDelivery('synthetic-gift-license-code'), fingerprint: `${stamp}-code`, deliveredAt: new Date() } })
  const codeSafe = await customerOrderLineDeliveries(buyer.id, codeOrder.id, false)
  assert.equal(codeSafe[0].status, 'DELIVERED'); assert.deepEqual(codeSafe[0].codes, [])
  assert(!JSON.stringify(await listVirtualPurchases(buyer.id, { type: 'CODES' })).includes('synthetic-gift-license-code'))
  assert.deepEqual(await customerOrderLineDeliveries(foreign.id, codeOrder.id, true), [])
  const codeFull = await customerOrderLineDeliveries(buyer.id, codeOrder.id, true)
  assert.deepEqual(codeFull[0].codes, ['synthetic-gift-license-code'])

  // Refund and expiry both close access before any secret enters the buyer projection.
  const returned = await order(buyer, worker, manual, [{ name: 'Refunded account', quantity: 2 }])
  await finish(worker, returned, returned.lines[0], randomUUID(), 'synthetic-refunded-secret')
  const partialRequest = await db.returnRequest.create({ data: { number: `${stamp}-return-partial`, orderId: returned.id, userId: buyer.id, status: 'APPROVED', requestedMinor: 1250n, lines: JSON.stringify([{ line: 0, quantity: 1 }]), currency: 'IRT', refundMethod: 'WALLET' } })
  await refundReturn({ id: partialRequest.id, actorId: browserAdmin.id, restock: false })
  const partial = await customerOrderLineDeliveries(buyer.id, returned.id, true)
  assert.equal(partial[0].canAccess, true, 'partial refund preserves access to the remaining purchased quantity')
  const finalRequest = await db.returnRequest.create({ data: { number: `${stamp}-return-final`, orderId: returned.id, userId: buyer.id, status: 'APPROVED', requestedMinor: 1250n, lines: JSON.stringify([{ line: 0, quantity: 1 }]), currency: 'IRT', refundMethod: 'WALLET' } })
  await refundReturn({ id: finalRequest.id, actorId: browserAdmin.id, restock: false })
  const refunded = await customerOrderLineDeliveries(buyer.id, returned.id, true)
  assert.equal(refunded[0].canAccess, false); assert.equal(refunded[0].status, 'RETURNED'); assert.equal(refunded[0].details, null)
  assert(!JSON.stringify(refunded).includes('synthetic-refunded-secret'))
  const wiped = await db.orderLineDelivery.findUniqueOrThrow({ where: { lineId: returned.lines[0].id } })
  assert.equal(wiped.digitalDelivery, '', 'full refund erases the encrypted delivery')
  assert(wiped.erasedAt); assert.equal(wiped.version, 2)
  assert((await listVirtualPurchases(buyer.id, { status: 'revoked' })).items.some(item => item.orderId === returned.id), 'revoked filter includes refunded lines')
  const expired = await order(buyer, worker, manual, [{ name: 'Expired account' }])
  await db.orderLineDelivery.create({ data: { orderId: expired.id, lineId: expired.lines[0].id, digitalDelivery: encryptDigitalDelivery('synthetic-expired-secret'), completionKey: `${stamp}-expired`, completionHash: 'synthetic-hash', deliveredAt: new Date(Date.now() - 3 * 86400_000), expiresAt: new Date(Date.now() - 86400_000) } })
  const expiredView = await customerOrderLineDeliveries(buyer.id, expired.id, true)
  assert.equal(expiredView[0].status, 'EXPIRED'); assert.equal(expiredView[0].canAccess, false); assert.equal(expiredView[0].details, null)
  assert(!JSON.stringify(expiredView).includes('synthetic-expired-secret'))

  // Cursor pages can reach all purchases beyond 500 and do not drop filtered rows at batch boundaries.
  const many = await order(buyer, null, books, Array.from({ length: 505 }, (_, i) => ({ name: `Cursor entry ${String(i).padStart(3, '0')}` })))
  const seen = new Set(), cursors = new Set()
  let cursor = ''
  for (let page = 0; page < 50; page++) {
    const result = await listVirtualPurchases(buyer.id, { q: 'Cursor entry', type: 'MANUAL', cursor })
    for (const item of result.items) seen.add(item.id)
    if (!result.nextCursor) break
    assert(!cursors.has(result.nextCursor), 'cursor advances instead of repeating')
    cursors.add(result.nextCursor); cursor = result.nextCursor
  }
  assert.equal(seen.size, 505, 'every matching row remains reachable beyond the old candidate cap')

  // Line-less historical orders remain discoverable as safe order links only.
  const legacy = await order(buyer, null, manual, [], { legacy: true })
  await db.productDelivery.update({ where: { orderId: legacy.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } })
  const modernTail = await listVirtualPurchases(buyer.id, { q: 'Manual' })
  assert.equal(modernTail.nextCursor, 'legacy:0', 'legacy orders follow the exhausted modern-line cursor phase')
  const legacyList = await listVirtualPurchases(buyer.id, { q: 'Manual', cursor: modernTail.nextCursor })
  assert(legacyList.items.some(item => item.legacy && item.orderId === legacy.id && item.canAccess === false && item.orderHref === `/dashboard/orders/${legacy.id}`))
  const eraseBuyer = await user('erasure', ''), eraseOrder = await order(eraseBuyer, worker, manual, [{ name: 'Erase private delivery' }])
  await finish(worker, eraseOrder, eraseOrder.lines[0])
  await db.$transaction(tx => load('src/modules/identity/server/erasure/financial.ts').eraseFinancialIdentity(tx, eraseBuyer.id))
  const erased = await db.orderLineDelivery.findUniqueOrThrow({ where: { lineId: eraseOrder.lines[0].id } })
  assert.equal(erased.digitalDelivery, ''); assert(erased.erasedAt, 'financial erasure clears line credentials while retaining receipts')

  if (keep) {
    const fixtureDir = path.resolve('var/purchase')
    fs.mkdirSync(fixtureDir, { recursive: true })
    const fixturePath = path.join(fixtureDir, 'browser-fixtures.json')
    fs.writeFileSync(fixturePath, JSON.stringify({ database: database.pathname.slice(1), createdAt: new Date().toISOString(),
      buyer: { id: buyer.id, email: buyer.email }, foreign: { id: foreign.id, email: foreign.email }, worker: { id: worker.id, email: worker.email, roleId: worker.roleId, totpEnabled: true }, admin: { id: browserAdmin.id, email: browserAdmin.email, roleId: browserAdmin.roleId, totpEnabled: true },
      products: { manual: { id: manual.id, slug: manual.slug, name: manual.name }, codes: { id: codes.id, slug: codes.slug, name: codes.name }, files: { id: files.id, slug: files.slug, name: files.name }, cursor: { id: books.id, slug: books.slug, name: books.name } },
      orders: { paired: paired.id, mixed: mixed.id, files: fileOrder.id, codes: codeOrder.id, refunded: returned.id, expired: expired.id, cursor: many.id, legacy: legacy.id },
      paths: { library: '/dashboard/purchases', list: '/api/me/store-purchases', manualOrder: `/dashboard/orders/${paired.id}` },
    }, null, 2))
    console.log(`browser fixtures retained in ${fixturePath}`)
  }

  console.log('store-line-delivery.connected: passed exact buyer, independent lines, manual completion/replay/assignment, FILES/CODES, refund/expiry secrecy, safe legacy fallback, filters and >500 cursor pagination')
}

async function cleanup() {
  const [deliveryBlobs, productBlobs] = await Promise.all([
    db.orderDeliveryFile.findMany({ where: { orderId: { in: ids.orders } }, select: { storageKey: true } }),
    db.productFile.findMany({ where: { productId: { in: ids.products } }, select: { storageKey: true } }),
  ])
  for (const key of new Set([...ids.blobs, ...deliveryBlobs.map(row => row.storageKey), ...productBlobs.map(row => row.storageKey)])) await privateFiles.discardPrivateFile(key)
  await db.returnRequest.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.productDigitalCode.deleteMany({ where: { productId: { in: ids.products } } })
  await db.productFile.deleteMany({ where: { productId: { in: ids.products } } })
  const tickets = await db.ticket.findMany({ where: { orderId: { in: ids.orders } }, select: { id: true } })
  await db.ticketAttachment.deleteMany({ where: { message: { ticketId: { in: tickets.map(row => row.id) } } } })
  await db.ticketMessage.deleteMany({ where: { ticketId: { in: tickets.map(row => row.id) } } })
  await db.ticket.deleteMany({ where: { id: { in: tickets.map(row => row.id) } } })
  await db.orderEvent.deleteMany({ where: { orderId: { in: ids.orders } } })
  const notices = await db.userNotification.findMany({ where: { userId: { in: ids.users } }, select: { id: true } })
  await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notices.flatMap(row => ['sms', 'email', 'push'].map(channel => `notification:${row.id}:${channel}`)) } } })
  await db.userNotification.deleteMany({ where: { userId: { in: ids.users } } })
  await db.invoice.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.order.deleteMany({ where: { id: { in: ids.orders } } })
  await db.product.deleteMany({ where: { id: { in: ids.products } } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: ids.users } } })
  await db.walletTx.deleteMany({ where: { userId: { in: ids.users } } })
  await db.walletAccount.deleteMany({ where: { userId: { in: ids.users } } })
  await db.user.deleteMany({ where: { id: { in: ids.users } } })
  await db.role.deleteMany({ where: { id: { in: ids.roles } } })
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(async () => {
  if (!keep) { try { await cleanup() } catch (error) { console.error('fixture cleanup:', error.message); process.exitCode = 1 } }
  await db.$disconnect()
})
