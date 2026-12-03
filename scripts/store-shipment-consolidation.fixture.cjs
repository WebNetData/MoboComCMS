const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
const source = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL)
assert(/^\/mobocom_pay_test_/.test(database.pathname) ||
  process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname))
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({ '@/platform/database/prisma': { db } })
const { recordCounterPacking } = load('src/modules/store/server/packing.ts')
const file = 'var/professional/shipment-consolidation.private.json'
const baseURL = 'http://localhost:3000'
const key = 'shipping.carriers.v1'
const price = 12000

async function main() {
  const command = process.argv[2]
  if (command) {
    const f = JSON.parse(await fs.readFile(file, 'utf8'))
    assert.equal(f.baseURL, baseURL)
    if (command === 'verify') {
      const live = await db.shipmentConsolidation.findFirstOrThrow({ where: { buyerId: f.buyerId, state: 'ISSUED' }, include: { members: true, shipment: true } })
      assert.deepEqual(live.members.map(row => row.orderId).sort((a, b) => a - b), f.orderIds)
      assert.equal(live.shipment.trackingCode, f.code)
      assert.equal(live.shipment.status, 'PICKED_UP')
      assert.equal(await db.shipment.count({ where: { orderId: { in: f.orderIds } } }), 1)
      const orders = await db.order.findMany({ where: { id: { in: f.orderIds } }, include: { invoice: true, productDelivery: true } })
      assert(orders.every(row => row.totalMinor === BigInt(price) && row.invoice.totalMinor === row.totalMinor && row.invoice.status === 'PAID' && row.productDelivery.status === 'SHIPPED'))
      console.log('Both synthetic orders share one handed-off waybill and retain their original paid amounts')
      return
    }
    assert.equal(command, 'restore')
    await db.$transaction(async tx => {
      const ids = [f.buyerId, f.managerId]
      await tx.shipmentConsolidation.deleteMany({ where: { buyerId: f.buyerId } })
      await tx.shipmentEvent.deleteMany({ where: { shipment: { orderId: { in: f.orderIds } } } })
      await tx.auditLog.deleteMany({ where: { actorUserId: { in: ids } } })
      await tx.userNotification.deleteMany({ where: { userId: { in: ids } } })
      await tx.invoice.deleteMany({ where: { orderId: { in: f.orderIds } } })
      await tx.order.deleteMany({ where: { id: { in: f.orderIds } } })
      await tx.product.delete({ where: { id: f.productId } })
      await tx.user.deleteMany({ where: { id: { in: ids } } })
      if (f.temporaryCarrierSettings) {
        const restored = await tx.setting.deleteMany({ where: { key, value: f.temporaryCarrierSettings } })
        assert.equal(restored.count, 1, 'scoped synthetic carrier settings were not superseded')
      }
    })
    await fs.unlink(file)
    console.log('Synthetic consolidated orders and temporary carrier configuration removed')
    return
  }
  const stamp = 'consolidation-browser-' + randomUUID()
  await fs.mkdir('var/professional', { recursive: true })
  await db.$transaction(async tx => {
    const settings = await tx.setting.findUnique({ where: { key } })
    const temporaryCarrierSettings = settings ? null : JSON.stringify({ enabled: true, fixture: stamp })
    if (temporaryCarrierSettings) await tx.setting.create({ data: { key, value: temporaryCarrierSettings } })
    const actor = (suffix, role) => tx.user.create({ data: {
      email: `${stamp}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی', role,
      totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
    } })
    const manager = await actor('manager', 'ADMIN')
    const buyer = await actor('buyer', 'CUSTOMER')
    const product = await tx.product.create({ data: {
      slug: stamp, name: 'کالای ارسال مشترک آزمایشی', kind: 'PHYSICAL', price: 10000, priceMinor: 10000n, weightGrams: 500,
    } })
    const address = {
      country: 'ایران', province: 'مازندران', city: 'قائم‌شهر', address: 'بلوار کارگر، ساختمان آزمایشی، پلاک ۱',
      phone: '989120000000', postalCode: '4761345678', recipient: 'گیرنده آزمایشی',
    }
    const orderIds = []
    for (const suffix of ['A', 'B']) {
      const saved = await tx.order.create({ data: {
        productId: product.id, userId: buyer.id, status: 'PAID', totalAmount: price, totalMinor: BigInt(price), currency: 'IRT',
        meta: JSON.stringify({ shippingMinor: '2000', shipping: { carrierId: 'post-pishtaz', carrierName: 'پست پیشتاز', paymentMode: 'PREPAID' }, shippingAddress: address }),
        productDelivery: { create: { address: JSON.stringify(address) } },
        invoice: { create: { userId: buyer.id, kind: 'BILLING', number: stamp + suffix, status: 'PAID', paidAt: new Date(), total: price, totalMinor: BigInt(price) } },
        lines: { create: { line: 0, productId: product.id, name: product.name, kind: 'PHYSICAL', unitPriceMinor: 10000n, listPriceMinor: 10000n, totalMinor: 10000n } },
      } })
      orderIds.push(saved.id)
      await recordCounterPacking(tx, saved.id, manager.id, true)
    }
    const session = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
    }) }]
    await fs.writeFile(file, JSON.stringify({
      baseURL, orderIds, productId: product.id, managerId: manager.id, buyerId: buyer.id, temporaryCarrierSettings, code: 'SYN-CONSOLIDATED-PARCEL',
      manager: await session(manager), buyer: await session(buyer),
    }), { mode: 0o600 })
  })
  console.log('Synthetic same-buyer orders ready for consolidation')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
