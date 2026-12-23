const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const sourceLoader = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
const db = new PrismaClient()
const stamp = 'net-sales-' + Date.now()
const day = '2098-06-22'
const yesterday = '2098-06-21'
const lastWeek = '2098-06-15'
const at = (date, time) => new Date(`${date}T${time}+03:30`)
const now = at(day, '11:40:00')
const dbGuard = { '@/platform/database/prisma': { db } }
const { dashboardPerformance } = sourceLoader(dbGuard)('src/modules/analytics/server/dashboard-performance.ts')
const invoices = []
const orders = []
const refunds = []
let product
let user

async function book(date, source, amountMinor, {
  currency = 'IRT', time = '10:10:00', status = 'PAID', store = true,
} = {}) {
  const order = await db.order.create({ data: {
    userId: user.id, createdById: user.id, saleSource: source, status, currency,
    productId: store ? product.id : null, totalMinor: amountMinor, totalAmount: Number(amountMinor),
  } })
  orders.push(order.id)
  const invoice = await db.invoice.create({ data: {
    number: stamp + '-' + order.id, userId: user.id, orderId: order.id, saleSource: source,
    productId: store ? product.id : null, subtotalMinor: amountMinor, totalMinor: amountMinor,
    status, currency, paidAt: at(date, time),
  } })
  invoices.push(invoice.id)
  return invoice
}

async function refund(invoice, amountMinor, createdAt) {
  const payment = await db.payment.create({ data: {
    orderId: invoice.orderId, invoiceId: invoice.id, userId: user.id, provider: 'WALLET',
    eventKey: `store-adjustment:fixture:${invoice.id}:${refunds.length}`,
    currency: invoice.currency, status: 'REFUNDED', amountMinor: -amountMinor, createdAt,
  } })
  refunds.push(payment.id)
}

async function main() {
  user = await db.user.create({ data: { email: stamp + '@example.invalid', passwordHash: 'fixture-only' } })
  product = await db.product.create({ data: { slug: stamp, name: stamp, price: 1000, priceMinor: 1000n, currency: 'IRT' } })
  const base = await dashboardPerformance(now, true)
  assert.deepEqual(base.breakdowns.yesterday.netStoreSales, [])
  assert.deepEqual(base.breakdowns.lastWeek.netStoreSales, [])
  const exact = 9007199254740993n
  await book(yesterday, 'ONLINE', exact + 400n, { time: '00:00:00' })
  await book(yesterday, 'COUNTER', 100n)
  await book(yesterday, 'ONLINE', 100n, { currency: 'USD' })
  await book(lastWeek, 'ONLINE', exact + 500n)
  await book(lastWeek, 'COUNTER', 150n)
  const online = await book(day, 'ONLINE', exact + 200n)
  await refund(online, 130n, at(day, '11:30:00'))
  await refund(online, 20n, at(day, '11:50:00'))
  const refunded = await book(day, 'ONLINE', 120n, { status: 'REFUNDED' })
  await refund(refunded, 40n, at(day, '10:25:00'))
  await book(day, 'ONLINE', 20n)
  await book(day, 'COUNTER', 110n)
  await book(day, 'ONLINE', 120n, { currency: 'USD' })
  await book(day, 'ONLINE', 30000n, { time: '11:00:00' })
  await book(day, 'ONLINE', 40000n, { store: false })

  const report = await dashboardPerformance(now, true)
  assert.ok(report.today.paidInvoices > report.yesterday.paidInvoices, 'count may rise as value falls')
  assert.deepEqual(report.breakdowns.yesterday.invoiceChannels, [])
  assert.deepEqual(report.breakdowns.yesterday.netStoreSales, [{
    currency: 'IRT', todayMinor: (exact + 200n).toString(), previousMinor: (exact + 500n).toString(), changeMinor: '-300',
    declines: [{ source: 'ONLINE', todayMinor: (exact + 90n).toString(), previousMinor: (exact + 400n).toString(), changeMinor: '-310' }],
  }, {
    currency: 'USD', todayMinor: '120', previousMinor: '100', changeMinor: '20', declines: [],
  }])
  assert.deepEqual(report.breakdowns.lastWeek.netStoreSales.map(row => [row.currency, row.changeMinor, row.declines.map(source => source.source)]),
    [['IRT', '-450', ['ONLINE', 'COUNTER']], ['USD', '120', []]])
  const hidden = await dashboardPerformance(now)
  assert.equal(Object.hasOwn(hidden.breakdowns.yesterday, 'netStoreSales'), false)
  assert.equal(Object.hasOwn(hidden.breakdowns.lastWeek, 'netStoreSales'), false)
  const midnight = await dashboardPerformance(at(day, '00:59:59'), true)
  assert.equal(Object.hasOwn(midnight.breakdowns.yesterday, 'netStoreSales'), false)
  console.log('Admin net sales: currency, exact amounts, partial/full refunds, future reversals, Tehran bounds, channel and count separation passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.payment.deleteMany({ where: { id: { in: refunds } } })
    await db.invoice.deleteMany({ where: { id: { in: invoices } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    if (product) await db.product.delete({ where: { id: product.id } })
    if (user) await db.user.delete({ where: { id: user.id } })
  } finally { await db.$disconnect() }
})
