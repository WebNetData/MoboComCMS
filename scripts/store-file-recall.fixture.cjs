const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { Readable } = require('node:stream')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
const source = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL)
assert.equal(process.env.MOBOCOM_LOCAL_STORE_FIXTURE, 'true')
assert.equal(database.pathname, '/mobocom')
assert(['postgres', 'mobocom-postgres'].includes(database.hostname))
const db = new PrismaClient()
const fixture = path.resolve('var/professional/file-recall.private.json')
const baseURL = 'http://localhost:3000'
process.chdir('/app')
const load = source({ '@/platform/database/prisma': { db } })
const files = load('src/modules/media/server/private-files.ts')
const { notifyCatalogFileRecalls } = load('src/modules/store/server/file-recall.ts')

async function main() {
  const command = process.argv[2]
  if (command) {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    if (command === 'notify') {
      // Scope the worker in this fixture through the connected native check instead of processing owner rows.
      assert.equal(await db.orderProductFileAccess.count({ where: { file: { recalledAt: { not: null } }, recallProcessedAt: null, orderId: { not: f.orderId } } }), 0)
      await notifyCatalogFileRecalls(async () => {})
      const notice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-file-recall:catalog:${f.catalogId}:${f.orderId}` } })
      assert.equal(notice.userId, f.buyerId)
      assert.equal(await db.orderEvent.count({ where: { orderId: f.orderId, status: 'DELIVERY_FILE_RECALLED' } }), 2)
      return
    }
    assert.equal(command, 'restore')
    const keys = await db.$transaction(async tx => {
      const catalog = await tx.productFile.findUniqueOrThrow({ where: { id: f.catalogId }, select: { productId: true, storageKey: true } })
      const manual = await tx.orderDeliveryFile.findUniqueOrThrow({ where: { id: f.manualId }, select: { orderId: true, storageKey: true } })
      assert.equal(catalog.productId, f.productId)
      assert.equal(manual.orderId, f.orderId)
      await tx.auditLog.deleteMany({ where: { actorUserId: f.staffId } })
      await tx.userNotification.deleteMany({ where: { userId: { in: [f.staffId, f.buyerId] } } })
      await tx.invoice.deleteMany({ where: { orderId: f.orderId } })
      await tx.order.delete({ where: { id: f.orderId } })
      await tx.productFile.delete({ where: { id: f.catalogId } })
      await tx.product.deleteMany({ where: { id: { in: [f.productId, f.manualProductId] }, slug: { startsWith: 'file-recall-ui-' } } })
      await tx.user.deleteMany({ where: { id: { in: [f.staffId, f.buyerId] }, email: { endsWith: '@example.invalid' } } })
      return [catalog.storageKey, manual.storageKey]
    })
    for (const key of keys) await files.discardPrivateFile(key)
    return
  }
  const slug = 'file-recall-ui-' + randomUUID()
  await fs.mkdir(path.dirname(fixture), { recursive: true })
  const makeBlob = () => files.writePrivateFile(Readable.from([Buffer.from('Synthetic recall fixture')]), { maxBytes: 64 })
  const catalogBlob = await makeBlob()
  let manualBlob
  try {
    manualBlob = await makeBlob()
    await db.$transaction(async tx => {
      const actor = (suffix, role) => tx.user.create({ data: {
        email: `${slug}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی', role, status: 'ACTIVE',
        totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
        profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
      } })
      const staff = await actor('staff', 'ADMIN'), buyer = await actor('buyer', 'CUSTOMER')
      const createProduct = (suffix, mode) => tx.product.create({ data: {
        name: 'فایل آزمایشی ' + suffix, slug: `${slug}-${mode}`, kind: 'VIRTUAL', digitalMode: mode,
        active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT',
      } })
      const product = await createProduct('فروشی', 'FILES'), manualProduct = await createProduct('تحویل دستی', 'MANUAL')
      const order = await tx.order.create({
        data: {
          status: 'PAID', userId: buyer.id, assigneeId: staff.id, productId: product.id, currency: 'IRT', totalAmount: 5000, totalMinor: 5000n,
          productDelivery: { create: { status: 'DELIVERED', deliveredAt: new Date() } },
          invoice: { create: { userId: buyer.id, kind: 'BILLING', number: slug, status: 'PAID', paidAt: new Date(), total: 5000, totalMinor: 5000n, currency: 'IRT' } },
          lines: { create: [product, manualProduct].map((item, line) => ({
            line, productId: item.id, kind: 'VIRTUAL', name: item.name, deliveryMode: item.digitalMode,
            quantity: 1, unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT',
          })) },
        }, include: { lines: { orderBy: { line: 'asc' }, select: { id: true } } },
      })
      const lineId = order.lines[1].id
      await tx.orderLineDelivery.create({ data: { orderId: order.id, lineId, completionKey: randomUUID(), completionHash: 'synthetic-only' } })
      const catalog = await tx.productFile.create({ data: { productId: product.id, ...catalogBlob, label: 'نسخهٔ آزمایشی فروشگاه', filename: 'catalog-recall.bin' } })
      const manual = await tx.orderDeliveryFile.create({ data: { orderId: order.id, lineId, ...manualBlob, label: 'پیوست آزمایشی سفارش', filename: 'order-recall.bin' } })
      const cookies = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
        secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
      }) }]
      await fs.writeFile(fixture, JSON.stringify({
        baseURL, staff: await cookies(staff), buyer: await cookies(buyer), staffId: staff.id, buyerId: buyer.id,
        productId: product.id, manualProductId: manualProduct.id, orderId: order.id, catalogId: catalog.id, manualId: manual.id,
      }), { mode: 0o600 })
    })
  } catch (problem) {
    await files.discardPrivateFile(catalogBlob.storageKey)
    if (manualBlob) await files.discardPrivateFile(manualBlob.storageKey)
    throw problem
  }
  console.log('Synthetic recalled-file fixture ready')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
