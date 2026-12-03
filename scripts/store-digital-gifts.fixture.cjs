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
const fixture = 'var/professional/digital-gift.private.json'
const baseURL = 'http://localhost:3000'
const code = 'SYNTHETIC-DEMO-GIFT-CODE'

async function main() {
  const command = process.argv[2]
  if (command) {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    assert.equal(f.baseURL, baseURL)
    const users = [f.buyerId, f.recipientId]
    const gifts = await db.storeDigitalGift.findMany({ where: { orderId: f.orderId } })
    if (command === 'release') {
      const active = gifts.find(item => !item.cancelledAt)
      assert.equal(active.recipientId, f.recipientId)
      assert(active.releaseAt > new Date())
      const releaseAt = new Date(Date.now() - 15000)
      await db.$transaction(async tx => {
        await tx.storeDigitalGift.update({ where: { id: active.id }, data: { releaseAt, createdAt: new Date(releaseAt.getTime() - 15000) } })
        await tx.backgroundJob.update({ where: { dedupeKey: `store-digital-gift:${active.id}` }, data: { runAt: releaseAt } })
      })
      const { notifyDigitalGift } = load({ '@/platform/database/prisma': { db } })('src/modules/store/server/digital-gifts.ts')
      assert.equal((await notifyDigitalGift(active.id)).notified, true)
      await fs.writeFile(fixture, JSON.stringify({ ...f, giftId: active.id }), { mode: 0o600 })
      console.log('Synthetic gift released and recipient Inbox event recorded')
      return
    }
    assert.equal(command, 'restore')
    await db.$transaction(async tx => {
      await tx.backgroundJob.deleteMany({ where: { dedupeKey: { in: gifts.map(gift => `store-digital-gift:${gift.id}`) } } })
      await tx.userNotification.deleteMany({ where: { userId: { in: users } } })
      await tx.productDigitalCode.deleteMany({ where: { productId: f.productId } })
      await tx.invoice.deleteMany({ where: { orderId: f.orderId } })
      await tx.order.delete({ where: { id: f.orderId } })
      await tx.product.delete({ where: { id: f.productId } })
      await tx.user.deleteMany({ where: { id: { in: users } } })
    })
    await fs.unlink(fixture)
    console.log('Synthetic digital gift and its local fixture removed')
    return
  }
  const slug = 'digital-gift-ui-' + randomUUID()
  const username = 'gift' + randomUUID().slice(0, 8)
  await fs.mkdir('var/professional', { recursive: true })
  await db.$transaction(async tx => {
    const actor = (suffix, name) => tx.user.create({ data: {
      email: `${slug}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name, role: 'CUSTOMER', status: 'ACTIVE',
      smsAlerts: false, emailAlerts: false, pushAlerts: false, profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
      ...(suffix === 'recipient' && { userProfile: { create: { username } } }),
    } })
    const buyer = await actor('buyer', 'خریدار نمونه')
    const recipient = await actor('recipient', 'گیرنده نمونه')
    const product = await tx.product.create({ data: {
      name: 'لایسنس هدیهٔ آزمایشی', slug, kind: 'VIRTUAL', digitalMode: 'CODES', active: true, approval: 'APPROVED', price: 789123, priceMinor: 789123n,
    } })
    const order = await tx.order.create({ data: {
      status: 'PAID', userId: buyer.id, productId: product.id, currency: 'IRT', totalAmount: 789123, totalMinor: 789123n,
      invoice: { create: { userId: buyer.id, kind: 'BILLING', number: slug, status: 'PAID', paidAt: new Date(), total: 789123, totalMinor: 789123n, currency: 'IRT' } },
      lines: { create: { line: 0, name: product.name, variantName: 'نسخهٔ نمونه', productId: product.id, kind: 'VIRTUAL',
        deliveryMode: 'CODES', purchaseInfo: JSON.stringify({ format: 'CODE' }), unitPriceMinor: 789123n, listPriceMinor: 789123n, totalMinor: 789123n, currency: 'IRT',
      } },
    } })
    await tx.productDigitalCode.create({ data: {
      productId: product.id, orderId: order.id, orderLine: 0, deliveredAt: new Date(),
      secret: encryptDigitalDelivery(code), fingerprint: digitalFingerprint(code),
    } })
    const cookies = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
    }) }]
    await fs.writeFile(fixture, JSON.stringify({
      baseURL, buyer: await cookies(buyer), recipient: await cookies(recipient), buyerId: buyer.id, recipientId: recipient.id,
      productId: product.id, orderId: order.id, username, code,
    }), { mode: 0o600 })
  })
  console.log('Synthetic digital gift fixture is ready')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
