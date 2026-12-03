const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')

const database = new URL(process.env.DATABASE_URL)
assert(process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname))
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const baseURL = 'http://localhost:3000'
const receipt = 'var/professional/purchase-options.private.json'
const key = 'store.expert-operations.v1'

async function restore(f) {
  const people = [f.buyerId, f.expressBuyerId, f.managerId]
  await db.$transaction(async tx => {
    const orders = (await tx.order.findMany({ where: { userId: { in: people } }, select: { id: true } })).map(row => row.id)
    const where = { orderId: { in: orders } }
    const notices = await tx.userNotification.findMany({ where: { userId: { in: people } }, select: { id: true } })
    await tx.backgroundJob.deleteMany({ where: { dedupeKey: { in: notices.flatMap(row => ['sms', 'email', 'push'].map(channel => `notification:${row.id}:${channel}`)) } } })
    await tx.auditLog.deleteMany({ where: { actorUserId: { in: people } } })
    await tx.storeOrderAlternative.deleteMany({ where })
    await tx.orderServiceCharge.deleteMany({ where })
    await tx.storeOrderDeposit.deleteMany({ where })
    await tx.storeExpressSlot.deleteMany({ where })
    await tx.ticketMessage.deleteMany({ where: { ticket: where } })
    await tx.ticket.deleteMany({ where })
    for (const model of ['fulfillmentJob', 'walletTx', 'payment', 'invoice', 'inventoryReservation', 'loyaltyEntry']) {
      await tx[model].deleteMany({ where })
    }
    await tx.order.deleteMany({ where: { id: { in: orders } } })
    await tx.userNotification.deleteMany({ where: { userId: { in: people } } })
    await tx.cart.deleteMany({ where: { userId: { in: people } } })
    await tx.product.delete({ where: { id: f.productId } })
    await tx.gateway.delete({ where: { id: f.gatewayId } })
    await tx.user.deleteMany({ where: { id: { in: people } } })
    const reverted = f.originalPolicy === null
      ? await tx.setting.deleteMany({ where: { key, value: f.temporaryPolicy } })
      : await tx.setting.updateMany({ where: { key, value: f.temporaryPolicy }, data: { value: f.originalPolicy } })
    assert.equal(reverted.count, 1)
  })
  await fs.unlink(receipt)
}

async function setup() {
  const sms = await db.setting.findUnique({ where: { key: 'sms.config.v1' }, select: { value: true } })
  const smsConfig = JSON.parse(sms?.value || '{}')
  assert(!smsConfig.enabled || !smsConfig.adminPhones?.length || !smsConfig.events?.ADMIN_ORDER?.enabled,
    'Disable live Admin order SMS on this local preview before using the payment fixture')
  await fs.mkdir('var/professional', { recursive: true })
  try { await fs.access(receipt); throw Error('Remove the prior purchase-options fixture first') }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const f = await db.$transaction(async tx => {
    const stamp = 'purchase-options-ui-' + randomUUID()
    const actor = (suffix, role) => tx.user.create({ data: {
      email: `${stamp}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی', role,
      totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
    } })
    const manager = await actor('manager', 'ADMIN')
    const buyer = await actor('buyer', 'CUSTOMER')
    const expressBuyer = await actor('express', 'CUSTOMER')
    const product = await tx.product.create({ data: {
      slug: stamp, name: 'خدمت مجازی آزمایشی', kind: 'VIRTUAL', digitalMode: 'MANUAL', stock: -1,
      active: true, approval: 'APPROVED', pricingMode: 'FIXED', currency: 'IRT', price: 5000, priceMinor: 5000n, storeDepositBps: 2500,
    } })
    const gateway = await tx.gateway.create({ data: {
      provider: 'MANUAL', name: 'تسویهٔ آزمایشی', active: true, fiat: 'IRT', instructions: 'فقط برای آزمون محلی. هیچ مبلغی واریز نکنید.', sortOrder: -100,
    } })
    for (const user of [buyer, expressBuyer]) {
      await tx.walletAccount.create({ data: { userId: user.id, currency: 'IRR', balanceMinor: 500000n } })
      await tx.cart.create({ data: { token: `${stamp}-${user.id}`, userId: user.id, lines: { create: { productId: product.id, quantity: 1 } } } })
    }
    await tx.storeExpertProfile.create({ data: {
      userId: manager.id, presence: 'AVAILABLE', availableUntil: new Date(Date.now() + 7200000),
      capacity: 4, skills: JSON.stringify([stamp]), productIds: JSON.stringify([product.id]),
    } })
    const original = await tx.setting.findUnique({ where: { key } })
    const before = original ? JSON.parse(original.value) : {}
    const temporaryPolicy = JSON.stringify({ ...before, templates: [...(before.templates || []), {
      productId: product.id, steps: [{ key: 'start', label: 'شروع آزمایشی', skill: stamp }],
      express: { startWithinMinutes: 30, surchargeMinor: '1000', requirements: 'شماره سفارش را آماده کنید', currency: 'IRT' },
    }] })
    await tx.setting.upsert({ where: { key }, create: { key, value: temporaryPolicy }, update: { value: temporaryPolicy } })
    const originalOrder = await tx.order.create({ data: {
      userId: buyer.id, assigneeId: manager.id, productId: product.id, status: 'PAID', provider: 'wallet',
      totalMinor: 5000n, totalAmount: 5000, currency: 'IRT',
      lines: { create: { productId: product.id, name: product.name, variantName: '', unitPriceMinor: 5000n,
        totalMinor: 5000n, kind: 'VIRTUAL', deliveryMode: 'MANUAL', currency: 'IRT' } },
      productDelivery: { create: {} },
      invoice: { create: { number: stamp, userId: buyer.id, productId: product.id, status: 'PAID', paidAt: new Date(),
        subtotal: 5000, total: 5000, totalMinor: 5000n, paidAmountMinor: 5000n, currency: 'IRT' } },
    } })
    const cookie = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
    }) }]
    return {
      baseURL, productId: product.id, gatewayId: gateway.id, buyerId: buyer.id, expressBuyerId: expressBuyer.id,
      managerId: manager.id, orderId: originalOrder.id, originalPolicy: original?.value ?? null, temporaryPolicy,
      buyer: await cookie(buyer), expressBuyer: await cookie(expressBuyer), manager: await cookie(manager),
    }
  })
  await fs.writeFile(receipt, JSON.stringify(f), { mode: 0o600 })
  console.log('Prepared synthetic purchase options on the existing local database')
}

async function snapshots() {
  const f = JSON.parse(await fs.readFile(receipt, 'utf8'))
  const out = 'var/professional/purchase-options-browser'
  await fs.mkdir(out, { recursive: true })
  for (const [option, userId] of [['deposit', f.buyerId], ['express', f.expressBuyerId]]) {
    const row = await db.order.findFirst({
      where: { userId, productId: f.productId, ...(option === 'deposit' ? { deposit: { isNot: null } } : { expressSlot: { isNot: null } }) },
      select: { id: true, invoice: { select: { id: true } } },
    })
    if (row?.invoice) await fs.writeFile(`${out}/${option}-placed.json`, JSON.stringify({ orderId: row.id, invoiceId: row.invoice.id }))
  }
}

const command = process.argv[2]
const work = command === 'restore' ? fs.readFile(receipt, 'utf8').then(json => restore(JSON.parse(json)))
  : command === 'snapshots' ? snapshots() : setup()
work.catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
