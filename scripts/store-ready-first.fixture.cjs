const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
const load = require('./connected-source-loader.cjs')({})

const database = new URL(process.env.DATABASE_URL)
assert(process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname))
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const { DEFAULT_CARRIER_SETTINGS } = load('src/modules/shipping/domain/carriers.ts')
const file = 'var/professional/ready-first.private.json'
const baseURL = 'http://localhost:3000'
const key = 'shipping.carriers.v1'

async function main() {
  const command = process.argv[2]
  if (command) {
    const f = JSON.parse(await fs.readFile(file, 'utf8'))
    assert.equal(f.baseURL, baseURL)
    if (command === 'verify') {
      const orders = await db.order.findMany({ where: { userId: f.buyerId }, include: { invoice: true, productDelivery: true, shipment: { include: { packages: { orderBy: { position: 'asc' } } } } } })
      assert.equal(orders.length, 1)
      const [row] = orders
      assert.equal(row.status, 'PAID')
      assert.equal(row.invoice.status, 'PAID')
      assert.equal(row.totalMinor, 14000n)
      assert.equal(row.invoice.totalMinor, row.totalMinor)
      assert.equal(row.invoice.walletAppliedMinor, row.totalMinor)
      assert.deepEqual(JSON.parse(row.meta).physicalDispatch.groups.map(group => group.lines), [[0], [1]])
      assert.equal(await db.walletTx.count({ where: { orderId: row.id, type: 'PURCHASE' } }), 1)
      assert.deepEqual(row.shipment.packages.map(row => row.status), ['DELIVERED', 'READY'])
      assert.equal(row.productDelivery.status, 'PROCESSING')
      console.log('Confirmed paid checkout, exact parcel attribution and first handoff')
      return
    }
    assert.equal(command, 'restore')
    await db.$transaction(async tx => {
      const ids = [f.buyerId, f.managerId]
      const orders = (await tx.order.findMany({ where: { userId: f.buyerId }, select: { id: true } })).map(row => row.id)
      await tx.shipmentEvent.deleteMany({ where: { shipment: { orderId: { in: orders } } } })
      await tx.auditLog.deleteMany({ where: { actorUserId: { in: ids } } })
      await tx.userNotification.deleteMany({ where: { userId: { in: ids } } })
      for (const model of ['fulfillmentJob', 'walletTx', 'payment', 'invoice', 'inventoryReservation', 'deliveryBooking']) {
        await tx[model].deleteMany({ where: { orderId: { in: orders } } })
      }
      await tx.order.deleteMany({ where: { id: { in: orders } } })
      await tx.cart.deleteMany({ where: { userId: f.buyerId } })
      await tx.userAddress.deleteMany({ where: { userId: f.buyerId } })
      await tx.walletAccount.deleteMany({ where: { userId: f.buyerId } })
      await tx.stockMovement.deleteMany({ where: { locationId: f.locationId } })
      await tx.locationStock.deleteMany({ where: { locationId: f.locationId } })
      await tx.stockLocation.delete({ where: { id: f.locationId } })
      await tx.product.deleteMany({ where: { id: { in: f.productIds } } })
      await tx.user.deleteMany({ where: { id: { in: ids } } })
      const restored = await (f.originalCarriers === null
        ? tx.setting.deleteMany({ where: { key, value: f.temporaryCarriers } })
        : tx.setting.updateMany({ where: { key, value: f.temporaryCarriers }, data: { value: f.originalCarriers } }))
      assert.equal(restored.count, 1)
    })
    await fs.unlink(file)
    console.log('Removed synthetic checkout, shipment and carrier settings')
    return
  }
  const stamp = 'ready-first-ui-' + randomUUID()
  await fs.mkdir('var/professional', { recursive: true })
  await db.$transaction(async tx => {
    const originals = await tx.setting.findUnique({ where: { key } })
    const carrier = { ...DEFAULT_CARRIER_SETTINGS.carriers[0], enabled: true, pricing: 'flat', flatRial: 10000 }
    const temporaryCarriers = JSON.stringify({ ...DEFAULT_CARRIER_SETTINGS, enabled: true, carriers: [carrier], fixture: stamp })
    await tx.setting.upsert({ where: { key }, create: { key, value: temporaryCarriers }, update: { value: temporaryCarriers } })
    const actor = (suffix, role) => tx.user.create({ data: {
      email: `${stamp}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی', role,
      totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
    } })
    const manager = await actor('manager', 'ADMIN')
    const buyer = await actor('buyer', 'CUSTOMER')
    await tx.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 500000n } })
    const location = await tx.stockLocation.create({ data: { name: stamp, sellsOnline: true } })
    const readyName = 'کالای آمادهٔ آزمایشی'
    const delayedName = 'کالای پیش‌سفارش آزمایشی'
    const productIds = []
    for (const [index, name] of [readyName, delayedName].entries()) {
      const product = await tx.product.create({ data: {
        slug: stamp + index, name, kind: 'PHYSICAL', currency: 'IRT', price: 6000, priceMinor: 6000n, weightGrams: 500, stock: 5, active: true, approval: 'APPROVED',
        purchaseInfo: index === 1 ? JSON.stringify({ preorder: {
          expectedOn: new Date(Date.now() + 8 * 86400_000).toISOString().slice(0, 10), delayPolicy: 'در صورت تأخیر فروشگاه به خریدار اطلاع می‌دهد.',
        } }) : '{}',
      } })
      productIds.push(product.id)
      await tx.locationStock.create({ data: { locationId: location.id, productId: product.id, itemKey: product.id + ':0', quantity: 5 } })
    }
    await tx.userAddress.create({ data: {
      userId: buyer.id, title: 'مقصد آزمایشی', recipient: 'گیرنده آزمایشی', mobile: '09120000000', province: 'مازندران',
      city: 'قائم‌شهر', address: 'نشانی ساختگی مخصوص آزمون', postalCode: '4761345678', isDefault: true,
    } })
    await tx.cart.create({ data: { userId: buyer.id, token: stamp, lines: { create: productIds.map(productId => ({ productId, quantity: 1 })) } } })
    const session = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
    }) }]
    await fs.writeFile(file, JSON.stringify({
      baseURL, buyerId: buyer.id, managerId: manager.id, productIds, locationId: location.id, readyName, delayedName,
      originalCarriers: originals?.value ?? null, temporaryCarriers, manager: await session(manager), buyer: await session(buyer),
    }), { mode: 0o600 })
  })
  console.log('Synthetic ready-first cart and wallet ready')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
