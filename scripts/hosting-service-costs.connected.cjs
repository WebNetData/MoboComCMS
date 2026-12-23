// Owned PostgreSQL. All invoices, wallet entries and metered hours are synthetic.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

const db = new PrismaClient()
const tag = 'hosting-cost-' + randomUUID()
const now = new Date()
const day = 86_400_000
const hour = 3_600_000
const userIds = [], serviceIds = [], orderIds = [], invoiceIds = []
let product
const state = { actor: null, enabled: true, allowed: true }
const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { isModuleEnabled: async () => state.enabled },
  '@/modules/identity/server/access': { requireUser: async () => state.actor },
  '@/modules/account/server/section-access': { userOpensSection: async () => state.allowed },
  '@/modules/account/server/maintenance-access': { opensDuringMaintenance: async () => false },
  '@/modules/site/server/maintenance': { loadMaintenance: async () => ({ site: { enabled: false } }) },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
})
const { hostingServiceCostReport } = load('src/modules/hosting/server/service-costs.ts')
const { GET_serviceCosts } = load('src/modules/hosting/server/service-cost-http.ts')
const daysAgo = days => new Date(+now - day * days)
const hourDaysAgo = days => new Date(Math.floor(+daysAgo(days) / hour) * hour)

async function invoice(userId, title, orderMeta, options = {}) {
  const {
    amount = 100n, status = 'PAID', currency = 'IRT', age = 1, walletAppliedMinor = 0n,
    invoiceUserId = userId, expiresAt = null, kind = 'BILLING',
  } = options
  const issuedAt = daysAgo(age)
  const order = await db.order.create({ data: {
    userId, totalAmount: Number(amount), totalMinor: amount, currency,
    status: status === 'UNPAID' || status === 'VOID' ? 'PENDING' : status,
    meta: typeof orderMeta === 'string' ? orderMeta : JSON.stringify(orderMeta), createdAt: issuedAt,
  } })
  orderIds.push(order.id)
  const row = await db.invoice.create({ data: {
    number: tag + '-' + title, kind, userId: invoiceUserId, orderId: order.id, totalMinor: amount, currency, status,
    walletAppliedMinor, issuedAt, expiresAt, paidAt: status === 'PAID' || status === 'REFUNDED' ? issuedAt : null,
  } })
  invoiceIds.push(row.id)
  return row
}

async function service(userId, orderId) {
  const row = await db.hostingService.create({ data: {
    productId: product.id, userId, ...(orderId ? { orderId } : {}), label: tag, cycle: 'MONTH', priceMinor: 100n,
  } })
  serviceIds.push(row.id)
  return row.id
}

async function credit(userId, row, amountMinor, currency = row.currency) {
  return db.walletTx.create({ data: {
    userId, orderId: row.orderId, invoiceId: row.id, amountMinor, amount: Number(amountMinor), balanceAfter: Number(amountMinor),
    balanceAfterMinor: amountMinor, currency, type: 'REFUND', status: 'DONE', idempotencyKey: 'hosting-renew-refund:' + row.orderId,
  } })
}

async function check() {
  const owner = await db.user.create({ data: { email: tag + '@example.invalid', passwordHash: 'fixture' } })
  userIds.push(owner.id)
  const other = await db.user.create({ data: { email: tag + '-other@example.invalid', passwordHash: 'fixture' } })
  userIds.push(other.id)
  product = await db.hostingProduct.create({ data: { slug: tag, name: tag, kind: 'VPS' } })
  const purchase = await invoice(owner.id, 'initial', { kind: 'hosting' }, { age: 120, amount: 2000n })
  const target = await service(owner.id, purchase.orderId)
  const neighbor = await service(owner.id)
  const renewal = { kind: 'hosting-renewal', serviceId: target }
  const traffic = { kind: 'hosting-addon', addon: 'TRAFFIC', serviceId: target }
  const upgrade = { kind: 'hosting-addon', addon: 'UPGRADE', serviceId: target }
  const credited = await invoice(owner.id, 'credited', renewal, { amount: 300n })
  await credit(owner.id, credited, 3000n, 'IRR')
  const partial = await invoice(owner.id, 'partial', renewal, { amount: 275n })
  await credit(owner.id, partial, 75n)
  const differentCurrency = await invoice(owner.id, 'different-credit-currency', renewal, { amount: 200n })
  await credit(owner.id, differentCurrency, 200n, 'USD')
  const refunded = await invoice(owner.id, 'refunded-invoice', renewal, { status: 'REFUNDED', amount: 400n })
  await credit(owner.id, refunded, 400n)
  const reversed = await invoice(owner.id, 'reversed-credit', renewal, { amount: 100n })
  const reversedCredit = await credit(owner.id, reversed, 1000n, 'IRR')
  await db.walletTx.create({ data: {
    userId: owner.id, orderId: reversed.orderId, invoiceId: reversed.id, amountMinor: -1000n, amount: -1000,
    balanceAfter: 0, balanceAfterMinor: 0n, currency: 'IRR', type: 'ADMIN_DEBIT', status: 'DONE',
    reversalOfId: reversedCredit.id, idempotencyKey: tag + ':reversal',
  } })
  await invoice(owner.id, 'due', upgrade, { amount: 180n, status: 'UNPAID', walletAppliedMinor: 20n })
  await invoice(owner.id, 'expired', traffic, { amount: 190n, status: 'UNPAID', expiresAt: daysAgo(0.5) })
  await invoice(owner.id, 'void', traffic, { amount: 210n, status: 'VOID' })
  const largeUsd = 9_007_199_254_740_993n
  await invoice(owner.id, 'usd', traffic, { amount: largeUsd, currency: 'USD', age: 50 })
  for (let i = 0; i < 8; i++) await invoice(owner.id, 'traffic-' + i, traffic, { amount: 10n, age: 4 })

  await invoice(other.id, 'foreign', renewal)
  await invoice(owner.id, 'foreign-invoice', renewal, { invoiceUserId: other.id })
  await invoice(other.id, 'foreign-order', renewal, { invoiceUserId: owner.id })
  await invoice(owner.id, 'neighbor', { ...traffic, serviceId: neighbor })
  await invoice(owner.id, 'prefix-match', { ...traffic, serviceId: Number(target + '98') })
  await invoice(owner.id, 'arbitrary-kind', { kind: 'store', serviceId: target, note: 'hosting-addon' })
  await invoice(owner.id, 'string-id', { ...traffic, serviceId: String(target) })
  await invoice(owner.id, 'malformed', '{"kind":"hosting-renewal","serviceId":' + target)
  await invoice(owner.id, 'topup', traffic, { kind: 'WALLET_TOPUP' })
  await invoice(owner.id, 'future', traffic, { age: -1 })
  await db.hostingUsageCharge.createMany({ data: [
    { userId: owner.id, serviceId: target, hourStart: hourDaysAgo(1), powerState: 'RUNNING', amountMinor: 45n, currency: 'IRT' },
    { userId: owner.id, serviceId: target, hourStart: hourDaysAgo(2), powerState: 'STOPPED', amountMinor: 15n, currency: 'IRT' },
    { userId: owner.id, serviceId: target, hourStart: hourDaysAgo(3), powerState: 'RUNNING', amountMinor: 2n, currency: 'USD' },
    { userId: other.id, serviceId: target, hourStart: hourDaysAgo(4), powerState: 'RUNNING', amountMinor: 9900n, currency: 'IRT' },
    { userId: owner.id, serviceId: neighbor, hourStart: hourDaysAgo(5), powerState: 'RUNNING', amountMinor: 9900n, currency: 'IRT' },
  ] })

  const report = (period = 'all', page = 1) => hostingServiceCostReport(owner.id, target, period, page, now)
  const first = await report()
  const last = await report('all', 2)
  assert.equal(first.invoiceCount, 18)
  assert.equal(first.pages, 2)
  assert.equal(first.invoices.length, 12)
  assert.equal(last.invoices.length, 6)
  const invoices = [...first.invoices, ...last.invoices]
  assert.equal(new Set(invoices.map(row => row.number)).size, 18)
  assert.deepEqual((await report('all', 99)).invoices, last.invoices)
  const find = label => invoices.find(row => row.number === tag + '-' + label)
  assert.equal(find('initial').category, 'PURCHASE')
  assert.equal(find('credited').returnedMinor, '300')
  assert.equal(find('partial').returnedMinor, '75')
  assert.equal(find('refunded-invoice').returnedMinor, '400', 'Invoice and wallet refund do not both contribute')
  assert.equal(find('different-credit-currency').returnedMinor, '0')
  assert.equal(find('reversed-credit').returnedMinor, '0')
  assert.equal(find('due').dueMinor, '160')
  assert.equal(find('due').category, 'UPGRADE')
  assert.equal(find('expired').status, 'EXPIRED')
  assert.equal(find('expired').dueMinor, '0')
  assert.deepEqual(first.totals, [
    { currency: 'IRT', paidInvoiceMinor: '2580', usageMinor: '60', costMinor: '2640', refundedMinor: '775', dueMinor: '160', billedHours: 2 },
    { currency: 'USD', paidInvoiceMinor: String(largeUsd), usageMinor: '2', costMinor: String(largeUsd + 2n), refundedMinor: '0', dueMinor: '0', billedHours: 1 },
  ])
  assert.equal((await report('30')).invoiceCount, 16)
  assert.equal((await report('30')).totals.find(row => row.currency === 'IRT').costMinor, '640')
  assert.equal((await report('90')).invoiceCount, 17)
  assert.equal(await hostingServiceCostReport(other.id, target, 'all', 1, now), null)
  assert.doesNotMatch(JSON.stringify(first), /invoiceUserId|orderId|walletApplied|synthetic|foreign|neighbor|malformed/)

  const request = (serviceId, query = '') => GET_serviceCosts(new NextRequest('http://localhost:3000/api/hosting/services/' + serviceId + '/costs' + query),
    { params: Promise.resolve({ id: String(serviceId) }) })
  assert.equal((await request(target)).status, 401)
  state.actor = { id: other.id, role: 'CUSTOMER' }
  assert.equal((await request(target)).status, 404)
  state.actor = { id: owner.id, role: 'CUSTOMER' }
  state.allowed = false
  assert.equal((await request(target)).status, 403)
  state.allowed = true
  state.enabled = false
  assert.equal((await request(target)).status, 404)
  state.enabled = true
  assert.equal((await request(target, '?period=10')).status, 400)
  assert.equal((await request(target, '?page=0')).status, 400)
  const response = await request(target, '?period=30&page=1')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  assert.equal((await response.json()).invoiceCount, 16)
  console.log('Cloud service costs: full history, period and page boundaries, exact totals per currency, wallet and invoice refunds, and private same-service reads passed.')
}

check().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.walletTx.deleteMany({ where: { userId: { in: userIds }, reversalOfId: { not: null } } })
    await db.walletTx.deleteMany({ where: { userId: { in: userIds } } })
    await db.hostingUsageCharge.deleteMany({ where: { serviceId: { in: serviceIds } } })
    await db.hostingService.deleteMany({ where: { id: { in: serviceIds } } })
    await db.invoice.deleteMany({ where: { id: { in: invoiceIds } } })
    await db.order.deleteMany({ where: { id: { in: orderIds } } })
    if (product) await db.hostingProduct.delete({ where: { id: product.id } })
    await db.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await db.$disconnect()
  }
})
