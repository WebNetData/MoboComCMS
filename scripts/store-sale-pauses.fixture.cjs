const fs = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient(), baseURL = 'http://localhost:3128', stamp = `sale-pauses-ui-${randomUUID()}`
const fixturePath = 'var/professional/sale-pauses.private.json'
async function main() {
  if (process.argv[2] === 'verify') {
    const f = JSON.parse(fs.readFileSync(fixturePath))
    const item = await db.product.findFirstOrThrow({ where: { id: f.productId, slug: f.slug } })
    assert.equal(item.onlineSalePauses, '[]')
    assert(item.active && item.stock === -1 && item.priceMinor === 2500n)
    const audit = await db.auditLog.findMany({ where: { actorUserId: f.adminId, targetType: 'product', targetId: String(f.productId), action: { in: ['catalog.product.sales.pause', 'catalog.product.sales.resume'] } }, orderBy: { id: 'asc' }, select: { action: true } })
    assert.deepEqual(audit.map(row => row.action), ['catalog.product.sales.pause', 'catalog.product.sales.resume'])
    assert.equal(await db.cartLine.count({ where: { cart: { userId: f.buyerId }, productId: f.productId } }), 2)
    assert.equal(await db.order.count({ where: { userId: f.buyerId } }), 0)
    console.log('Browser DB proof: pause/resume audited, cart kept, inventory and price intact')
    return
  }
  const f = { baseURL, slug: stamp }
  for (const [name, role] of [['buyer', 'CUSTOMER'], ['admin', 'ADMIN']]) {
    const user = await db.user.create({ data: {
      email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', name: `آزمایش ${name}`, role, status: 'ACTIVE',
      profileData: JSON.stringify({ firstName: 'آزمایش', lastName: 'فروش' }),
      smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
    } })
    f[name + 'Id'] = user.id
    f[name + 'Cookies'] = [{ url: baseURL, name: 'next-auth.session-token', value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role, email: user.email, authAt: Date.now() },
    }) }]
  }
  const product = await db.product.create({ data: {
    name: 'خدمت آزمایشی دو طرح', slug: stamp, kind: 'VIRTUAL', digitalMode: 'MANUAL', currency: 'IRT',
    price: 2500, priceMinor: 2500n, stock: -1, active: true, approval: 'APPROVED',
    variants: { create: ['اول', 'دوم'].map(name => ({ name: `طرح ${name}`, sku: `${stamp}-${name}`, price: 2500, priceMinor: 2500n, stock: -1 })) },
  }, include: { variants: { orderBy: { id: 'asc' } } } })
  f.productId = product.id
  f.variants = product.variants.map(row => ({ id: row.id, name: row.name }))
  await db.cart.create({ data: {
    userId: f.buyerId, token: stamp,
    lines: { create: { productId: product.id, variantKey: product.variants[0].id, quantity: 1 } },
  } })
  fs.mkdirSync('var/professional', { recursive: true })
  fs.writeFileSync(fixturePath, JSON.stringify(f), { mode: 0o600 })
  console.log('Synthetic pause fixture ready')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
