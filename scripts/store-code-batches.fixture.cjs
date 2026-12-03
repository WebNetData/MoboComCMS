const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
const load = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL)
assert(/^\/mobocom_pay_test_/.test(database.pathname) ||
  process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname))
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const { encryptDigitalDelivery, digitalFingerprint } = load({})('src/modules/catalog/server/digital-delivery.ts')
const fixture = 'var/professional/code-batch.private.json'
const baseURL = 'http://localhost:3000'

async function main() {
  const command = process.argv[2]
  if (command) {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    try {
      if (command === 'verify-and-restore') {
        const batch = await db.storeCodeBatch.findUniqueOrThrow({ where: { id: f.batchId } })
        assert.equal(batch.recallReason, 'INVALID')
        const event = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-code-recall:${f.batchId}:${f.orderId}` } })
        assert.equal(event.userId, f.buyerId)
        const codes = await db.productDigitalCode.findMany({ where: { orderId: f.orderId }, orderBy: { id: 'asc' } })
        assert(codes[0].returnedAt && codes[0].recalledAt)
        assert.equal(codes[1].recalledAt, null)
        assert.equal(codes[1].returnedAt, null)
        assert.equal((await db.invoice.findUniqueOrThrow({ where: { orderId: f.orderId } })).status, 'PAID')
        console.log('Verified recalled key, replacement and buyer inbox with unchanged paid invoice')
      } else assert.equal(command, 'restore')
    } finally {
      await db.$transaction(async tx => {
        await tx.auditLog.deleteMany({ where: { actorUserId: { in: [f.staffId, f.buyerId] } } })
        await tx.userNotification.deleteMany({ where: { userId: { in: [f.staffId, f.buyerId] } } })
        await tx.productDigitalCode.deleteMany({ where: { productId: f.productId } })
        await tx.storeCodeBatch.deleteMany({ where: { productId: f.productId } })
        await tx.invoice.deleteMany({ where: { orderId: f.orderId } })
        await tx.order.delete({ where: { id: f.orderId } })
        await tx.product.delete({ where: { id: f.productId } })
        await tx.user.deleteMany({ where: { id: { in: [f.staffId, f.buyerId] } } })
      })
    }
    return
  }
  const slug = 'code-recall-ui-' + randomUUID()
  await fs.mkdir('var/professional', { recursive: true })
  await db.$transaction(async tx => {
    const actor = (suffix, role) => tx.user.create({ data: {
      email: `${slug}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی', role, status: 'ACTIVE',
      totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
    } })
    const staff = await actor('staff', 'ADMIN')
    const buyer = await actor('buyer', 'CUSTOMER')
    const product = await tx.product.create({ data: {
      name: 'لایسنس فراخوان آزمایشی', slug, kind: 'VIRTUAL', digitalMode: 'CODES', active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, stock: 2,
    } })
    const order = await tx.order.create({ data: {
      status: 'PAID', userId: buyer.id, productId: product.id, currency: 'IRT', totalAmount: 2500, totalMinor: 2500n,
      productDelivery: { create: { status: 'DELIVERED', deliveredAt: new Date(), digitalDelivery: encryptDigitalDelivery('SYNTHETIC-OLD-CODE') } },
      invoice: { create: { userId: buyer.id, kind: 'BILLING', number: slug, status: 'PAID', paidAt: new Date(), total: 2500, totalMinor: 2500n, currency: 'IRT' } },
      lines: { create: { line: 0, name: product.name, productId: product.id, kind: 'VIRTUAL', deliveryMode: 'CODES', unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' } },
    } })
    const batch = await tx.storeCodeBatch.create({ data: { productId: product.id } })
    const replacement = await tx.storeCodeBatch.create({ data: { productId: product.id } })
    await tx.productDigitalCode.createMany({ data: [
      ['SYNTHETIC-OLD-CODE', batch.id, order.id], ['SYNTHETIC-SHELF-CODE', batch.id, null], ['SYNTHETIC-NEW-CODE', replacement.id, null],
    ].map(([value, batchId, orderId]) => ({ productId: product.id, batchId, orderId, orderLine: orderId ? 0 : null,
      deliveredAt: orderId ? new Date() : null, secret: encryptDigitalDelivery(value), fingerprint: digitalFingerprint(value) })) })
    const cookies = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
    }) }]
    await fs.writeFile(fixture, JSON.stringify({
      baseURL, staff: await cookies(staff), buyer: await cookies(buyer), staffId: staff.id, buyerId: buyer.id,
      productId: product.id, batchId: batch.id, orderId: order.id,
    }), { mode: 0o600 })
  })
  console.log('Synthetic recalled-code fixture ready')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
