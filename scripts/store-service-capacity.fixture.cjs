const fs = require('node:fs/promises')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')

const database = new URL(process.env.DATABASE_URL)
assert(
  /^\/mobocom_pay_test_/.test(database.pathname) ||
  process.env.MOBOCOM_LOCAL_STORE_FIXTURE === 'true' && database.pathname === '/mobocom' && ['postgres', 'mobocom-postgres'].includes(database.hostname),
  'Local PostgreSQL fixture database required',
)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const fixture = 'var/professional/service-capacity.private.json'
const key = 'store.expert-operations.v1'
const baseURL = 'http://localhost:3000'

async function main() {
  const action = process.argv[2]
  if (action) {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    if (action === 'fill') {
      const { value } = await db.setting.findUniqueOrThrow({ where: { key } })
      assert.equal(JSON.parse(value).templates.find(row => row.productId === f.productId).showCapacity, true)
      await db.order.create({ data: {
        productId: f.productId, status: 'PAID', totalAmount: 2500, totalMinor: 2500n, currency: 'IRT',
        assigneeId: f.expertId, userId: f.buyerId, productDelivery: { create: {} },
      } })
    } else if (action === 'restore') {
      await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT "key" FROM "Setting" WHERE "key" = ${key} FOR UPDATE`
        const row = await tx.setting.findUnique({ where: { key } })
        if (row) {
          const policy = JSON.parse(row.value)
          policy.templates = policy.templates.filter(item => item.productId !== f.productId)
          if (!f.previous && policy.templates.length === 0 && !policy.autoAssign) await tx.setting.delete({ where: { key } })
          else await tx.setting.update({ where: { key }, data: { value: JSON.stringify(policy) } })
        }
        await tx.order.deleteMany({ where: { productId: f.productId, userId: f.buyerId } })
        await tx.product.delete({ where: { id: f.productId } })
        await tx.user.deleteMany({ where: { id: { in: [f.expertId, f.buyerId] } } })
      })
    }
    return
  }
  const slug = 'capacity-ui-' + randomUUID()
  const product = await db.product.create({ data: {
    slug, name: 'خدمت ظرفیت آزمایشی ' + slug.slice(-6), kind: 'VIRTUAL', digitalMode: 'MANUAL',
    isService: true, active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT', stock: -1,
  } })
  const skill = 'intake-' + randomUUID()
  const expert = await db.user.create({ data: {
    email: slug + '-staff@example.invalid', passwordHash: 'synthetic-only', name: 'کارشناس ظرفیت آزمایشی', role: 'ADMIN', status: 'ACTIVE', totpEnabledAt: new Date(),
    smsAlerts: false, emailAlerts: false, pushAlerts: false,
  } })
  const buyer = await db.user.create({ data: {
    email: slug + '-buyer@example.invalid', passwordHash: 'synthetic-only', name: 'خریدار ظرفیت آزمایشی', role: 'CUSTOMER', status: 'ACTIVE',
    smsAlerts: false, emailAlerts: false, pushAlerts: false,
    profileData: JSON.stringify({ firstName: 'خریدار', lastName: 'آزمایشی' }),
  } })
  await db.storeExpertProfile.create({ data: {
    userId: expert.id, capacity: 1, skills: JSON.stringify([skill]), productIds: JSON.stringify([product.id]),
    presence: 'AVAILABLE', availableUntil: new Date(Date.now() + 3600000),
  } })
  const previous = await db.setting.findUnique({ where: { key }, select: { value: true } })
  const policy = previous ? JSON.parse(previous.value) : { autoAssign: false, templates: [] }
  policy.templates ??= []
  assert(policy.templates.length < 100)
  policy.templates.push({ productId: product.id, steps: [{ key: 'intake', label: 'پذیرش', skill }], warrantyDays: 0, warrantyTerms: '' })
  await db.setting.upsert({ where: { key }, create: { key, value: JSON.stringify(policy) }, update: { value: JSON.stringify(policy) } })
  const cookie = async user => [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
    secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() },
  }) }]
  await fs.mkdir('var/professional', { recursive: true })
  await fs.writeFile(fixture, JSON.stringify({
    baseURL, adminCookies: await cookie(expert), buyerCookies: await cookie(buyer), buyerId: buyer.id,
    productId: product.id, name: product.name, slug, expertId: expert.id, previous: !!previous,
  }), { mode: 0o600 })
  console.log('Synthetic service capacity fixture ready')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
