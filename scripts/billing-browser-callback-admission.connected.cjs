// Browser-return handlers with synthetic provider responses and real PostgreSQL.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const sourceLoader = require('./connected-source-loader.cjs')

const database = URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null
assert.ok(database?.protocol === 'postgresql:' && /^\/mobocom_billing_callback_test_[a-z0-9_]+$/.test(database.pathname),
  'Use a disposable mobocom_billing_callback_test_* PostgreSQL database')

const db = new PrismaClient()
const calls = []
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/modules/sms/server/sms': { notifyAdmins: async () => {} },
  '@/modules/referrals/server/referrals': { awardReferralForInvoice: async () => {} },
  '@/modules/billing/infrastructure/installments': {
    verifyInstallment: async (_credentials, ref) => { calls.push(['verify', ref]); return { ok: true } },
    settleInstallment: async (_credentials, ref) => { calls.push(['settle', ref]); return { ok: true } },
    revertInstallment: async () => { throw new Error('Unexpected revert') },
  },
})
const mellat = load('src/modules/billing/server/http/payment/mellat.ts')
const installment = load('src/modules/billing/server/http/payment/installment.ts')
const provider = { params: Promise.resolve({ provider: 'azki' }) }
const tag = `cb-${randomUUID().replaceAll('-', '')}`
const origin = 'http://localhost'
const limit = 64 * 1024

function request(path, body, headers = {}) {
  return new NextRequest(new URL(path, origin), body === undefined ? undefined : {
    method: 'POST', body, headers, duplex: 'half',
  })
}

async function snapshot() {
  return Promise.all([
    db.webhookLog.count({ where: { source: { in: ['mellat', 'azki'] } } }),
    db.webhookInbox.count({ where: { provider: { in: ['MELLAT', 'AZKI'] } } }),
    db.invoice.count(), db.payment.count(),
  ])
}

async function main() {
  const installmentPath = `/api/payment/installment/azki/callback?ref=${tag}`
  const mellatPath = '/api/payment/mellat/callback'
  for (const [path, post] of [
    [mellatPath, mellat.POST_callback],
    [installmentPath, (req) => installment.POST_installmentCallback(req, provider)],
  ]) {
    const before = await snapshot()
    const type = { 'content-type': 'application/x-www-form-urlencoded' }
    assert.equal((await post(request(path, '', { ...type, 'content-length': String(limit + 1) }))).status, 413)
    let cancelled = false
    const streamed = new ReadableStream({
      start(controller) { controller.enqueue(Buffer.alloc(limit)); controller.enqueue(Buffer.alloc(1)) },
      cancel() { cancelled = true },
    })
    assert.equal((await post(request(path, streamed, type))).status, 413)
    assert.equal(cancelled, true)
    const interrupted = new ReadableStream({ start(controller) { controller.error(new Error('Fixture stream interrupted')) } })
    assert.equal((await post(request(path, interrupted, type))).status, 400)
    assert.deepEqual(await snapshot(), before)
    assert.equal(calls.length, 0)
  }

  const user = await db.user.create({ data: { email: `${tag}@example.invalid`, passwordHash: '!' } })
  const gateway = await db.gateway.create({ data: { name: tag, provider: 'AZKI', active: false } })
  const invoice = await db.invoice.create({ data: {
    number: tag, gatewayId: gateway.id, userId: user.id, currency: 'IRR', totalMinor: 10000n,
    providerTxnId: `${tag}-token`, status: 'UNPAID',
  } })
  const landing = (response) => new URL(response.headers.get('location'))
  const failures = [
    await installment.POST_installmentCallback(request(installmentPath, JSON.stringify({ failed: 1 }), { 'content-type': 'application/json' }), provider),
    await installment.POST_installmentCallback(request(installmentPath, new URLSearchParams({ failed: '1' })), provider),
  ]
  const cancel = new FormData()
  cancel.append('failed', '1')
  failures.push(await installment.POST_installmentCallback(request(installmentPath, cancel), provider))
  for (const response of failures) {
    assert.equal(response.status, 303)
    assert.equal(landing(response).pathname, `/invoice/${tag}`)
    assert.equal(landing(response).searchParams.get('failed'), '1')
  }
  assert.equal(calls.length, 0)

  // An empty POST may still carry an approved legacy return in its query.
  const approved = await installment.POST_installmentCallback(request(installmentPath, ''), provider)
  assert.equal(approved.status, 303)
  assert.equal(landing(approved).pathname, `/invoice/${tag}`)
  assert.equal(landing(approved).search, '')
  assert.deepEqual(calls.map(([action]) => action), ['verify', 'settle'])
  const paid = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })
  assert.equal(paid.status, 'PAID')
  assert.equal(paid.paidAmountMinor, 10000n)
  const replay = await installment.GET_installmentCallback(request(installmentPath), provider)
  assert.equal(replay.headers.get('location'), approved.headers.get('location'))
  assert.equal(calls.length, 2)
  assert.equal(await db.webhookInbox.count({ where: { provider: 'AZKI', eventKey: invoice.providerTxnId, status: 'DONE' } }), 1)
  assert.equal(await db.payment.count({ where: { invoiceId: paid.id, status: 'CONFIRMED' } }), 1)

  const localizedNumber = tag + '-en'
  const order = await db.order.create({ data: { userId: user.id, gatewayId: gateway.id, provider: 'azki',
    totalAmount: 10_000, totalMinor: 10_000n, currency: 'IRR', status: 'PENDING', idempotencyKey: localizedNumber,
    meta: '{"checkoutResultLocale":"en"}' } })
  const localized = await db.invoice.create({ data: { number: localizedNumber, orderId: order.id, gatewayId: gateway.id, userId: user.id,
    currency: 'IRR', totalMinor: 10_000n, providerTxnId: localizedNumber + '-token', status: 'UNPAID' } })
  const localizedPath = `/api/payment/installment/azki/callback?ref=${localizedNumber}&locale=fa`
  const cancelled = await installment.POST_installmentCallback(request(localizedPath, new URLSearchParams({ failed: '1' })), provider)
  const cancelledTarget = landing(cancelled)
  assert.equal(cancelledTarget.pathname, '/payment/result')
  assert.equal(cancelledTarget.searchParams.get('order'), String(order.id))
  assert.equal(cancelledTarget.searchParams.get('locale'), 'en')
  assert.equal(cancelledTarget.searchParams.get('failed'), '1')
  assert.equal(calls.length, 2)
  const localizedSuccess = await installment.GET_installmentCallback(request(localizedPath), provider)
  assert.equal(landing(localizedSuccess).search, `?order=${order.id}&locale=en`)
  assert.equal(await db.payment.count({ where: { invoiceId: localized.id, status: 'CONFIRMED', amountMinor: 10_000n } }), 1)
  assert.equal(calls.length, 4)

  const getMellat = await mellat.GET_callback(request(mellatPath))
  assert.equal(getMellat.status, 303)
  assert.equal(landing(getMellat).pathname, '/')
  console.log('Browser callback admission: Mellat and installment limits, three encodings, cancellation, legacy query, redirects and replay passed')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.webhookLog.deleteMany({ where: { source: 'azki', payload: { contains: tag } } })
    await db.webhookInbox.deleteMany({ where: { provider: 'AZKI', eventKey: { in: [`${tag}-token`, `${tag}-en-token`] } } })
    await db.payment.deleteMany({ where: { invoice: { number: { in: [tag, tag + '-en'] } } } })
    await db.invoice.deleteMany({ where: { number: { in: [tag, tag + '-en'] } } })
    await db.order.deleteMany({ where: { idempotencyKey: tag + '-en' } })
    await db.gateway.deleteMany({ where: { name: tag } })
    await db.user.deleteMany({ where: { email: `${tag}@example.invalid` } })
  } finally { await db.$disconnect() }
})
