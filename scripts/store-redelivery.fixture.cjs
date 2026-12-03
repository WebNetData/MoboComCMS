const fs = require('node:fs/promises')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
const database = new URL(process.env.DATABASE_URL)
assert(process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname))
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const path = 'var/professional/redelivery.private.json'
const baseURL = 'http://localhost:3000'

async function main() {
  if (process.argv[2] === 'verify-and-restore') {
    const f = JSON.parse(await fs.readFile(path, 'utf8'))
    try {
      const row = await db.shipment.findUniqueOrThrow({ where: { id: f.shipmentId }, include: { events: { orderBy: { id: 'asc' } }, order: { include: { invoice: true, productDelivery: true } } } })
      assert.deepEqual(row.events.map(event => event.status), ['DELIVERY_FAILED','REDELIVERY_SCHEDULED'])
      assert.equal(row.events[1].retryDay, f.retryDay)
      assert.equal(row.order.invoice.status, 'PAID')
      assert.equal(row.order.productDelivery.status, 'SHIPPED')
      assert.equal(row.feeMinor, 500n)
      console.log('Verified exact attempt history and original shipping fee and invoice')
    } finally {
      await db.$transaction(async tx => {
        await tx.userNotification.deleteMany({ where: { userId: f.buyerId } })
        await tx.auditLog.deleteMany({ where: { actorUserId: f.adminId } })
        await tx.shipmentEvent.deleteMany({ where: { shipmentId: f.shipmentId } })
        await tx.invoice.deleteMany({ where: { orderId: f.orderId } })
        await tx.order.delete({ where: { id: f.orderId } })
        await tx.product.delete({ where: { id: f.productId } })
        await tx.user.deleteMany({ where: { id: { in: [f.buyerId, f.adminId] } } })
      })
    }
    return
  }
  const stamp = 'redelivery-ui-' + randomUUID()
  const f = { baseURL, retryDay: new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10) }
  for (const [name, role] of [['buyer', 'CUSTOMER'], ['admin', 'ADMIN']]) {
    const actor = await db.user.create({ data: {
      email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی', status: 'ACTIVE', role,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
      smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
    } })
    f[name + 'Id'] = actor.id
    f[name + 'Cookies'] = [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(actor.id), sub: String(actor.id), role, email: actor.email, authAt: Date.now() },
    }) }]
  }
  const product = await db.product.create({ data: { name: 'کالای آزمایشی مراجعه دوباره', slug: stamp, kind: 'PHYSICAL', price: 2500, priceMinor: 2500n, currency: 'IRT' } })
  const order = await db.order.create({ data: {
    userId: f.buyerId, productId: product.id, status: 'PAID', totalAmount: 3000, totalMinor: 3000n, currency: 'IRT',
    invoice: { create: { userId: f.buyerId, kind: 'BILLING', number: stamp, status: 'PAID', paidAt: new Date(), total: 3000, totalMinor: 3000n, currency: 'IRT' } },
    productDelivery: { create: { status: 'SHIPPED' } },
    lines: { create: { productId: product.id, name: product.name, kind: 'PHYSICAL', deliveryMode: 'PHYSICAL', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' } },
  } })
  const row = await db.shipment.create({ data: {
    orderId: order.id, waybill: 'RD-' + stamp.slice(-24).toUpperCase(), carrier: 'post-pishtaz', carrierName: 'پست آزمایشی', status: 'OUT_FOR_DELIVERY', feeMinor: 500n, parcels: 1,
    packages: { create: { position: 1, carrier: 'post-pishtaz', carrierName: 'پست آزمایشی', status: 'OUT_FOR_DELIVERY', trackingCode: 'QA-' + stamp.slice(-10).toUpperCase() } },
  } })
  await fs.mkdir('var/professional', { recursive: true })
  await fs.writeFile(path, JSON.stringify({ ...f, orderId: order.id, productId: product.id, shipmentId: row.id, waybill: row.waybill }), { mode: 0o600 })
  console.log('Synthetic redelivery fixture ready on main port 3000')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
