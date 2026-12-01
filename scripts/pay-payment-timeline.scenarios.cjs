const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

function assertOrdered(timeline) {
  assert.ok(timeline.length > 0)
  assert.equal(new Set(timeline.map(event => event.id)).size, timeline.length)
  assert.ok(timeline.length <= 60)
  assert.ok(timeline.every(event => new Date(event.at).toISOString() === event.at))
  assert.deepEqual(timeline, [...timeline].sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)))
}

async function assertBankTimeline({ prisma, facts, maskedFacts, paymentId, committed, submittedReceipt }) {
  const { timeline, delivery } = facts.followup
  assertOrdered(timeline)
  assert.deepEqual(maskedFacts.followup.timeline, timeline, 'scoped Pay manager sees the same non-contact timeline')
  assert.equal(timeline.find(event => event.kind === 'PAYMENT_CREATED').at, facts.createdAt)
  assert.deepEqual(
    timeline.find(event => event.kind === 'INVOICE_ISSUED'),
    { id: 'invoice:' + paymentId, kind: 'INVOICE_ISSUED', number: committed.invoice.number, at: committed.invoice.issuedAt.toISOString() },
  )
  assert.equal(timeline.find(event => event.kind === 'RECEIPT_SUBMITTED' && event.receiptId === submittedReceipt.id).at, submittedReceipt.createdAt.toISOString())
  assert.ok(timeline.some(event => event.kind === 'BANK_EVIDENCE' && event.id === 'evidence:' + committed.noticeId && event.source === 'SMS' && event.relationship === 'MATCHED'))
  assert.ok(timeline.some(event => event.kind === 'PAYMENT_CONFIRMED' && event.method === 'AUTO' && event.at === facts.confirmedAt))
  const payment = await prisma.payPayment.findUniqueOrThrow({ where: { id: paymentId }, include: { walletTx: true } })
  assert.equal(delivery.wallet, 'POSTED')
  assert.deepEqual(timeline.find(event => event.kind === 'WALLET_CREDIT'), {
    id: 'wallet:' + payment.walletTxId, kind: 'WALLET_CREDIT', at: payment.walletTx.createdAt.toISOString(),
    transactionId: payment.walletTxId, amountMinor: payment.walletTx.amountMinor.toString(), currency: payment.walletTx.currency,
  })
  assert.doesNotMatch(JSON.stringify({ timeline, delivery }), /989120009999|secretCiphertext|payerPhoneCiphertext|انتقالي/)
}

async function assertBotTimeline({ db, pay, actor, paymentId, deliveryRow }) {
  const get = async () => (await pay.adminPayPaymentDetails(actor, paymentId)).followup
  const before = await get()
  assertOrdered(before.timeline)
  assert.equal(before.delivery.bot.status, deliveryRow.status)
  assert.equal(before.delivery.bot.attempts, deliveryRow.attempts)
  assert.ok(before.timeline.some(event => event.kind === 'BOT_EVENT' && event.action === 'result' && event.status === deliveryRow.status))
  if (deliveryRow.status === 'UNKNOWN') {
    assert.ok(before.timeline.some(event => event.kind === 'PAYMENT_CONFIRMED'))
    assert.ok(!before.timeline.some(event => event.kind === 'BOT_EVENT' && event.status === 'SENT'))
  }
  const canary = 'private-timeline-' + randomUUID()
  const ids = []
  try {
    // Historical metadata has no schema. Read only known status/code fields and their accepted values.
    const now = new Date(Date.now() + 3000)
    for (let index = 0; index < 14; index++) {
      const { id } = await db.auditLog.create({ data: {
        actorUserId: actor.id, actorEmail: actor.email, targetType: 'mobocom-pay', targetId: deliveryRow.id,
        action: 'mobocom-pay.bot.result', createdAt: now,
        metadata: JSON.stringify({ paymentId, code: canary, status: canary, attempt: canary, httpStatus: canary, body: canary, token: canary }),
      } })
      ids.push(id)
    }
    const { timeline, delivery } = await get()
    assertOrdered(timeline)
    const botItems = timeline.filter(event => event.kind === 'BOT_EVENT')
    assert.equal(botItems.length, 12, 'bot attempt audit query is bounded')
    assert.deepEqual(new Set(botItems.map(event => event.id)), new Set(ids.slice(-12).map(id => 'bot-audit:' + id)))
    assert.ok(botItems.every(event => event.code === null && event.status === null && event.attempt === null && event.httpStatus === null))
    assert.ok(!JSON.stringify({ timeline, delivery }).includes(canary))
    assert.doesNotMatch(JSON.stringify({ timeline, delivery }), /merchant\.invalid|independent-bot-payment-secret|989120001111|customerContactCiphertext/)
  } finally {
    if (ids.length) await db.auditLog.deleteMany({ where: { id: { in: ids } } })
  }
}

async function assertWebhookTimeline({ db, pay, actor, paymentId, secrets = [] }) {
  const row = await db.payWebhookDelivery.findUniqueOrThrow({
    where: { paymentId }, include: { history: { orderBy: { number: 'desc' }, take: 10 } },
  })
  const { timeline, delivery } = (await pay.adminPayPaymentDetails(actor, paymentId)).followup
  assertOrdered(timeline)
  assert.equal(delivery.wallet, 'POSTED')
  assert.equal(delivery.webhook.status, row.status)
  assert.equal(delivery.webhook.attempts, row.attempts)
  const attempts = timeline.filter(event => event.kind === 'WEBHOOK_ATTEMPT')
  assert.equal(attempts.length, row.history.length)
  for (const stored of row.history) {
    const event = attempts.find(item => item.number === stored.number)
    assert.equal(event.id, 'webhook:' + stored.id)
    assert.equal(event.status, stored.status)
    assert.equal(event.at, (stored.finishedAt ?? stored.startedAt).toISOString())
    assert.equal(event.httpStatus, stored.httpStatus)
  }
  const serialized = JSON.stringify({ timeline, delivery })
  for (const value of [...secrets, row.url, row.secretCiphertext, row.payloadJson, ...row.history.map(attempt => attempt.token)]) {
    if (value) assert.ok(!serialized.includes(value), 'delivery details exclude outbound URL, token, body and secrets')
  }
}

module.exports = { assertBankTimeline, assertBotTimeline, assertWebhookTimeline }
