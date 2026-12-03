const fs = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)

const db = new PrismaClient()
const baseURL = process.env.STORE_FUNNEL_ORIGIN || 'http://localhost:3128'
const fixturePath = 'var/professional/funnel.private.json'
const tag = randomUUID()

async function seed() {
  const f = { baseURL, slug: 'funnel-ui-' + tag, name: 'خدمت آزمایشی قیف خرید ' + tag.slice(0, 7) }
  for (const [label, role] of [['buyer', 'CUSTOMER'], ['admin', 'ADMIN']]) {
    const user = await db.user.create({ data: {
      email: `${f.slug}-${label}@example.invalid`, passwordHash: 'synthetic-only', name: 'کاربر آزمایشی',
      role, status: 'ACTIVE', smsAlerts: false, emailAlerts: false, pushAlerts: false,
      totpEnabledAt: role === 'ADMIN' ? new Date() : null,
      profileData: JSON.stringify({ firstName: 'کاربر', lastName: 'آزمایشی' }),
    } })
    f[label + 'Id'] = user.id
    f[label + 'Cookies'] = [{
      url: baseURL, name: 'next-auth.session-token', value: await encode({
        secret: process.env.NEXTAUTH_SECRET,
        token: { uid: String(user.id), sub: String(user.id), authAt: Date.now(), role, email: user.email },
      }),
    }]
  }
  const product = await db.product.create({ data: {
    slug: f.slug, name: f.name, kind: 'VIRTUAL', digitalMode: 'MANUAL', currency: 'IRT',
    price: 2500, priceMinor: 2500n, stock: -1, active: true, approval: 'APPROVED',
  } })
  f.productId = product.id
  await db.walletAccount.create({ data: { userId: f.buyerId, currency: 'IRR', balanceMinor: 100000n } })
  await db.invoice.create({ data: {
    number: 'funnel-ui-' + tag, userId: f.buyerId, productId: product.id,
    status: 'PAID', paidAt: new Date(), saleSource: 'ONLINE', total: 2500, totalMinor: 2500n,
  } })
  fs.mkdirSync('var/professional', { recursive: true })
  fs.writeFileSync(fixturePath, JSON.stringify(f), { mode: 0o600 })
  console.log('Synthetic funnel product, buyer and analyst ready')
}

async function verify() {
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8'))
  const order = await db.order.findFirstOrThrow({ where: { userId: f.buyerId, productId: f.productId }, include: { invoice: true } })
  assert.equal(order.checkoutDevice, 'mobile')
  assert.equal(order.invoice?.status, 'PAID')
  assert.equal(await db.walletTx.count({ where: { orderId: order.id, type: 'PURCHASE' } }), 1)
  const counts = await db.analyticsDimension.findMany({ where: { dim: { startsWith: 'store-funnel-products:' }, value: String(f.productId) } })
  const sum = (stage) => counts.filter(row => row.dim === 'store-funnel-products:mobile:' + stage).reduce((total, row) => total + row.count, 0)
  assert(sum('view') >= 1)
  assert.equal(sum('cart'), 1)
  assert.equal(sum('review'), 1)
  console.log('Verified mobile product view, cart, review, immutable checkout device and one paid wallet purchase')
}

;(process.argv[2] === 'verify' ? verify() : seed())
  .catch(error => { console.error(error.message); process.exitCode = 1 })
  .finally(() => db.$disconnect())
