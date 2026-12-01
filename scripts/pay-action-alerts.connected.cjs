const assert = require('node:assert/strict')
const { randomUUID, randomBytes, createHash } = require('node:crypto')
const { NextRequest } = require('next/server')
async function main() {
  const f = await require('./pay-center.fixture.cjs')('action-alerts')
  const { db, pay, actors: [admin, , merchant], bank, gateway, terminal } = f
  const sourceIds = [], noticeIds = [], receiptIds = []
  let serial = 0
  try {
    await db.bankAccount.update({ where: { id: bank.id }, data: { accountNumber: '5900200000001', cardNumber: '7777777777777772' } })
    const template = { bankCode: 'bankmeli', sender: 'bankmeli', creditTemplate: 'CREDIT {amount} {account}', debitTemplate: 'DEBIT {amount} {account}', unit: 'IRR', calendar: 'GREGORIAN' }
    async function source() { const s = await pay.saveSmsSource(admin, { label: f.stamp + '-' + (++serial), bankAccountId: bank.id, template, format: 'FORWARDER_V1', active: true, verified: true }); sourceIds.push(s.source.id); return s }
    const receive = f.load('src/modules/billing/server/pay/sms/forwarder.ts').receiveForwardedSms
    async function message(s, text) { const result = await receive(s.source.id, Buffer.from(JSON.stringify({ sms: text, bank: 'bankmeli', token: s.secret }))); noticeIds.push(result.id); return result }
    const financial = async () => ({ payments: await db.payment.count(), wallets: await db.walletTx.count(), audits: await db.auditLog.count(), notices: await db.payBaleNotice.count(), jobs: await db.backgroundJob.count() })
    async function read() { const before = await financial(), alerts = await pay.payActionAlerts(admin); assert.deepEqual(await financial(), before, 'alerts only read existing facts'); return alerts.operational }
    await assert.rejects(pay.payActionAlerts(merchant), e => e.status === 403)
    await assert.rejects(async () => pay.payActionAlerts({ ...admin, machine: true }), e => e.status === 403)
    const s = await source()
    await message(s, 'Invalid bank text 1'); await message(s, 'Invalid bank text 2')
    assert.equal((await read()).rejectedSources.total, 0)
    await message(s, 'Invalid bank text 3')
    let view = await read()
    assert.equal(view.rejectedSources.total, 1)
    assert.equal(view.rejectedSources.items[0].received, 3)
    assert.equal(view.rejectedSources.items[0].rejected, 3)
    for (let i = 0; i < 4; i++) await message(s, `CREDIT ${9000000000 + i} 5900200000001`)
    view = await read()
    assert.equal(view.rejectedSources.total, 0, 'successful admissions lower the rolling rejection ratio')
    assert.equal(view.unmatchedSms.total, 4)
    assert.equal(view.unmatchedSms.items.every(item => !Object.hasOwn(item, 'paymentId')), true)
    assert.doesNotMatch(JSON.stringify(view), /5900200000001|7777777777777772|Invalid bank text/)
    assert.equal(JSON.stringify(view).includes(s.secret), false)
    const firstUnmatched = view.unmatchedSms.items[0]
    await pay.decideTransferReview(admin, { noticeId: firstUnmatched.noticeId, version: 0, action: 'dismiss', note: 'Synthetic evidence reviewed without financial posting' })
    assert.equal((await read()).unmatchedSms.total, 3)
    const scalar = await db.payBaleNotice.findUniqueOrThrow({ where: { id: firstUnmatched.noticeId } })
    const oldId = randomUUID(), hash = value => createHash('sha256').update(value).digest('hex')
    const past = new Date(Date.now() - 25 * 3600000)
    await db.payBaleNotice.create({ data: { ...scalar, id: oldId, messageId: (BigInt('0x' + hash(oldId).slice(0, 15)) + 1n).toString(), sourceEventId: hash(oldId), payloadHash: hash(oldId + '-payload'), bankFingerprint: hash(oldId + '-fingerprint'), receivedAt: past, sourceSentAt: past } })
    noticeIds.push(oldId)
    assert.equal((await read()).unmatchedSms.total, 3, 'out-of-window evidence is not a recent alert')
    // Accurate source count remains independent of the bounded example list.
    for (let i = 0; i < 9; i++) { const next = await source(); for (let j = 0; j < 3; j++) await message(next, 'Synthetic rejection ' + i + '-' + j) }
    view = await read()
    assert.equal(view.rejectedSources.total, 9)
    assert.equal(view.rejectedSources.items.length, 8)
    const rotated = await db.paySmsSource.findUniqueOrThrow({ where: { id: sourceIds[1] } })
    await pay.saveSmsSource(admin, { ...rotated, bankAccountId: bank.id, template, format: 'FORWARDER_V1', label: 'Rotated synthetic source' })
    assert.equal((await read()).rejectedSources.total, 8, 'old instance traffic cannot describe the current revision')
    async function reviewReceipt(ageMinutes) {
      const payment = await pay.createPayPayment(merchant, { terminalId: terminal.id, externalId: f.stamp + '-review-' + (++serial), amountRial: '100000', gatewayRef: 'db:' + gateway.id }, randomUUID())
      const row = await db.payPayment.findUniqueOrThrow({ where: { id: payment.id } })
      const secret = randomBytes(32).toString('base64url')
      const cipher = f.load('src/modules/providers/server/panel-credentials.ts').encryptPanelCredential
      const claim = await db.payPayment.updateMany({ where: { id: row.id, status: 'PENDING', payerSessionHash: '' }, data: { payerVerifiedAt: new Date(), payerSessionHash: createHash('sha256').update(secret).digest('hex'), payerSessionExpiresAt: new Date(Date.now() + 3600000), payerPhoneCiphertext: cipher('+989120000000'), payerPhoneLast4: '0000' } })
      assert.equal(claim.count, 1)
      const request = new NextRequest('https://mobocom.invalid/pay/' + row.id, { headers: { cookie: `pay_payer_${row.id}=${secret}` } })
      const started = await pay.startPayGateway(request, row.id, { gatewayRef: 'db:' + gateway.id })
      const receipt = await db.paymentReceipt.create({ data: { invoiceId: started.invoiceId, bankAccountId: bank.id, amountMinor: row.totalMinor, createdAt: new Date(Date.now() - ageMinutes * 60000) } })
      receiptIds.push(receipt.id)
      return { payment, receipt }
    }
    await reviewReceipt(29)
    assert.equal((await read()).delayedReview.total, 0)
    const pending = await reviewReceipt(31)
    view = await read()
    assert.equal(view.delayedReview.total, 1)
    assert.equal(view.delayedReview.items[0].paymentId, pending.payment.id)
    assert.equal(view.delayedReview.items[0].timeBasis, 'RECEIPT')
    await pay.reviewPayReceipt(admin, { id: pending.receipt.id, action: 'reject', note: 'Synthetic overdue receipt resolved' })
    assert.equal((await read()).delayedReview.total, 0)
    await f.put('extension.mobocom-pay.state.v1', '{"enabled":false,"settings":{}}')
    await assert.rejects(pay.payActionAlerts(admin), e => e.status === 404)
    console.log('Operational alerts: rolling rejection ratio/revision/count cap, unmatched exact evidence and resolution, review age and read-only/access rules passed')
  } catch (error) { console.error('Operational alert assertion:', error); throw error } finally {
    if (noticeIds.length) {
      await db.backgroundJob.deleteMany({ where: { kind: 'pay.transfer-match', OR: noticeIds.map(id => ({ payload: { contains: id } })) } })
      await db.$transaction(async tx => {
        await tx.$executeRawUnsafe('ALTER TABLE "PayTransferReview" DISABLE TRIGGER "PayTransferReview_guard"')
        try { await tx.payTransferReview.deleteMany({ where: { noticeId: { in: noticeIds } } }) }
        finally { await tx.$executeRawUnsafe('ALTER TABLE "PayTransferReview" ENABLE TRIGGER "PayTransferReview_guard"') }
      })
      await db.payBaleNotice.deleteMany({ where: { id: { in: noticeIds } } })
    }
    if (receiptIds.length) await db.paymentReceipt.deleteMany({ where: { id: { in: receiptIds } } })
    if (sourceIds.length) await db.paySmsSource.deleteMany({ where: { id: { in: sourceIds } } })
    await f.cleanup()
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
