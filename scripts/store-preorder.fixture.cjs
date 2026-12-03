const fs = require('node:fs/promises')
const assert = require('node:assert/strict')
const { encode } = require('next-auth/jwt')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const path = 'var/professional/preorder.private.json'
const originalPolicy = 'اگر آماده‌سازی به تأخیر افتاد، می‌توانید از گفت‌وگوی سفارش درخواست انصراف بدهید.'

async function main() {
  const action = process.argv[2]
  if (action === 'update' || action === 'verify') {
    const f = JSON.parse(await fs.readFile(path, 'utf8'))
    const placed = await db.order.findFirstOrThrow({ where: { userId: f.buyerId, status: 'PAID', productId: f.productId }, include: { lines: true, invoice: true } })
    assert.equal(placed.totalMinor, 2500n)
    assert.equal(placed.invoice.status, 'PAID')
    assert.deepEqual(JSON.parse(placed.lines[0].purchaseInfo).preorder, f.preorder)
    assert.equal(await db.order.count({ where: { userId: f.buyerId } }), 1)
    if (action === 'update') {
      const current = await db.product.findUniqueOrThrow({ where: { id: f.productId } })
      await db.product.update({ where: { id: f.productId }, data: { purchaseInfo: JSON.stringify({ ...JSON.parse(current.purchaseInfo), preorder: { ...f.preorder, delayPolicy: 'شرایط تازهٔ محصولات بعدی' } }) } })
      f.orderId = placed.id
      await fs.writeFile(path, JSON.stringify(f))
    }
    console.log('Verified one paid preorder and original conditions on the sold line')
    return
  }
  const f = JSON.parse(await fs.readFile('var/professional/quality.private.json', 'utf8'))
  assert.equal(f.baseURL, 'http://localhost:3128')
  const slug = 'preorder-ui-' + randomUUID()
  const buyer = await db.user.create({ data: {
    email: slug + '@example.invalid', passwordHash: 'synthetic-only', name: 'خریدار آزمایشی', status: 'ACTIVE', role: 'CUSTOMER',
    smsAlerts: false, emailAlerts: false, pushAlerts: false, profileData: JSON.stringify({ firstName: 'خریدار', lastName: 'آزمایشی' }),
  } })
  await db.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 100000n } })
  const product = await db.product.create({ data: {
    name: 'خدمت آزمایشی پیش‌سفارش', slug, kind: 'VIRTUAL', digitalMode: 'MANUAL', currency: 'IRT',
    price: 2500, priceMinor: 2500n, stock: -1, active: true, approval: 'APPROVED',
  } })
  await fs.writeFile(path, JSON.stringify({
    baseURL: f.baseURL, adminCookies: f.adminCookies, buyerId: buyer.id, productId: product.id, slug,
    preorder: { expectedOn: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10), delayPolicy: originalPolicy },
    buyerCookies: [{ url: f.baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(buyer.id), sub: String(buyer.id), role: buyer.role, email: buyer.email, authAt: Date.now() },
    }) }],
  }), { mode: 0o600 })
  console.log('Synthetic preorder fixture ready')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
