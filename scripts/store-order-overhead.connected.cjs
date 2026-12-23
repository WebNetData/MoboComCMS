const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'fixture-overhead-' + randomUUID()
const orders = []
let moduleOn = true
let rateAllowed = true
let breakAudit = false
const runtime = db.$extends({ query: { auditLog: { create({ args, query }) {
  if (breakAudit) throw new Error('fixture audit failure')
  return query(args)
} } } })
const load = source({
  '@/platform/database/prisma': { db: runtime },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  '@/extensions/server/modules': { moduleGuard: async () => moduleOn ? null : new Response(null, { status: 404 }) },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: rateAllowed }) },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
})
const { PUT } = load('src/app/api/admin/store/orders/[id]/overhead/route.ts')
const { orderContributionReport } = load('src/modules/store/server/order-contribution.ts')
const { productMargins, productMarginCsv } = load('src/modules/store/server/sales-ledger-report.ts')
const { storePeriodProfit } = load('src/modules/store/server/period-profit.ts')
const expenses = load('src/modules/billing/server/http/admin/expenses/route.ts')
const base = 'http://localhost'
function write(user, orderId, patch = {}, origin = base) {
  return PUT(new NextRequest(`${base}/api/admin/store/orders/${orderId}/overhead`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(user ? { 'x-fixture-account': String(user.id) } : {}), ...(origin ? { origin } : {}) },
    body: JSON.stringify({ actorId: user?.id, currency: 'IRT', expectedVersion: 0, packaging: '35', handling: '15', other: '0', note: 'Fixture invoice', ...patch }),
  }), { params: Promise.resolve({ id: String(orderId) }) })
}

async function createSale(user, product, suffix, { status = 'PAID', currency = 'IRT', goods = 200n, tax = 100n } = {}) {
  const total = currency === 'USD' ? 12 : 1200
  const row = await db.order.create({ data: {
    userId: user.id, productId: product.id, status: status === 'UNPAID' ? 'PENDING' : status, currency, totalAmount: total, totalMinor: 1200n,
    invoice: { create: { userId: user.id, kind: 'BILLING', number: stamp + suffix, status, paidAt: status === 'PAID' ? new Date(Date.now() - 60_000) : null, total, totalMinor: 1200n, currency, discountMinor: 20n, taxMinor: tax, walletAppliedMinor: 1200n } },
    lines: { create: { productId: product.id, name: 'Fixture', kind: 'VIRTUAL', quantity: 2, totalMinor: 1200n, unitPriceMinor: 600n, unitCostMinor: goods, currency } },
  } })
  orders.push(row.id)
  return row.id
}

async function main() {
  const managerRole = await db.role.create({ data: { name: stamp + '-manager', permissions: 'orders.manage' } })
  const cashierRole = await db.role.create({ data: { name: stamp + '-cashier', permissions: 'instore.sell' } })
  const [manager, cashier] = await Promise.all([managerRole, cashierRole].map(role => db.user.create({
    data: { email: `${role.name}@example.invalid`, passwordHash: 'fixture', role: 'ADMIN', roleId: role.id },
  })))
  const product = await db.product.create({ data: { name: stamp, slug: stamp, kind: 'VIRTUAL' } })
  const order = await createSale(manager, product, '-paid')
  const unpaid = await createSale(manager, product, '-unpaid', { status: 'UNPAID' })
  const usd = await createSale(manager, product, '-usd', { currency: 'USD' })
  const unknown = await createSale(manager, product, '-unknown', { goods: null })
  const report = async (id, now) => (await orderContributionReport(30, 1, id, now)).rows[0]
  const original = await report(order)
  assert.equal(original.contribution, '700')
  assert.equal(original.overhead, null)
  assert.equal(original.marginAfterOverhead, null)
  const past = new Date(Date.now() - 100)
  assert.equal((await write(null, order)).status, 403)
  assert.equal((await write(cashier, order)).status, 403)
  assert.equal((await write(manager, order, {}, null)).status, 403)
  assert.equal((await write(manager, order, {}, 'https://foreign.invalid')).status, 403)
  assert.equal((await write(manager, order, { actorId: cashier.id })).status, 409)
  assert.equal((await write(manager, unpaid)).status, 404)
  assert.equal((await write(manager, usd)).status, 409)
  assert.equal((await write(manager, usd, { currency: 'USD', packaging: '1.001' })).status, 422)
  assert.equal((await write(manager, order, { packaging: 0 })).status, 422)
  moduleOn = false
  assert.equal((await write(manager, order)).status, 404)
  moduleOn = true
  rateAllowed = false
  assert.equal((await write(manager, order)).status, 429)
  rateAllowed = true
  breakAudit = true
  await assert.rejects(write(manager, order), /fixture audit failure/)
  assert.equal(await db.storeOrderOverhead.count({ where: { orderId: order } }), 0)
  breakAudit = false
  const first = await write(manager, order)
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), 'private, no-store')
  assert.equal((await first.json()).version, 1)
  assert.equal((await write(manager, order)).status, 200)
  assert.equal((await report(order)).marginAfterOverhead, '650')
  assert.equal((await report(order, past)).overhead, null)
  const results = await Promise.all([
    write(manager, order, { expectedVersion: 1, packaging: '50', note: 'Adjusted invoice' }),
    write(manager, order, { expectedVersion: 1, packaging: '55', note: 'Other edit' }),
  ])
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409])
  assert.equal(await db.auditLog.count({ where: { action: 'store.order.overhead.record', targetId: String(order) } }), 2)
  assert.equal((await db.storeOrderOverhead.findUniqueOrThrow({ where: { orderId_version: { orderId: order, version: 1 } } })).packagingMinor, 35n)
  assert.equal((await report(order)).overheadVersion, 2)
  assert.equal((await write(manager, usd, { currency: 'USD', packaging: '۱٫۲۳', handling: '0', other: '0' })).status, 200)
  assert.equal((await report(usd)).overhead, '123')
  const filter = { query: stamp, currency: 'USD', sort: 'orders', page: 1 }
  const one = (await productMargins(new Date(Date.now() - 86_400_000), new Date(), filter)).rows[0]
  assert.deepEqual([one.knownPaymentFee, one.knownOverheadCost, one.marginAfterCosts], ['0', '123', '577'])
  assert.equal((await write(manager, unknown, { packaging: '0', handling: '0', other: '0' })).status, 200)
  assert.deepEqual([(await report(unknown)).overhead, (await report(unknown)).marginAfterOverhead], ['0', null])
  await assert.rejects(db.storeOrderOverhead.create({ data: {
    orderId: order, version: 3, currency: 'IRT', packagingMinor: -1n, handlingMinor: 0n, otherMinor: 0n, note: 'Invalid',
  } }))
  await db.invoice.update({ where: { orderId: order }, data: { status: 'REFUNDED' } })
  assert.equal((await report(order)).marginAfterOverhead, null)

  const [left, right] = await Promise.all(['left', 'right'].map(side => db.product.create({
    data: { slug: stamp + '-' + side, name: stamp + ' ' + side, kind: 'VIRTUAL' },
  }))).then(products => products.sort((a, b) => a.id - b.id))
  const mixed = await createSale(manager, left, '-mixed')
  await db.orderLine.updateMany({ where: { orderId: mixed }, data: { sku: stamp + '-a', totalMinor: 400n, unitPriceMinor: 200n } })
  await db.orderLine.create({ data: {
    orderId: mixed, productId: right.id, line: 2, sku: stamp + '-b', name: right.name, kind: 'VIRTUAL',
    quantity: 1, totalMinor: 800n, unitPriceMinor: 800n, unitCostMinor: 70n, currency: 'IRT',
  } })
  const invoice = await db.invoice.update({ where: { orderId: mixed }, data: { walletAppliedMinor: 0n } })
  const payment = await db.payment.create({ data: {
    invoiceId: invoice.id, orderId: mixed, status: 'CONFIRMED', amountMinor: 1200n, feeMinor: 11n, currency: 'IRT',
    createdAt: new Date(Date.now() - 30_000), confirmedAt: new Date(Date.now() + 60_000),
  } })
  const rangeStart = new Date(Date.now() - 86_400_000)
  const skuFilter = { ...filter, bySku: true, query: stamp + '-', currency: 'IRT' }
  let mixedRows = await productMargins(rangeStart, new Date(), skuFilter)
  assert.equal(mixedRows.rows.filter(row => row.sku === stamp + '-a' || row.sku === stamp + '-b').every(row => row.marginAfterCosts === null), true)
  assert.equal(mixedRows.rows.find(row => row.sku === stamp + '-a').ordersWithUnknownFee, 1)
  await db.payment.update({ where: { id: payment.id }, data: { confirmedAt: new Date() } })
  assert.equal((await write(manager, mixed, { packaging: '101', handling: '0', other: '0' })).status, 200)
  mixedRows = await productMargins(rangeStart, new Date(), skuFilter)
  const a = mixedRows.rows.find(row => row.sku === stamp + '-a')
  const b = mixedRows.rows.find(row => row.sku === stamp + '-b')
  assert.deepEqual([a.knownPaymentFee, a.knownOverheadCost, a.marginAfterCosts], ['3', '33', '-69'])
  assert.deepEqual([b.knownPaymentFee, b.knownOverheadCost, b.marginAfterCosts], ['8', '68', '587'])
  assert.equal(String(BigInt(a.marginAfterCosts) + BigInt(b.marginAfterCosts)), (await report(mixed)).marginAfterOverhead)
  assert.deepEqual((await productMargins(rangeStart, new Date(), { ...skuFilter, query: stamp + '-b' })).rows, [b])
  assert.match(productMarginCsv({ ...mixedRows, rows: [b] }), /known_overhead_minor/)
  assert.match(productMarginCsv({ ...mixedRows, rows: [b] }), /,587\r\n$/)
  const unattributed = (await productMargins(rangeStart, new Date(), { ...filter, query: '', currency: 'IRT' })).rows.find(row => row.productId === null)
  assert.equal(unattributed.marginAfterCosts, null)
  const financeRole = await db.role.create({ data: { name: stamp + '-finance', permissions: 'finance.manage' } })
  const finance = await db.user.create({ data: {
    email: stamp + '-finance@example.invalid', passwordHash: 'fixture', role: 'ADMIN', roleId: financeRole.id,
  } })
  const expensePath = base + '/api/admin/expenses'
  const since = new Date('2041-03-01T00:00:00Z'), until = new Date('2041-03-31T00:00:00Z')
  const postExpense = (user, patch = {}, origin = base) => expenses.POST(new NextRequest(expensePath, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-fixture-account': String(user.id), ...(origin ? { origin } : {}) },
    body: JSON.stringify({ title: stamp, category: 'STORE_OVERHEAD', currency: 'USD', amount: '1.00', spentAt: since.toISOString(), ...patch }),
  }))
  assert.equal((await postExpense(manager)).status, 403)
  assert.equal((await postExpense(finance, {}, '')).status, 403)
  assert.equal((await postExpense(finance, { amount: '1.005' })).status, 422)
  breakAudit = true
  await assert.rejects(postExpense(finance), /fixture audit failure/)
  assert.equal(await db.expense.count({ where: { title: stamp } }), 0)
  breakAudit = false
  const submitted = await postExpense(finance)
  assert.equal(submitted.status, 200)
  const { id: expenseId } = await submitted.json()
  for (const payload of [
    { category: 'PAYMENT_FEE', amount: '25' },
    { spentAt: '2041-02-28T23:59:59.999Z', amount: '25' },
    { spentAt: '2041-03-31T00:00:00.001Z', amount: '25' },
    { currency: 'EUR', amount: '0.17', spentAt: until.toISOString() },
    { currency: 'IRT', amount: '12' },
  ]) assert.equal((await postExpense(finance, payload)).status, 200)
  await db.invoice.updateMany({ where: { orderId: { in: [unknown, usd] } }, data: { paidAt: since } })
  const checkPeriod = () => storePeriodProfit(since, until)
  const byCurrency = Object.fromEntries((await checkPeriod()).map(row => [row.currency, row]))
  assert.deepEqual(byCurrency.USD, { currency: 'USD', orders: 1, incompleteOrders: 0, orderMargin: '577', periodExpense: '100', profit: '477' })
  assert.deepEqual(byCurrency.EUR, { currency: 'EUR', orders: 0, incompleteOrders: 0, orderMargin: '0', periodExpense: '17', profit: '-17' })
  assert.deepEqual(byCurrency.IRT, { currency: 'IRT', orders: 1, incompleteOrders: 1, orderMargin: null, periodExpense: '12', profit: null })
  const removeExpense = () => expenses.DELETE(new NextRequest(expensePath + '?id=' + expenseId, {
    method: 'DELETE', headers: { 'x-fixture-account': String(finance.id), origin: base },
  }))
  breakAudit = true
  await assert.rejects(removeExpense(), /fixture audit failure/)
  breakAudit = false
  assert.equal((await checkPeriod()).find(row => row.currency === 'USD').profit, '477')
  const removal = await Promise.all([removeExpense(), removeExpense()])
  assert.deepEqual(removal.map(response => response.status).sort(), [200, 404])
  assert.equal((await checkPeriod()).find(row => row.currency === 'USD').profit, '577')
  assert.equal(await db.auditLog.count({ where: { action: 'store.period-expense.remove', targetId: String(expenseId) } }), 1)
  console.log('Store overhead PostgreSQL: exact units, historical/legacy margin, strict audit rollback, races, refunds, retry, conserved SKU allocation and filter/CSV parity passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.auditLog.deleteMany({ where: { actorEmail: stamp + '-finance@example.invalid', action: { startsWith: 'store.period-expense.' } } })
    await db.expense.deleteMany({ where: { title: stamp } })
    await db.auditLog.deleteMany({ where: { action: 'store.order.overhead.record', targetId: { in: orders.map(String) } } })
    await db.storeOrderOverhead.deleteMany({ where: { orderId: { in: orders } } })
    await db.payment.deleteMany({ where: { orderId: { in: orders } } })
    await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.product.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.user.deleteMany({ where: { email: { startsWith: stamp } } })
    await db.role.deleteMany({ where: { name: { startsWith: stamp } } })
  } finally { await db.$disconnect() }
})
