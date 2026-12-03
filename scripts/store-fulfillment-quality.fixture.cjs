const fs = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const baseURL = 'http://localhost:3128'
const stamp = `quality-ui-${randomUUID()}`
const fixturePath = 'var/professional/quality.private.json'
const accounts = ['حساب ۱', 'حساب ۲', 'حساب ۳']

async function seed() {
  const fixture = { baseURL, accounts }
  for (const [name, role] of [['buyer', 'CUSTOMER'], ['admin', 'ADMIN']]) {
    const user = await db.user.create({ data: {
      email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', name: `آزمایش ${name}`, role, status: 'ACTIVE',
      profileData: JSON.stringify({ firstName: 'آزمایش', lastName: 'ارزیابی' }),
      smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
    } })
    fixture[name + 'Id'] = user.id
    fixture[name + 'Cookies'] = [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role, email: user.email, authAt: Date.now() },
    }) }]
  }
  const product = await db.product.create({ data: {
    name: 'خدمت آزمایشی اشتراک', slug: stamp, kind: 'VIRTUAL', digitalMode: 'MANUAL', currency: 'IRT',
    price: 2500, priceMinor: 2500n, stock: -1, active: true, approval: 'APPROVED',
  } })
  const order = await db.order.create({ data: {
    userId: fixture.buyerId, productId: product.id, status: 'PAID', totalAmount: 7500, totalMinor: 7500n, currency: 'IRT',
    productDelivery: { create: { status: 'PENDING' } },
    invoice: { create: { number: stamp, userId: fixture.buyerId, status: 'PAID', total: 7500, totalMinor: 7500n, currency: 'IRT', kind: 'BILLING', paidAt: new Date() } },
    lines: { create: accounts.map((accountLabel, line) => ({
      line, productId: product.id, variantName: 'طرح یک‌ماهه', accountLabel, accountKey: randomUUID(), name: product.name, kind: 'VIRTUAL', deliveryMode: 'MANUAL',
      unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT',
    })) },
  }, include: { lines: { orderBy: { line: 'asc' } } } })
  await Promise.all(order.lines.slice(0, 2).map(line => db.orderLineDelivery.create({ data: {
    orderId: order.id, lineId: line.id, completionKey: randomUUID(), completionHash: 'synthetic-only', deliveredBy: fixture.adminId,
  } })))
  fixture.orderId = order.id
  fixture.lineIds = order.lines.map(line => line.id)
  fs.mkdirSync('var/professional', { recursive: true })
  fs.writeFileSync(fixturePath, JSON.stringify(fixture), { mode: 0o600 })
  console.log('Synthetic quality fixture ready')
}

async function verify() {
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'))
  const order = await db.order.findUniqueOrThrow({ where: { id: fixture.orderId, userId: fixture.buyerId }, include: { invoice: true, productDelivery: true } })
  assert.equal(order.status, 'PAID')
  assert.equal(order.invoice?.status, 'PAID')
  assert.equal(order.totalMinor, 7500n)
  assert.equal(order.productDelivery?.status, 'PENDING')
  const rows = await db.orderLineQualityEvaluation.findMany({ where: { line: { orderId: order.id } }, orderBy: { lineId: 'asc' } })
  assert.deepEqual(rows.map(row => [row.lineId, row.userId, row.rating]), [
    [fixture.lineIds[0], fixture.buyerId, 4], [fixture.lineIds[1], fixture.buyerId, 2],
  ])
  assert.equal(await db.orderLineDelivery.count({ where: { orderId: order.id } }), 2)
  console.log('Browser DB proof: two independent evaluations persisted; invoice and fulfillment unchanged')
}

(process.argv[2] === 'verify' ? verify() : seed())
  .catch(error => { console.error(error.message); process.exitCode = 1 })
  .finally(() => db.$disconnect())
