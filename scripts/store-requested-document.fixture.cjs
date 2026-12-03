const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')

const database = new URL(process.env.DATABASE_URL)
assert(/^\/mobocom_pay_test_/.test(database.pathname) ||
  process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname))
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const fixture = 'var/professional/requested-document.private.json'
const baseURL = 'http://localhost:3000'

async function main() {
  const action = process.argv[2]
  if (action) {
    assert(['restore', 'verify-and-restore'].includes(action))
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    try {
      if (action === 'restore') return
      const request = await db.orderSecureRequest.findFirstOrThrow({ where: { orderId: f.orderId, kind: 'DOCUMENT' }, include: { documents: { orderBy: { version: 'asc' } } } })
      assert.equal(request.status, 'CONSUMED')
      assert.deepEqual(request.documents.map(row => [row.status, row.correction, row.encryptedBytes]), [['RETURNED', 'ILLEGIBLE', ''], ['ACCEPTED', null, '']])
      const order = await db.order.findUniqueOrThrow({ where: { id: f.orderId }, include: { invoice: true, productDelivery: true } })
      assert.equal(order.invoice.status, 'PAID')
      assert.equal(order.productDelivery.status, 'PROCESSING')
      console.log('Verified both revisions, protected bytes erased, payment and delivery intact')
    } finally {
      await db.$transaction(async tx => {
        await tx.userNotification.deleteMany({ where: { userId: { in: f.userIds } } })
        await tx.auditLog.deleteMany({ where: { actorUserId: { in: f.userIds } } })
        await tx.invoice.deleteMany({ where: { orderId: f.orderId } })
        await tx.order.delete({ where: { id: f.orderId } })
        await tx.product.delete({ where: { id: f.productId } })
        await tx.user.deleteMany({ where: { id: { in: f.userIds } } })
      })
    }
    return
  }
  const slug = 'document-ui-' + randomUUID()
  await fs.mkdir('var/professional', { recursive: true })
  await db.$transaction(async tx => {
    const actor = (suffix, role, name) => tx.user.create({ data: {
      email: `${slug}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', name, role, status: 'ACTIVE',
      totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
    } })
    const expert = await actor('staff', 'ADMIN', 'کارشناس مدرک آزمایشی')
    const buyer = await actor('buyer', 'CUSTOMER', 'خریدار مدرک آزمایشی')
    const product = await tx.product.create({ data: {
      name: 'خدمت مدرک آزمایشی', slug, kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 2500, priceMinor: 2500n,
    } })
    const order = await tx.order.create({ data: {
      status: 'PAID', userId: buyer.id, assigneeId: expert.id, currency: 'IRT', totalAmount: 2500, totalMinor: 2500n, productId: product.id,
      productDelivery: { create: { status: 'PROCESSING' } },
      invoice: { create: { userId: buyer.id, kind: 'BILLING', number: slug, status: 'PAID', paidAt: new Date(), total: 2500, totalMinor: 2500n, currency: 'IRT' } },
      lines: { create: { line: 0, productId: product.id, name: product.name, kind: 'VIRTUAL', deliveryMode: 'MANUAL', quantity: 1, unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' } },
    } })
    const cookies = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
    }) }]
    await fs.writeFile(fixture, JSON.stringify({
      baseURL, staff: await cookies(expert), buyer: await cookies(buyer),
      userIds: [expert.id, buyer.id], productId: product.id, orderId: order.id,
    }), { mode: 0o600 })
  })
  console.log('Synthetic document order fixture ready')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
