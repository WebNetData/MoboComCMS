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
const fixture = 'var/professional/line-prerequisite.private.json'
const baseURL = 'http://localhost:3000'

async function main() {
  const command = process.argv[2]
  if (command) {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    if (command === 'unlock') {
      await db.$transaction(async tx => {
        const saved = await tx.orderLine.findUniqueOrThrow({ where: { id: f.secondLine } })
        assert.equal(saved.prerequisiteStepKey, 'verification')
        assert.equal(saved.prerequisiteLineId, f.firstLine)
        assert.equal(saved.prerequisiteVersion, 1)
        await tx.storeExpertWork.update({ where: { orderId: f.orderId }, data: { stepIndex: 1, version: { increment: 1 } } })
        await tx.orderLineDelivery.create({ data: {
          orderId: f.orderId, lineId: f.firstLine, deliveredAt: new Date(), completionKey: randomUUID(), completionHash: 'synthetic-only',
        } })
      })
      return
    }
    assert.equal(command, 'restore')
    await db.$transaction(async tx => {
      await tx.auditLog.deleteMany({ where: { actorUserId: { in: f.userIds } } })
      await tx.userNotification.deleteMany({ where: { userId: { in: f.userIds } } })
      await tx.invoice.deleteMany({ where: { orderId: f.orderId } })
      await tx.order.delete({ where: { id: f.orderId } })
      await tx.product.delete({ where: { id: f.productId } })
      await tx.user.deleteMany({ where: { id: { in: f.userIds } } })
    })
    return
  }
  const slug = 'prerequisite-ui-' + randomUUID()
  await fs.mkdir('var/professional', { recursive: true })
  await db.$transaction(async tx => {
    const createActor = (suffix, role) => tx.user.create({ data: {
      email: `${slug}-${suffix}@example.invalid`, passwordHash: 'synthetic-only',
      name: 'کاربر آزمایشی', role, status: 'ACTIVE', smsAlerts: false, emailAlerts: false, pushAlerts: false,
      totpEnabledAt: role === 'ADMIN' ? new Date() : null,
    } })
    const staff = await createActor('staff', 'ADMIN')
    const buyer = await createActor('buyer', 'CUSTOMER')
    const product = await tx.product.create({ data: {
      name: 'خدمت پیش‌نیاز آزمایشی', slug, kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 2500, priceMinor: 2500n,
    } })
    const order = await tx.order.create({
      data: {
        status: 'PAID', userId: buyer.id, assigneeId: staff.id, currency: 'IRT', totalAmount: 7500, totalMinor: 7500n, productId: product.id,
        productDelivery: { create: { status: 'PROCESSING' } },
        invoice: { create: { userId: buyer.id, kind: 'BILLING', number: slug, status: 'PAID', paidAt: new Date(), total: 7500, totalMinor: 7500n, currency: 'IRT' } },
        lines: { create: ['ردیف پیش‌نیاز آزمایشی', 'ردیف مقصد آزمایشی', 'ردیف پایانی آزمایشی'].map((name, line) => ({
          line, name, productId: product.id, kind: 'VIRTUAL', deliveryMode: 'MANUAL', quantity: 1, unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT',
        })) },
      },
      include: { lines: { orderBy: { line: 'asc' }, select: { id: true } } },
    })
    await tx.storeExpertWork.create({ data: {
      orderId: order.id, template: JSON.stringify([{ key: 'verification', label: 'بررسی اولیه', skill: 'review' }, { key: 'activation', label: 'فعال‌سازی', skill: 'review' }]),
    } })
    const value = await encode({ secret: process.env.NEXTAUTH_SECRET, token: { uid: String(staff.id), sub: String(staff.id), role: staff.role, email: staff.email, authAt: Date.now() } })
    await fs.writeFile(fixture, JSON.stringify({
      baseURL, staff: [{ url: baseURL, name: 'next-auth.session-token', value }],
      userIds: [staff.id, buyer.id], productId: product.id, orderId: order.id, firstLine: order.lines[0].id, secondLine: order.lines[1].id,
    }), { mode: 0o600 })
  })
  console.log('Synthetic prerequisite order fixture ready')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
