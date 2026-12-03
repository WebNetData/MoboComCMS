const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const fixture = 'var/professional/input-readiness.private.json'

async function main() {
  if (process.argv[2] === 'verify') {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    const row = await db.storeInputReadiness.findUniqueOrThrow({ where: { orderId: f.orderId }, include: { order: { include: { invoice: true, productDelivery: true } } } })
    assert(row.withdrawnAt)
    assert.equal(row.order.invoice.status, 'PAID')
    assert.equal(row.order.productDelivery.status, 'PENDING')
    assert.equal(await db.orderSecureRequest.count({ where: { orderId: f.orderId } }), 0)
    const notice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: 'store:input-ready:' + row.revision } })
    assert.equal(notice.userId, f.adminId)
    assert.equal(notice.deliveryChannels, '-')
    assert(notice.expiresAt <= new Date())
    console.log('Verified withdrawn browser window, one inbox notice and untouched delivery')
    return
  }
  const f = JSON.parse(await fs.readFile('var/professional/quality.private.json', 'utf8'))
  assert.equal(f.baseURL, 'http://localhost:3128')
  const slug = 'ready-ui-' + randomUUID()
  const product = await db.product.create({ data: {
    name: 'خدمت آزمایشی ورود', slug, kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 2500, priceMinor: 2500n,
  } })
  const order = await db.order.create({ data: {
    status: 'PAID', userId: f.buyerId, assigneeId: f.adminId, currency: 'IRT', totalAmount: 2500, totalMinor: 2500n, productId: product.id,
    productDelivery: { create: {} },
    invoice: { create: { userId: f.buyerId, kind: 'BILLING', number: slug, status: 'PAID', paidAt: new Date(), total: 2500, totalMinor: 2500n, currency: 'IRT' } },
  } })
  await db.orderLine.create({ data: {
    line: 0, orderId: order.id, productId: order.productId, name: 'خدمت آزمایشی ورود', kind: 'VIRTUAL', deliveryMode: 'MANUAL',
    quantity: 1, unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT',
  } })
  await fs.writeFile(fixture, JSON.stringify({
    baseURL: f.baseURL, buyerCookies: f.buyerCookies, adminCookies: f.adminCookies,
    adminId: f.adminId, orderId: order.id,
  }), { mode: 0o600 })
  console.log('Synthetic readiness fixture ready')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
