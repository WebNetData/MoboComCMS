// Run only inside the task-owned disposable /task database, as its non-root user.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
const db = new PrismaClient()
const file = '/task/var/professional/recovery.private.json'
const baseURL = 'http://localhost:3128'

async function setup() {
  assert(process.env.NEXTAUTH_SECRET, 'fixture needs the local session secret')
  for (const [key,value] of [['shipping.carriers.v1',JSON.stringify({enabled:false})],['store.delivery.v1',JSON.stringify({enabled:false})]]) await db.setting.upsert({where:{key},create:{key,value},update:{value}})
  const stamp = `recovery-${randomUUID()}`
  const fixture = { baseURL, cases: {} }
  for (const kind of ['cart', 'product']) {
    const user = await db.user.create({ data: { email: `${stamp}-${kind}@example.invalid`, name: 'خریدار آزمایشی', profileData: JSON.stringify({ firstName: 'خریدار', lastName: 'آزمایشی' }), passwordHash: 'synthetic-only', role: 'CUSTOMER', smsAlerts: false, emailAlerts: false, pushAlerts: false } })
    const product = await db.product.create({ data: { name: kind === 'cart' ? 'خدمت آزمایشی بازیابی' : 'کالای آزمایشی بازیابی', slug: `${stamp}-${kind}`, kind: kind === 'cart' ? 'VIRTUAL' : 'PHYSICAL', digitalMode: 'MANUAL', price: 4000, priceMinor: 4000n, currency: 'IRT', stock: kind === 'cart' ? -1 : 10, active: true, approval: 'APPROVED' } })
    await db.walletAccount.create({ data: { userId: user.id, currency: 'IRR', balanceMinor: 1000000n } })
    if (kind === 'cart') await db.cart.create({ data: { userId: user.id, token: `${stamp}-cart`, lines: { create: { productId: product.id, quantity: 1 } } } })
    else await db.userAddress.create({ data: { userId: user.id, title: 'نشانی آزمایشی', recipient: 'خریدار آزمایشی', mobile: '09120000000', province: 'تهران', city: 'تهران', address: 'خیابان آزمایشی', postalCode: '1234567890', isDefault: true } })
    const token = await encode({ secret: process.env.NEXTAUTH_SECRET, token: { uid: String(user.id), sub: String(user.id), role: user.role, email: user.email, authAt: Date.now() } })
    fixture.cases[kind] = { userId: user.id, productId: product.id, slug: product.slug, cookies: [{ name: 'next-auth.session-token', url: baseURL, value: token }] }
  }
  fs.writeFileSync(file, JSON.stringify(fixture), { mode: 0o600 })
  console.log('Synthetic recovery fixture ready; private session data withheld')
}
async function verify() {
  const fixture = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const [kind, entry] of Object.entries(fixture.cases)) {
    const orders = await db.order.findMany({ where: { userId: entry.userId } })
    assert.equal(orders.length, 1, `${kind}: expected exactly one order`)
    const invoices = await db.invoice.findMany({ where: { userId: entry.userId } })
    assert.equal(invoices.length, 1, `${kind}: expected exactly one invoice`)
    assert.equal(invoices[0].orderId, orders[0].id, `${kind}: invoice does not belong to order`)
    const debits = await db.walletTx.findMany({ where: { userId: entry.userId, type: 'PURCHASE', amountMinor: { lt: 0 } } })
    assert.equal(debits.length, 1, `${kind}: expected exactly one wallet debit`)
    assert.equal(debits[0].orderId, orders[0].id, `${kind}: debit does not belong to order`)
    console.log(`${kind}: one order, invoice and wallet debit verified`)
  }
}
;(process.argv[2] === 'verify' ? verify() : setup()).catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
