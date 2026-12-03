const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { Readable } = require('node:stream')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
let enabled = true
const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { isModuleEnabled: async key => key === 'store' && enabled },
  '@/modules/operations/server/runtime': { runtimeOwnsBackgroundWork: () => true },
})
const media = load('src/modules/media/server/private-files.ts')
const health = load('src/modules/store/server/file-integrity.ts')
const { productFilesSnapshot } = load('src/modules/store/server/product-files.ts')
const { visibleOrderDeliveryFiles, orderDeliveryFiles } = load('src/modules/store/server/delivery-files.ts')
const { runQueue } = load('src/modules/operations/server/queue.ts')
const stamp = 'integrity-' + randomUUID()
const blobs = []
let user, product, order
const due = new Date('2000-01-01T00:00:00Z')
async function file(name, owner) {
  const blob = await media.writePrivateFile(Readable.from([Buffer.from('original')]), { maxBytes: 32 })
  blobs.push(blob.storageKey)
  const data = { ...blob, filename: name, label: name, integrityDueAt: due }
  return owner === 'catalog'
    ? db.productFile.create({ data: { ...data, productId: product.id } })
    : db.orderDeliveryFile.create({ data: { ...data, orderId: order.id } })
}
const blobPath = row => 'storage/private-media/' + row.storageKey
async function test() {
  user = await db.user.create({ data: { email: stamp + '@example.invalid', passwordHash: 'synthetic-only' } })
  product = await db.product.create({ data: { name: stamp, slug: stamp, kind: 'VIRTUAL', digitalMode: 'FILES', price: 2500, priceMinor: 2500n } })
  order = await db.order.create({ data: { userId: user.id, productId: product.id, status: 'PAID', totalAmount: 2500, totalMinor: 2500n, currency: 'IRT' } })
  const good = await file('good.bin', 'catalog')
  const missing = await file('missing.bin', 'catalog')
  const changed = await file('changed.bin', 'delivery')
  const symlink = await file('link.bin', 'delivery')
  const inactive = await file('inactive.bin', 'catalog')
  await db.productFile.update({ where: { id: inactive.id }, data: { active: false } })
  await fs.unlink(blobPath(missing))
  await fs.writeFile(blobPath(changed), 'tampered')
  await fs.unlink(blobPath(symlink))
  await fs.symlink(good.storageKey, blobPath(symlink))
  enabled = false
  assert.equal((await health.scheduleStoreFileIntegrity()).queued, false)
  assert.equal((await health.checkStoreFileIntegrity()).checked, 0)
  enabled = true
  assert.equal((await health.scheduleStoreFileIntegrity()).queued, true)
  await health.scheduleStoreFileIntegrity()
  assert.equal(await db.backgroundJob.count({ where: { dedupeKey: 'store:file-integrity', status: 'QUEUED' } }), 1)
  const revision = (await productFilesSnapshot(product.id)).revision
  await Promise.all([runQueue(45000, ['store.file-integrity']), health.checkStoreFileIntegrity()])
  assert.equal(await db.backgroundJob.count({ where: { dedupeKey: 'store:file-integrity', status: 'DONE' } }), 1)
  const snapshot = await productFilesSnapshot(product.id)
  assert.equal(snapshot.revision, revision)
  const status = (rows, item) => rows.find(row => row.id === item.id)?.integrityStatus
  assert.equal(status(snapshot.files, good), 'OK')
  assert.equal(status(snapshot.files, missing), 'MISSING')
  assert.equal(status(snapshot.files, inactive), 'UNCHECKED')
  const staff = await visibleOrderDeliveryFiles(order.id, user.id, true)
  assert.equal(status(staff, changed), 'CHANGED', 'same-size byte changes must be detected')
  assert.equal(status(staff, symlink), 'UNREADABLE')
  assert(staff.every(row => row.integrityCheckedAt && !('storageKey' in row)))
  assert((await orderDeliveryFiles(order.id)).every(row => !('integrityStatus' in row) && !('storageKey' in row)))
  await assert.rejects(visibleOrderDeliveryFiles(order.id, user.id, false), /دسترس نیست/)
  await fs.writeFile(blobPath(changed), 'original')
  await db.orderDeliveryFile.update({ where: { id: changed.id }, data: { integrityDueAt: due } })
  await health.checkStoreFileIntegrity()
  assert.equal((await db.orderDeliveryFile.findUniqueOrThrow({ where: { id: changed.id } })).integrityStatus, 'OK')
  const future = new Date(Date.now() + 2 * 86400_000)
  await db.orderDeliveryFile.update({ where: { id: changed.id }, data: { integrityDueAt: due } })
  await fs.writeFile(blobPath(changed), 'tampered')
  await health.checkStoreFileIntegrity(async () => {
    // Supersede only our exact held row, after it was claimed and before publication.
    await db.orderDeliveryFile.updateMany({ where: { id: changed.id, integrityDueAt: { gt: due, lt: future } }, data: { integrityDueAt: future } })
  })
  const still = await db.orderDeliveryFile.findUniqueOrThrow({ where: { id: changed.id } })
  assert.equal(still.integrityStatus, 'OK', 'stale integrity results cannot overwrite a newer claim')
  assert.equal(still.integrityDueAt.toISOString(), future.toISOString())
  await db.orderDeliveryFile.update({ where: { id: changed.id }, data: { integrityDueAt: due } })
  let checkpoints = 0
  await assert.rejects(health.checkStoreFileIntegrity(async () => {
    if (++checkpoints === 2) throw new Error('test worker interrupted')
  }), /test worker interrupted/)
  const interrupted = await db.orderDeliveryFile.findUniqueOrThrow({ where: { id: changed.id } })
  assert.equal(interrupted.integrityStatus, 'OK')
  assert(interrupted.integrityDueAt > new Date(), 'interrupted claims retain a bounded lease')
  await db.orderDeliveryFile.update({ where: { id: changed.id }, data: { integrityDueAt: new Date(Date.now() - 1000) } })
  await health.checkStoreFileIntegrity()
  assert.equal((await db.orderDeliveryFile.findUniqueOrThrow({ where: { id: changed.id } })).integrityStatus, 'CHANGED')
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).totalMinor, 2500n)
  console.log('Private blob size/hash, missing and unreadable files, recovery, scoped reads and stale completion passed')
}
test().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  if (order) await db.order.delete({ where: { id: order.id } })
  if (product) { await db.productFile.deleteMany({ where: { productId: product.id } }); await db.product.delete({ where: { id: product.id } }) }
  if (user) await db.user.delete({ where: { id: user.id } })
  for (const key of blobs) await media.discardPrivateFile(key)
  await db.$disconnect()
})
