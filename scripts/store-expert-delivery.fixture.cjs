const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto'), { PrismaClient } = require('@prisma/client'), { encode } = require('next-auth/jwt')
assert.equal(new URL(process.env.DATABASE_URL).pathname, '/mobocom_expert_test_20261202')
assert.equal(process.env.NEXTAUTH_URL, 'http://localhost:3124')
if (process.getuid) assert.notEqual(process.getuid(), 0)
const db = new PrismaClient(), prefix = `expert-browser-${randomUUID()}`, target = path.resolve('var/store-expert-fixture.private.json')
;(async () => {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const role = await db.role.create({ data: { name: prefix, permissions: 'store.orders.handle' } })
  const buyer = await db.user.create({ data: { email: `${prefix}-buyer@example.invalid`, name: 'مشتری آزمایشی', role: 'CUSTOMER', passwordHash: 'fixture-only', smsAlerts: false, emailAlerts: false, pushAlerts: false } })
  const staff = await db.user.create({ data: { email: `${prefix}-expert@example.invalid`, name: 'کارشناس آزمایشی', role: 'ADMIN', roleId: role.id, passwordHash: 'fixture-only', totpEnabledAt: new Date(), smsAlerts: false, emailAlerts: false, pushAlerts: false } })
  const foreign = await db.user.create({ data: { email: `${prefix}-foreign@example.invalid`, name: 'کاربر دیگر', role: 'CUSTOMER', passwordHash: 'fixture-only', smsAlerts: false, emailAlerts: false, pushAlerts: false } })
  const product = await db.product.create({ data: { slug: prefix, name: 'پرداخت سایت خارجی و تحویل محصول مجازی', kind: 'VIRTUAL', price: 3000, priceMinor: 3000n, currency: 'IRT', active: true, approval: 'APPROVED' } })
  const orders = []
  for (const type of ['combined', 'note', 'gift', 'file']) {
    orders.push(await db.order.create({ data: { userId: buyer.id, productId: product.id, assigneeId: type === 'combined' ? null : staff.id, status: 'PAID', totalAmount: 3000, totalMinor: 3000n, currency: 'IRT', productDelivery: { create: {} }, lines: { create: { line: 0, product: { connect: { id: product.id } }, name: type === 'gift' ? 'گیفت کارت آزمایشی' : product.name, variantName: '', kind: 'VIRTUAL', quantity: 1, unitPriceMinor: 3000n, listPriceMinor: 3000n, totalMinor: 3000n, currency: 'IRT' } } } }))
  }
  await db.setting.upsert({ where: { key: 'storeEnabled' }, create: { key: 'storeEnabled', value: 'true' }, update: { value: 'true' } })
  const cookies = async row => [{ name: 'next-auth.session-token', url: process.env.NEXTAUTH_URL, value: await encode({ secret: process.env.NEXTAUTH_SECRET, token: { uid: String(row.id), sub: String(row.id), role: row.role, email: row.email, authAt: Date.now() } }) }]
  const fixture = { baseURL: process.env.NEXTAUTH_URL, roleId: role.id, productId: product.id, users: [buyer.id, staff.id, foreign.id], orders: orders.map(row => row.id), buyerCookies: await cookies(buyer), staffCookies: await cookies(staff), foreignCookies: await cookies(foreign) }
  fs.writeFileSync(target, JSON.stringify(fixture), { mode: 0o600 })
  console.log('Synthetic expert/browser fixtures and private sessions ready')
})().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
