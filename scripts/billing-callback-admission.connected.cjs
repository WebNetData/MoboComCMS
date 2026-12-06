// Native callback acceptance against a disposable PostgreSQL database. No provider traffic.
const assert = require('node:assert/strict')
const { createHmac, randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const sourceLoader = require('./connected-source-loader.cjs')

const database = URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null
assert.ok(database?.protocol === 'postgresql:' && /^\/mobocom_billing_callback_test_[a-z0-9_]+$/.test(database.pathname),
  'Use a disposable mobocom_billing_callback_test_* PostgreSQL database')

const db = new PrismaClient()
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/modules/sms/server/sms': { notifyAdmins: async () => {} },
  '@/modules/referrals/server/referrals': { awardReferralForInvoice: async () => {} },
})
const tag = `callback-admission-${randomUUID()}`
const fixtureSecret = randomUUID()
const limit = 64 * 1024
const routes = Object.fromEntries(['frenzyex', 'plisio'].map((name) => [
  name, load(`src/modules/billing/server/http/payment/${name}/webhook/route.ts`).POST,
]))

function request(name, body, headers = {}) {
  return new NextRequest(`http://localhost/api/payment/${name}/webhook`, {
    method: 'POST', body, headers, duplex: 'half',
  })
}

function signedFrenzy(raw) {
  return { 'content-type': 'application/json', 'x-frenzy-signature': createHmac('sha256', fixtureSecret).update(raw).digest('hex') }
}

function signedPlisio(fields) {
  const sorted = Object.fromEntries(Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)))
  return { ...fields, verify_hash: createHmac('sha1', fixtureSecret).update(JSON.stringify(sorted)).digest('hex') }
}

async function unchanged() {
  return Promise.all([
    db.webhookLog.count({ where: { source: { in: ['frenzyex', 'plisio'] } } }),
    db.webhookInbox.count({ where: { provider: { in: ['FRENZYEX', 'PLISIO'] } } }),
    db.invoice.count(), db.payment.count(), db.walletTx.count(), db.fulfillmentJob.count(),
  ])
}

async function main() {
  for (const [name, post] of Object.entries(routes)) {
    const before = await unchanged()
    const contentType = name === 'plisio' ? 'application/x-www-form-urlencoded' : 'application/json'
    assert.equal((await post(request(name, '', { 'content-type': contentType, 'content-length': String(limit + 1) }))).status, 413)
    const data = Buffer.alloc(limit + 1, 0x20)
    let closed = false
    const body = new ReadableStream({
      start(controller) { controller.enqueue(data.subarray(0, limit)); controller.enqueue(data.subarray(limit)) },
      cancel() { closed = true },
    })
    assert.equal((await post(request(name, body, { 'content-type': contentType }))).status, 413)
    assert.ok(closed, 'Body reader cancels when the limit is reached')
    const interrupted = new ReadableStream({ start(controller) { controller.error(new Error('Fixture stream interrupted')) } })
    assert.equal((await post(request(name, interrupted, { 'content-type': contentType }))).status, 400)
    assert.deepEqual(await unchanged(), before, 'Rejected admission never reaches billing persistence')
  }

  const gateways = await Promise.all(['FRENZYEX', 'PLISIO'].map((provider) => db.gateway.create({
    data: { name: tag, provider, secretKey: fixtureSecret, active: false },
  })))
  const frenzyEvent = JSON.stringify({ event: 'payment.test', request_id: tag, order_ref: 'آزمایشی' })
  const exact = Buffer.concat([Buffer.from(frenzyEvent), Buffer.alloc(limit - Buffer.byteLength(frenzyEvent), ' ')])
  const callback = await routes.frenzyex(request('frenzyex', exact, signedFrenzy(exact)))
  assert.equal(callback.status, 200)
  assert.deepEqual(await callback.json(), { received: true, test: true })
  const altered = Buffer.from(exact)
  altered[altered.length - 1] = 0x09
  assert.equal((await routes.frenzyex(request('frenzyex', altered, signedFrenzy(exact)))).status, 401)

  const user = await db.user.create({ data: { email: `${tag}@example.invalid`, passwordHash: '!' } })
  const requestId = `${tag}-frenzy`
  const frenzyInvoice = await db.invoice.create({ data: {
    number: requestId, userId: user.id, gatewayId: gateways[0].id, currency: 'TMN', status: 'UNPAID',
    totalMinor: 1000n, providerTxnId: requestId,
  } })
  await db.payment.create({ data: {
    userId: user.id, invoiceId: frenzyInvoice.id, provider: 'FRENZYEX', providerTxnId: requestId,
    amountMinor: 1000n, currency: 'TMN', status: 'PENDING',
  } })
  const paid = JSON.stringify({
    event: 'payment.completed', status: 'paid', request_id: requestId, order_ref: frenzyInvoice.number,
    price_amount: '1000', price_currency: 'TMN',
  })
  for (const duplicate of [false, true]) {
    const result = await routes.frenzyex(request('frenzyex', paid, signedFrenzy(paid)))
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { received: true, duplicate })
  }
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: frenzyInvoice.id } })).status, 'PAID')
  assert.equal(await db.payment.count({ where: { invoiceId: frenzyInvoice.id, status: 'CONFIRMED' } }), 1)

  const invoice = await db.invoice.create({ data: {
    number: tag, userId: user.id, gatewayId: gateways[1].id, currency: 'USD', status: 'UNPAID', totalMinor: 1000n,
  } })
  const fields = signedPlisio({
    txn_id: tag, order_number: invoice.number, status: 'pending', source_currency: 'USD', source_amount: '10.00',
  })
  const encodings = [
    [JSON.stringify(fields), { 'content-type': 'application/json' }],
    [new URLSearchParams(fields), {}],
    [new FormData(), {}],
  ]
  for (const [key, value] of Object.entries(fields)) encodings[2][0].append(key, value)
  for (const [index, [body, headers]] of encodings.entries()) {
    const response = await routes.plisio(request('plisio', body, headers))
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), index === 0 ? { received: true } : { received: true, duplicate: true })
  }
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status, 'UNPAID')
  assert.equal(await db.webhookInbox.count({ where: { eventKey: `${tag}:pending`, status: 'DONE' } }), 1)
  assert.equal(await db.payment.count({ where: { invoiceId: invoice.id, provider: 'PLISIO' } }), 1)
  const completed = JSON.stringify(signedPlisio({
    txn_id: tag, order_number: invoice.number, status: 'completed', source_currency: 'USD', source_amount: '10.00',
  }))
  const completedResponse = await routes.plisio(request('plisio', completed, { 'content-type': 'application/json' }))
  assert.equal(completedResponse.status, 200)
  const settled = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })
  assert.equal(settled.status, 'PAID')
  assert.equal(settled.paidAmountMinor, 1000n)
  const recorded = await unchanged()
  const duplicateResponse = await routes.plisio(request('plisio', completed, { 'content-type': 'application/json' }))
  assert.deepEqual(await duplicateResponse.json(), { received: true, duplicate: true })
  assert.deepEqual((await unchanged()).slice(1), recorded.slice(1), 'A replay only adds the existing delivery log')
  console.log('Callback admission: length and stream limits, interrupted reads, raw signatures, three Plisio encodings, both settlements and replay passed')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.webhookLog.deleteMany({ where: { payload: { contains: tag } } })
    await db.webhookInbox.deleteMany({ where: { eventKey: { startsWith: tag } } })
    await db.payment.deleteMany({ where: { invoice: { number: { startsWith: tag } } } })
    await db.invoice.deleteMany({ where: { number: { startsWith: tag } } })
    await db.gateway.deleteMany({ where: { name: tag } })
    await db.user.deleteMany({ where: { email: `${tag}@example.invalid` } })
  } finally { await db.$disconnect() }
})
