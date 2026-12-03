const fs = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { encode } = require('next-auth/jwt')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const baseURL = 'http://localhost:3128', key = 'store.merchandising.v1', stamp = `accounts-browser-${randomUUID()}`
const file = 'var/professional/accounts.private.json'
async function main() {
  if (process.argv[2] === 'verify') {
    const f = JSON.parse(fs.readFileSync(file, 'utf8'))
    const order = await db.order.findFirstOrThrow({
      where: { id: f.orderId, userId: f.buyerId, status: 'PAID', productId: f.productId },
      include: { invoice: true, productDelivery: true, lines: { orderBy: { line: 'asc' }, include: { delivery: true } } },
    })
    assert.equal(order.totalMinor, 5000n)
    assert.equal(order.invoice.walletAppliedMinor, 5000n)
    assert.equal(order.productDelivery.status, 'PENDING')
    assert(order.lines[0].delivery)
    assert.equal(order.lines[1].delivery, null)
    const requests = await db.orderSecureRequest.findMany({ where: { orderId: order.id }, orderBy: { lineId: 'asc' } })
    assert.equal(requests.length, 2)
    assert.equal(requests[0].lineId, order.lines[0].id)
    assert.equal(requests[0].status, 'CANCELLED')
    assert.equal(requests[0].encryptedValue, '')
    assert.equal(requests[1].lineId, order.lines[1].id)
    assert.equal(requests[1].status, 'ANSWERED')
    assert(requests[1].encryptedValue && !requests[1].encryptedValue.includes('036655'))
    assert.equal(await db.walletTx.count({ where: { orderId: order.id, type: 'PURCHASE' } }), 1)
    assert.equal(await db.cartLine.count({ where: { cart: { userId: f.buyerId } } }), 0)
    console.log('Browser DB proof: paid snapshot, emptied cart, one delivered account, only its reply erased')
    const original = f.setting
    const row = await db.setting.findUniqueOrThrow({ where: { key } })
    assert.deepEqual(JSON.parse(row.value), { ...JSON.parse(original || '{}'), independentAccountsEnabled: true })
    if (original === null) await db.setting.deleteMany({ where: { key, value: row.value } })
    else await db.setting.updateMany({ where: { key, value: row.value }, data: { value: original } })
    return
  }
  if (process.argv[2] === 'assign') {
    const f = JSON.parse(fs.readFileSync(file, 'utf8'))
    const orderId = Number(process.argv[3])
    const order = await db.order.findFirstOrThrow({ where: { id: orderId, userId: f.buyerId, status: 'PAID', productId: f.productId }, include: { lines: { orderBy: { line: 'asc' } } } })
    assert.equal(order.lines.length, 2)
    assert.deepEqual(order.lines.map(x => x.accountLabel), ['حساب ۱','حساب ۲'])
    assert.equal(order.totalMinor, 5000n)
    assert.equal(await db.walletTx.count({ where: { orderId, type: 'PURCHASE' } }), 1)
    await db.order.updateMany({ where: { id: orderId, userId: f.buyerId, status: 'PAID', assigneeId: order.assigneeId }, data: { assigneeId: f.adminId } })
    f.orderId = orderId
    f.lineIds = order.lines.map(x => x.id)
    fs.writeFileSync(file, JSON.stringify(f), { mode: 0o600 })
    console.log('Browser purchase verified and assigned to synthetic expert')
    return
  }
  const f = { baseURL }
  for (const [name, role] of [['buyer', 'CUSTOMER'], ['admin', 'ADMIN']]) {
    const row = await db.user.create({ data: {
      email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', name: `آزمایش ${name}`,
      profileData: JSON.stringify({ firstName: 'آزمایش', lastName: 'حساب' }), role, status: 'ACTIVE',
      smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
    } })
    f[name + 'Id'] = row.id
    f[name + 'Cookies'] = [{ name: 'next-auth.session-token', url: baseURL, value: await encode({
      secret: process.env.NEXTAUTH_SECRET, token: { uid: String(row.id), sub: String(row.id), role, email: row.email, authAt: Date.now() },
    }) }]
  }
  const { id, slug } = await db.product.create({ data: {
    slug: stamp, name: 'خدمت آزمایشی برای دو حساب', kind: 'VIRTUAL', digitalMode: 'MANUAL',
    active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT', stock: -1, maxPerOrder: 3,
    orderFields: JSON.stringify([{ key: 'account', label: 'ایمیل حساب آزمایشی', kind: 'email', required: true }, { key: 'password', label: 'رمز حساب آزمایشی', kind: 'secret', required: true }]),
  } })
  f.productId = id; f.slug = slug
  await db.walletAccount.create({ data: { userId: f.buyerId, currency: 'IRR', balanceMinor: 100000n } })
  f.setting = (await db.setting.findUnique({ where: { key } }))?.value ?? null
  const value = JSON.stringify({ ...JSON.parse(f.setting || '{}'), independentAccountsEnabled: true })
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  fs.writeFileSync(file, JSON.stringify(f), { mode: 0o600 })
  console.log('Synthetic browser fixture ready')
}
main().catch(e => { console.error(e.message); process.exitCode = 1 }).finally(() => db.$disconnect())
