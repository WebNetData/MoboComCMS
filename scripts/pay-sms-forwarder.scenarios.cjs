// Extends the existing disposable collection harness; uses its cleanup/clock and canonical owners.
const assert = require('node:assert/strict')
module.exports = async function forwarderScenarios(h) {
  const { prisma, load, admin, secondAdmin, limitedEditor, bank, gateway, invoice, prepare, quotes, upload, receiveTimestamped, envelope, sources, clock } = h
  const { saveSmsSource, smsSources } = load('src/modules/billing/server/pay/sms/admin.ts')
  const { receiveForwardedSms } = load('src/modules/billing/server/pay/sms/forwarder.ts')
  const { receiveSmsNotice } = load('src/modules/billing/server/pay/sms/intake.ts')
  const { changeBaleCheckout } = load('src/modules/billing/server/pay/bale/collection-view.ts')
  const { reviewCollectionReceipt } = load('src/modules/billing/server/pay/bale/collection-receipts.ts')
  const { NextRequest } = require('next/server')
  const template = { bankCode: 'bankmeli', sender: 'bankmeli', creditTemplate: 'CREDIT {amount}', debitTemplate: 'DEBIT {amount}', unit: 'IRR', calendar: 'GREGORIAN' }
  const settings = { label: 'Synthetic three-field source', bankAccountId: bank.id, template, format: 'FORWARDER_V1', verified: true, active: true }
  const credentialKey = process.env.PANEL_CREDENTIAL_KEY
  delete process.env.PANEL_CREDENTIAL_KEY
  try { await assert.rejects(saveSmsSource(admin, settings), error => error.status === 503) }
  finally { process.env.PANEL_CREDENTIAL_KEY = credentialKey }
  const created = await saveSmsSource(admin, settings)
  sources.push(created.source.id)
  assert.match(created.secret, /^[A-Za-z0-9_-]{43}$/)
  const where = { id: created.source.id }
  const original = await prisma.paySmsSource.findUniqueOrThrow({ where })
  assert.equal(original.secretCiphertext.includes(created.secret), false)
  assert.equal(JSON.stringify(await smsSources(admin)).includes(created.secret), false)
  const update = { ...settings, id: original.id, version: original.version }
  const noChange = await saveSmsSource(secondAdmin, update)
  assert.equal(noChange.source.version, original.version)
  assert.equal(noChange.secret, undefined)
  assert.equal((await smsSources(limitedEditor)).items.find(item => item.id === original.id).canEdit, false)
  // An old account's source must remain discoverable beyond the global recent list.
  const listBank = await prisma.bankAccount.create({ data: { bankName: 'Synthetic list pagination', holderName: 'Synthetic list pagination', collectionUse: 'MOBOCOM_PAY', accountNumber: '9090909090909', active: true } })
  const noiseIds = Array.from({ length: 101 }, () => require('node:crypto').randomUUID())
  try {
    await prisma.paySmsSource.createMany({ data: noiseIds.map(id => ({ id, label: 'Synthetic list source', ownerUserId: admin.id, bankAccountId: listBank.id, bankCode: original.bankCode, templateJson: original.templateJson, secretCiphertext: original.secretCiphertext, active: false, verified: false, createdAt: new Date(original.createdAt.getTime() + 1000) })) })
    const recent = await smsSources(admin)
    assert.equal(recent.items.length, 100)
    assert.equal(recent.truncated, true)
    assert.equal(recent.items.some(item => item.id === original.id), false)
    const scoped = await smsSources(limitedEditor, String(bank.id))
    assert.equal(scoped.items.some(item => item.id === original.id), true)
    assert.equal(scoped.items.every(item => item.bankAccountId === bank.id), true)
    assert.equal(scoped.items.find(item => item.id === original.id).canEdit, false)
    assert.equal(JSON.stringify(scoped).includes(created.secret), false)
    for (const invalid of ['', '-1', '1.5', '1e2', '2147483648']) await assert.rejects(smsSources(admin, invalid), error => error.status === 422)
  } finally {
    await prisma.paySmsSource.deleteMany({ where: { id: { in: noiseIds } } })
    await prisma.bankAccount.delete({ where: { id: listBank.id } })
  }
  await assert.rejects(saveSmsSource(limitedEditor, { ...update, label: 'Denied' }), error => error.status === 403)
  const edited = await saveSmsSource(secondAdmin, { ...update, label: 'Edited by second admin' })
  await assert.rejects(saveSmsSource(admin, update), error => error.status === 409)
  assert.equal(edited.secret, undefined)
  assert.equal(edited.source.version, original.version + 1)
  const saved = await prisma.paySmsSource.findUniqueOrThrow({ where })
  assert.equal(saved.ownerUserId, admin.id)
  assert.equal(saved.secretCiphertext, original.secretCiphertext)
  const damaged = await prisma.paySmsSource.update({ where, data: { templateJson: '{}', version: { increment: 1 } } })
  assert.equal((await smsSources(secondAdmin)).items.find(item => item.id === original.id).template, null)
  await prisma.bankAccount.update({ where: { id: bank.id }, data: { active: false } })
  let paused
  try {
    await assert.rejects(saveSmsSource(secondAdmin, { ...update, version: damaged.version }), error => error.status === 409)
    paused = await saveSmsSource(secondAdmin, { ...update, version: damaged.version, active: false })
    assert.equal(paused.source.active, false)
    assert.equal(paused.source.format, 'FORWARDER_V1')
  } finally {
    await prisma.bankAccount.update({ where: { id: bank.id }, data: { active: true } })
  }
  const resumed = await saveSmsSource(admin, { ...update, version: paused.source.version })
  const body = amount => ({ sms: `CREDIT ${amount}`, bank: 'bankmeli', token: created.secret })
  const receive = async input => receiveForwardedSms(created.source.id, Buffer.from(typeof input === 'string' ? input : JSON.stringify(input)))
  async function quote(amount, accept = true) {
    const inv = await invoice(amount, 'IRR', 'WALLET_TOPUP')
    await prisma.invoice.updateMany({ where: { id: inv.id, status: 'UNPAID' }, data: { gatewayId: gateway.id } })
    const q = await prepare(gateway.id, inv.number); quotes.push(q.txnId)
    const request = new NextRequest('https://mobocom.invalid/pay/bank/' + q.txnId)
    if (accept) await changeBaleCheckout(q.txnId, request, 'accept')
    return { inv, request, row: await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: q.txnId } }) }
  }
  async function once(q) {
    const credits = await prisma.walletTx.findMany({ where: { invoiceId: q.inv.id, type: 'TOPUP', status: 'DONE' } })
    assert.equal(credits.length, 1); assert.equal(credits[0].amountMinor, q.row.principalRial)
    assert.equal(await prisma.payment.count({ where: { invoiceId: q.inv.id, status: 'CONFIRMED' } }), 1)
    assert.equal(await prisma.payment.count({ where: { providerTxnId: q.row.id, provider: 'MOBOCOM_PAY_ADJUSTMENT' } }), 1)
  }
  const apiSetting = { key: 'publicApiEnabled' }
  await prisma.setting.update({ where: apiSetting, data: { value: 'false' } })
  const first = await quote(20000000), payload = body(first.row.collectedRial)
  const { diagnosePayForwarder } = load('src/modules/billing/server/pay/sms/diagnostic.ts')
  const probe = data => diagnosePayForwarder(admin, { sourceId: created.source.id, payload: JSON.stringify(data) })
  const steps = diagnosis => Object.fromEntries(diagnosis.steps.map(({ id, ...step }) => [id, step]))
  const fingerprintsBeforeProbe = async () => ({
    notices: await prisma.payBaleNotice.count({ where: { smsSourceId: created.source.id } }),
    jobs: await prisma.backgroundJob.count({ where: { kind: 'pay.transfer-match' } }),
    audits: await prisma.auditLog.count({ where: { actorUserId: admin.id } }),
    journals: await prisma.payment.count({ where: { invoiceId: first.inv.id } }),
    walletRows: await prisma.walletTx.count({ where: { invoiceId: first.inv.id } }),
  })
  const beforeProbe = await fingerprintsBeforeProbe()
  assert.equal(beforeProbe.notices, 0)
  await assert.rejects(diagnosePayForwarder(limitedEditor, { sourceId: created.source.id, payload: JSON.stringify(payload) }), e => e.status === 403)
  const invalidBody = await diagnosePayForwarder(admin, { sourceId: created.source.id, payload: '{' })
  assert.equal(invalidBody.stage, 'PAYLOAD')
  assert.deepEqual(invalidBody.steps.map(step => step.status), ['FAIL', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN'])
  const invalidToken = await probe({ ...payload, token: 'x'.repeat(43) })
  assert.equal(invalidToken.code, 'SMS_TOKEN_INVALID')
  assert.deepEqual(invalidToken.steps.map(step => step.status), ['PASS', 'FAIL', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN'])
  const unmatchedBody = await probe(body(1))
  assert.equal(unmatchedBody.code, 'NO_EXACT_QUOTE')
  assert.equal(unmatchedBody.paymentId, undefined)
  assert.deepEqual(unmatchedBody.steps.map(step => step.status), ['PASS', 'PASS', 'PASS', 'PASS', 'FAIL', 'NOT_RUN', 'NOT_RUN'])
  const candidate = await probe(payload)
  assert.equal(candidate.code, 'EXACT_CANDIDATE')
  assert.equal(candidate.amountRial, first.row.collectedRial.toString())
  assert.equal(candidate.paymentId, undefined, 'an ordinary invoice is not a Pay payment case')
  assert.deepEqual(candidate.steps.map(step => step.status), Array(7).fill('PASS'))
  assert.deepEqual(steps(candidate).ACCOUNT, { status: 'PASS', basis: 'SOURCE_BOUND_ACCOUNT' })
  assert.deepEqual(steps(candidate).TIME, { status: 'PASS', basis: 'SIMULATED_NOW' })
  assert.equal(JSON.stringify(candidate).includes(created.secret), false)
  assert.equal(JSON.stringify(candidate).includes(payload.sms), false)
  assert.deepEqual(await fingerprintsBeforeProbe(), beforeProbe)
  assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: first.inv.id } })).status, 'UNPAID')
  for (const bad of [{ ...payload, bank: 'bankmellat' }, { ...payload, token: 'x'.repeat(43) }, { ...payload, unknown: true }]) await assert.rejects(receive(bad))
  await assert.rejects(receive(`{"sms":"${payload.sms}","bank":"bankmeli","token":"${created.secret}","token":"${created.secret}"}`), e => e.status === 422)
  try {
    const raw = JSON.stringify({ ...payload, sms: payload.sms.replace(' ', '\n') }).replace('\\n', '\n')
    const request = new NextRequest('https://mobocom.invalid/api/payment/mobocom-pay/sms-forwarder/' + created.source.id, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: raw,
    })
    const response = await load('src/modules/billing/server/http/pay-sms.ts').POST_smsForwarder(request, {
      params: Promise.resolve({ id: created.source.id }),
    })
    assert.equal(response.status, 200)
    assert.equal((await response.json()).data.financialApproval, true)
    assert.equal((await receive(payload)).duplicate, true)
  } finally {
    await prisma.setting.update({ where: apiSetting, data: { value: 'true' } })
  }
  const stored = await prisma.payBaleNotice.findFirstOrThrow({ where: { smsSourceId: created.source.id } })
  assert.equal(stored.code, 'SMS_FORWARDER_CREDIT'); assert.equal(stored.sourceSentAt.getTime(), stored.receivedAt.getTime())
  assert.equal((await load('src/modules/billing/server/pay/transfer-operations/review-views.ts').transferReviewDetail(admin, stored.id)).notice.timeBasis, 'SERVER_RECEIPT')
  assert.equal((await receive({ ...payload, sms: 'DEBIT 1234567' })).financialApproval, false)
  clock.set(clock.now() + 1000)
  assert.equal((await receive({ ...payload, sms: 'UNKNOWN 1234567' })).financialApproval, false)
  const monitor = noticeId => load('src/modules/billing/server/pay/transfer-operations/monitor.ts').transferMonitor(admin, noticeId)
  const readSource = async () => (await monitor()).sources.find(s => s.id === created.source.id)
  const affectedQueue = () => load('src/modules/billing/server/pay/transfer-operations/review-views.ts')
    .transferReviewQueue(admin, new URLSearchParams({ smsSource: created.source.id }))
  const observed = await readSource()
  assert.equal(observed.p95DeliveryMs, null)
  assert.equal(observed.health, 'REJECTIONS')
  assert.ok(Date.parse(observed.lastValidAt) < Date.parse(observed.lastReceivedAt))
  assert.deepEqual(observed.reasons, [{ code: 'SMS_FORWARDER_NO_UNIQUE_MATCH', count: 1 }])
  assert.equal(observed.recentMessages[0].outcome, 'REJECTED')
  assert.equal(observed.insights.accountId, bank.id)
  assert.equal(observed.insights.debits, 1)
  assert.ok(observed.insights.deposits >= 1)
  assert.equal(observed.insights.confirmed, 1)
  const exactHttp = await load('src/modules/billing/server/http/pay.ts').payAdminHttp(new NextRequest(
    'https://mobocom.invalid/api/admin/mobocom-pay/transfer-operations?noticeId=' + stored.id, { headers: admin.req.headers }),
    { params: Promise.resolve({ resource: 'transfer-operations' }) })
  assert.equal(exactHttp.status, 200)
  assert.deepEqual((await exactHttp.json()).data.sources.flatMap(s => s.recentMessages.map(m => m.id)), [stored.id])
  const limitedRead = await load('src/modules/billing/server/pay/transfer-operations/monitor.ts').transferMonitor(limitedEditor, stored.id)
  const restricted = limitedRead.sources.find(source => source.id === created.source.id)
  assert.equal(restricted.insights.confirmed, 0, 'merchant-only staff cannot see wallet approvals')
  assert.equal(restricted.recentMessages[0].invoiceNumber, null)
  assert.equal(restricted.recentMessages[0].paidAt, null)
  assert.equal(restricted.connection.canConfigure, false)
  assert.equal(observed.recentMessages[0].stage, 'TEXT')
  assert.equal(observed.recentMessages.find(item => item.id === stored.id).stage, 'POSTED')
  assert.deepEqual((await monitor(stored.id)).sources.flatMap(s => s.recentMessages.map(m => m.id)), [stored.id])
  const extraSources = Array.from({ length: 100 }, (_, i) => ({
    id: 'monitor-cap-' + stored.id + '-' + i, bankAccountId: bank.id, ownerUserId: admin.id, active: false, verified: false,
    bankCode: 'bankmeli', label: 'Inactive fixture', secretCiphertext: 'encv1:inactive-fixture', templateJson: '{}', createdAt: new Date(clock.now() + 600000),
  }))
  await prisma.paySmsSource.createMany({ data: extraSources })
  try {
    const capped = await monitor()
    assert.equal(capped.sourcesTruncated, true)
    assert.equal(capped.sources.length, 100)
    assert.ok(!capped.sources.some(item => item.id === created.source.id))
    assert.deepEqual((await monitor(stored.id)).sources.flatMap(s => s.recentMessages.map(m => m.id)), [stored.id])
  } finally {
    await prisma.paySmsSource.deleteMany({ where: { id: { in: extraSources.map(item => item.id) } } })
  }
  await assert.rejects(monitor('not-an-id'), e => e.status === 422)
  assert.ok(observed.recentMessages.some(message => message.id === stored.id && message.outcome === 'AUTO_PAID'))
  assert.ok(observed.recentMessages.some(message => message.outcome === 'DEBIT'))
  const affected = await quote(20010000)
  await upload(affected.row.id, affected.row.collectedRial)
  assert.equal((await readSource()).affected, 1)
  assert.ok((await affectedQueue()).receipts.some(row => row.id === affected.row.id))
  assert.equal((await receive(JSON.stringify({ token: created.secret, bank: 'bankmeli', sms: `  CREDIT   ${first.row.collectedRial}  ` }, null, 2))).duplicate, true)
  const afterReplay = await readSource()
  assert.equal(afterReplay.insights.duplicates, observed.insights.duplicates + 1)
  assert.equal(afterReplay.notices, observed.notices)
  assert.equal(afterReplay.insights.confirmed, observed.insights.confirmed)
  await receiveTimestamped(envelope(710, { amount: first.row.collectedRial.toString(), reference: 'SIMPLEFIRST710' }))
  await saveSmsSource(admin, { id: created.source.id, version: resumed.source.version, label: 'Updated label', bankAccountId: bank.id, template, verified: true, active: true })
  assert.equal((await readSource()).health, 'UNKNOWN')
  assert.equal((await readSource()).insights.duplicates, 0)
  assert.deepEqual((await monitor(stored.id)).sources.flatMap(s => s.recentMessages), [])
  assert.deepEqual((await readSource()).recentMessages, [], 'history from an old source version must not appear as current evidence')
  assert.ok((await affectedQueue()).receipts.some(row => row.id === affected.row.id), 'a rotated source cannot prove a receipt frozen to the old version')
  const rotatedDiagnosis = await probe(body(affected.row.collectedRial))
  assert.equal(rotatedDiagnosis.code, 'SOURCE_CHANGED')
  assert.deepEqual(steps(rotatedDiagnosis).MATCH, { status: 'PASS' })
  assert.deepEqual(steps(rotatedDiagnosis).TIME, { status: 'NOT_RUN' })
  assert.deepEqual(steps(rotatedDiagnosis).AUTHORITY, { status: 'FAIL' })
  assert.equal(await prisma.walletTx.count({ where: { invoiceId: affected.inv.id, status: 'DONE' } }), 0)
  assert.equal((await smsSources(admin)).items.find(s => s.id === created.source.id).format, 'FORWARDER_V1')
  clock.set(clock.now() + 1000)
  assert.equal((await receive(payload)).duplicate, true)
  assert.equal((await prisma.payBaleNotice.findUniqueOrThrow({ where: { id: stored.id } })).sourceSentAt.getTime(), stored.sourceSentAt.getTime())
  await once(first)
  await assert.rejects(receiveSmsNotice(created.source.id, created.secret, Buffer.from(JSON.stringify({ message_id: 'format-downgrade', sender: 'bankmeli', message: payload.sms, received_at: new Date().toISOString() }))), e => e.code === 'SMS_FORMAT_MISMATCH')

  const timestampedFirst = await quote(21000000); await upload(timestampedFirst.row.id, timestampedFirst.row.collectedRial)
  const receipt = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: timestampedFirst.row.id } })
  await receiveTimestamped(envelope(711, { amount: timestampedFirst.row.collectedRial.toString(), reference: 'BALEFIRST711' }))
  assert.equal((await receive(body(timestampedFirst.row.collectedRial))).alreadyPaid, true)
  assert.equal((await reviewCollectionReceipt(admin, receipt.receiptId, 'approve', '')).alreadyPaid, true); await once(timestampedFirst)

  const manualFirst = await quote(22000000); await upload(manualFirst.row.id, manualFirst.row.collectedRial)
  const manualReceipt = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: manualFirst.row.id } })
  await reviewCollectionReceipt(admin, manualReceipt.receiptId, 'approve', '')
  assert.equal((await receive(body(manualFirst.row.collectedRial))).alreadyPaid, true)
  const manualMessage = (await readSource()).recentMessages.find(message => message.invoiceNumber === manualFirst.inv.number)
  assert.equal(manualMessage.outcome, 'PAID_ELSEWHERE', 'manual payment must never be shown as automatic approval by this SMS')
  await receiveTimestamped(envelope(712, { amount: manualFirst.row.collectedRial.toString(), reference: 'MANUALFIRST712' })); await once(manualFirst)

  const race = await quote(23000000); await upload(race.row.id, race.row.collectedRial)
  const raceReceipt = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: race.row.id } })
  const results = await Promise.allSettled([receive(body(race.row.collectedRial)), receiveTimestamped(envelope(713, { amount: race.row.collectedRial.toString(), reference: 'TWOSMS713' })), reviewCollectionReceipt(admin, raceReceipt.receiptId, 'approve', '')])
  assert.ok(results.some(r => r.status === 'fulfilled')); await once(race)

  const beforeAccept = await quote(24000000, false)
  const styledBefore = { ...body(beforeAccept.row.collectedRial), sms: '\u202a' + body(beforeAccept.row.collectedRial).sms + '\u202c' }
  const simulatedBefore = await probe(styledBefore)
  assert.equal(simulatedBefore.code, 'NOTICE_BEFORE_PAYMENT_WINDOW')
  assert.deepEqual(steps(simulatedBefore).TIME, { status: 'FAIL', basis: 'SIMULATED_NOW' })
  const { payActionAlerts } = load('src/modules/billing/server/pay/action-alerts.ts')
  const unlinkedBefore = (await payActionAlerts(admin)).operational.unmatchedSms.total
  const before = await receive(styledBefore)
  assert.equal(before.financialApproval, false)
  assert.equal(before.code, 'NOTICE_BEFORE_PAYMENT_WINDOW')
  assert.equal((await payActionAlerts(admin)).operational.unmatchedSms.total, unlinkedBefore, 'an exact reserved quote is not reported as missing, even before acceptance')
  clock.set(clock.now() + 1000)
  await changeBaleCheckout(beforeAccept.row.id, beforeAccept.request, 'accept')
  assert.equal((await receive(body(beforeAccept.row.collectedRial))).financialApproval, false)
  for (const sample of [body(beforeAccept.row.collectedRial), styledBefore]) {
    const savedBefore = await probe(sample)
    assert.equal(savedBefore.code, 'NOTICE_BEFORE_PAYMENT_WINDOW')
    assert.deepEqual(steps(savedBefore).TIME, { status: 'FAIL', basis: 'FIRST_RECEIPT' }, 'the original canonical time still decides')
    assert.deepEqual(steps(savedBefore).AUTHORITY, { status: 'NOT_RUN' })
  }
  assert.equal(await prisma.walletTx.count({ where: { invoiceId: beforeAccept.inv.id, type: 'TOPUP', status: 'DONE' } }), 0)
  const late = await quote(25000000), originalTime = clock.now(); clock.set(late.row.expiresAt.getTime() + 1000)
  assert.equal((await receive(body(late.row.collectedRial))).financialApproval, false)
  assert.equal((await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: late.row.id } })).status, 'REVIEW')
  assert.equal((await receive(body(late.row.collectedRial))).code, 'LATE_TRANSFER')
  assert.equal((await probe(body(late.row.collectedRial))).code, 'LATE_TRANSFER')
  clock.set(originalTime)
  const heldLate = await quote(26000000)
  await upload(heldLate.row.id, heldLate.row.collectedRial)
  clock.set(heldLate.row.expiresAt.getTime())
  const atDeadline = await probe(body(heldLate.row.collectedRial))
  assert.equal(atDeadline.code, 'LATE_TRANSFER')
  assert.deepEqual(steps(atDeadline).TIME, { status: 'FAIL', basis: 'SIMULATED_NOW' })
  const lateNotice = await receive(body(heldLate.row.collectedRial))
  assert.equal(lateNotice.financialApproval, false)
  assert.equal(lateNotice.reviewRequired, true)
  assert.equal(lateNotice.code, 'LATE_TRANSFER')
  const held = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: heldLate.row.id }, include: { receipt: true } })
  assert.equal(held.status, 'UNDER_REVIEW')
  assert.equal(held.receipt.status, 'PENDING')
  assert.equal(await prisma.walletTx.count({ where: { invoiceId: heldLate.inv.id, type: 'TOPUP' } }), 0)
  assert.equal((await receive(body(heldLate.row.collectedRial))).financialApproval, false)
  assert.equal((await reviewCollectionReceipt(admin, held.receiptId, 'approve', '')).status, 'APPROVED')
  await once(heldLate)
  clock.set(originalTime)

  // Mehr Iran sends single-digit hours overnight. Keep source/account checks
  // and immutable notice identity in the full HTTP-to-ledger path.
  const mehrTemplate = load('src/modules/billing/domain/pay-sms-template.ts').smsBankPresets.find(item => item.bankCode === 'bankmehriran')
  const mehrSource = await saveSmsSource(admin, { ...settings, label: 'Synthetic Mehr Iran source', template: mehrTemplate })
  sources.push(mehrSource.source.id)
  const overnight = await quote(27000000)
  const groupedAmount = overnight.row.collectedRial.toLocaleString('en-US')
  const mehrMessage = (account = bank.accountNumber, time = '0:31', amount = groupedAmount) => `${account}  \n${amount}+\n1405/9/10-${time}\nمانده:987,650`
  const mehrBody = sms => JSON.stringify({ sms, bank: mehrTemplate.bankCode, token: mehrSource.secret })
  async function mehrHttp(sms) {
    const request = new NextRequest('https://mobocom.invalid/api/payment/mobocom-pay/sms-forwarder/' + mehrSource.source.id, {
      method: 'POST', headers: { origin: 'https://mobocom.invalid', 'content-type': 'application/json' }, body: mehrBody(sms),
    })
    const response = await load('src/modules/billing/server/http/pay-sms.ts').POST_smsForwarder(request, {
      params: Promise.resolve({ id: mehrSource.source.id }),
    })
    assert.equal(response.status, 200)
    return (await response.json()).data
  }
  for (const [message, code] of [
    ['{msg}', 'SMS_FORWARDER_UNRESOLVED_PLACEHOLDER'],
    [mehrMessage('7777777777777'), 'SMS_FORWARDER_ACCOUNT_MISMATCH'],
    ['\u202a' + mehrMessage('7777777777777') + '\u202c', 'SMS_FORWARDER_ACCOUNT_MISMATCH'],
    [mehrMessage(bank.accountNumber, '24:31'), 'SMS_FORWARDER_NO_UNIQUE_MATCH'],
    ['\u202b' + mehrMessage(), 'SMS_FORWARDER_INVALID_MESSAGE'],
  ]) {
    const result = await mehrHttp(message)
    assert.equal(result.financialApproval, false); assert.equal(result.code, code)
    if (code === 'SMS_FORWARDER_INVALID_MESSAGE') {
      const receivedAudit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'mobocom-pay.sms.received', targetId: result.id } })
      const metadata = JSON.parse(receivedAudit.metadata)
      assert.deepEqual(metadata.invalidCodePoints, ['U+202B'])
      const recentSource = async () => (await monitor()).sources.find(source => source.id === mehrSource.source.id)
      const walletBefore = await prisma.walletTx.count()
      const history = (await recentSource()).recentMessages
      assert.equal(history.find(message => message.id === result.id).outcome, 'REJECTED')
      assert.deepEqual(history.find(message => message.id === result.id).invalidCodePoints, ['U+202B'])
      assert.equal(await prisma.walletTx.count(), walletBefore, 'reading the monitor never settles a payment')
      assert.equal(JSON.stringify(history).includes(mehrSource.secret), false)
      assert.equal(JSON.stringify(history).includes(bank.accountNumber), false)
      assert.equal(JSON.stringify(history).includes('987,650'), false)
      await prisma.auditLog.update({ where: { id: receivedAudit.id }, data: { metadata: JSON.stringify({ ...metadata, invalidCodePoints: ['U+202B', mehrSource.secret, 'U+202B', 'U+110000', 'U+0041', { sms: message }] }) } })
      try { assert.deepEqual((await recentSource()).recentMessages.find(item => item.id === result.id).invalidCodePoints, ['U+202B']) }
      finally { await prisma.auditLog.update({ where: { id: receivedAudit.id }, data: { metadata: receivedAudit.metadata } }) }
      assert.equal(receivedAudit.metadata.includes(mehrSource.secret), false)
      assert.equal(receivedAudit.metadata.includes(message), false)
      assert.equal(receivedAudit.metadata.includes(bank.accountNumber), false)
      assert.equal(receivedAudit.metadata.includes('987,650'), false)
      const diagnosis = await diagnosePayForwarder(admin, { sourceId: mehrSource.source.id, payload: mehrBody(message) })
      assert.equal(diagnosis.code, 'INVALID_MESSAGE')
      assert.deepEqual(diagnosis.steps.map(step => step.status), ['PASS', 'PASS', 'FAIL', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN'])
      assert.match(diagnosis.message, /U\+202B/)
      assert.equal(JSON.stringify(diagnosis).includes(mehrSource.secret), false)
      assert.equal(JSON.stringify(diagnosis).includes(message), false)
    }
    if (code === 'SMS_FORWARDER_ACCOUNT_MISMATCH') {
      const diagnosis = await diagnosePayForwarder(admin, { sourceId: mehrSource.source.id, payload: mehrBody(message) })
      assert.equal(diagnosis.code, 'ACCOUNT_MISMATCH')
      assert.equal(diagnosis.amountRial, null)
      assert.deepEqual(diagnosis.steps.map(step => step.status), ['PASS', 'PASS', 'UNKNOWN', 'FAIL', 'NOT_RUN', 'NOT_RUN', 'NOT_RUN'])
      assert.equal(JSON.stringify(diagnosis).includes('7777777777777'), false)
    }
    assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: overnight.inv.id } })).status, 'UNPAID')
    assert.equal(await prisma.walletTx.count({ where: { invoiceId: overnight.inv.id, type: 'TOPUP' } }), 0)
  }
  const ltr = value => '\u202a' + value + '\u202c'
  const styledOvernight = mehrMessage().split('\n').map(ltr).join('\n')
  const explicitDiagnosis = await diagnosePayForwarder(admin, { sourceId: mehrSource.source.id, payload: mehrBody(styledOvernight) })
  assert.equal(explicitDiagnosis.code, 'EXACT_CANDIDATE')
  assert.deepEqual(steps(explicitDiagnosis).ACCOUNT, { status: 'PASS', basis: 'EXPLICIT_ACCOUNT' })
  assert.equal(JSON.stringify(explicitDiagnosis).includes(bank.accountNumber), false)
  const overnightResult = await mehrHttp(styledOvernight)
  assert.equal(overnightResult.financialApproval, true)
  const overnightNotice = await prisma.payBaleNotice.findUniqueOrThrow({ where: { id: overnightResult.id } })
  assert.equal(overnightNotice.code, 'SMS_FORWARDER_CREDIT')
  clock.set(clock.now() + 1000)
  const overnightReplay = await mehrHttp(mehrMessage())
  assert.equal(overnightReplay.financialApproval, true); assert.equal(overnightReplay.duplicate, true)
  assert.equal(overnightReplay.id, overnightNotice.id)
  const formattingRace = await Promise.all([mehrHttp(styledOvernight), mehrHttp(ltr(mehrMessage())), mehrHttp(mehrMessage())])
  assert.ok(formattingRace.every(item => item.id === overnightNotice.id && item.duplicate === true))
  assert.equal((await prisma.payBaleNotice.findUniqueOrThrow({ where: { id: overnightNotice.id } })).receivedAt.getTime(), overnightNotice.receivedAt.getTime())
  await once(overnight)
  const twoDigitHour = await quote(28000000)
  const twoDigitPlain = mehrMessage(bank.accountNumber, '23:45', twoDigitHour.row.collectedRial.toLocaleString('en-US'))
  const twoDigitResult = await mehrHttp(twoDigitPlain)
  assert.equal(twoDigitResult.financialApproval, true)
  assert.equal((await mehrHttp(ltr(twoDigitPlain))).id, twoDigitResult.id, 'styled replay discovers legacy plain identity')
  await once(twoDigitHour)
  const simultaneous = await quote(29000000)
  const simultaneousText = mehrMessage(bank.accountNumber, '23:48', simultaneous.row.collectedRial.toLocaleString('en-US'))
  const simultaneousResults = await Promise.all([mehrHttp(ltr(simultaneousText)), mehrHttp(simultaneousText)])
  assert.equal(simultaneousResults[0].id, simultaneousResults[1].id, 'first-arrival formatting race converges on one notice')
  assert.ok(simultaneousResults.every(item => item.financialApproval === true))
  await once(simultaneous)
  const morning = await quote(30000000)
  const morningText = `${bank.accountNumber}   ${morning.row.collectedRial.toLocaleString('en-US')}+ 1405/9/21-7:01 مانده:111,222,333`
  assert.equal((await diagnosePayForwarder(admin, { sourceId: mehrSource.source.id, payload: mehrBody(morningText) })).code, 'EXACT_CANDIDATE')
  const morningResult = await mehrHttp(morningText)
  assert.equal(morningResult.financialApproval, true)
  assert.equal((await mehrHttp(morningText)).id, morningResult.id)
  const escapedMorning = 'بانک مهر ایران\\n' + morningText.replace('   ', '\\r\\n').replace('مانده:', 'مانده : ')
  assert.equal((await mehrHttp(escapedMorning)).id, morningResult.id)
  await once(morning)
  const mehrLayout = await quote(32000000)
  const rawMehr = mehrMessage(bank.accountNumber, '12:23', mehrLayout.row.collectedRial.toLocaleString('en-US'))
  const layoutResult = await mehrHttp('بانک مهر ایران:%0A' + rawMehr.replaceAll('\n', '%0A').replace('12:23', '12\u200e:\u200e23'))
  assert.equal(layoutResult.financialApproval, true)
  assert.equal((await mehrHttp(rawMehr)).id, layoutResult.id)
  await once(mehrLayout)
  clock.set(clock.now() + 1000)
  const unmatched = await mehrHttp(mehrMessage(bank.accountNumber, '23:46', '987,111'))
  assert.equal(unmatched.code, 'NO_EXACT_QUOTE')
  const latest = (await monitor()).sources.find(source => source.id === mehrSource.source.id).recentMessages
  assert.equal(latest.length, 5, 'history is bounded independently for each source')
  assert.equal(latest[0].id, unmatched.id)
  assert.equal(latest[0].outcome, 'NO_QUOTE')
  assert.equal(latest[0].stage, 'QUOTE')
  assert.equal(latest[0].invoiceNumber, null)
  const historyTime = clock.now()
  clock.set(historyTime + 86400001)
  try {
    assert.deepEqual((await monitor()).sources.find(source => source.id === mehrSource.source.id).recentMessages, [], 'history excludes notices older than 24 hours')
    assert.deepEqual((await monitor(unmatched.id)).sources.flatMap(s => s.recentMessages), [])
  }
  finally { clock.set(historyTime) }
  // Persist the pre-fix shape directly: rejected controls had no parsed amount or fingerprint.
  const { createHash, randomUUID } = require('node:crypto')
  const digest = value => createHash('sha256').update(value).digest('hex')
  const oldText = ltr(mehrMessage(bank.accountNumber, '23:47', '987,222'))
  const oldInput = load('src/modules/billing/server/pay/sms/forwarder.ts').decodeForwardedSms(mehrSource.source.id, Buffer.from(mehrBody(oldText)))
  const oldTime = new Date(clock.now() - 60000)
  const oldRejected = await prisma.payBaleNotice.create({ data: {
    id: randomUUID(), instanceId: digest(`${mehrSource.source.id}:${mehrSource.source.version}`), sourceAccountId: String(bank.id),
    sourceEventId: digest(`${mehrSource.source.id}:${oldInput.messageId}`), messageId: (BigInt('0x' + digest(oldInput.messageId).slice(0, 15)) + 1n).toString(),
    bankPeerId: '1', bankAccountId: bank.id, payloadHash: oldInput.payloadHash, status: 'REJECTED', code: 'SMS_FORWARDER_INVALID_MESSAGE',
    kind: 'UNKNOWN', direction: '', sourceSentAt: oldTime, receivedAt: oldTime, sourceType: 'SMS', bankCode: 'bankmehriran', smsSourceId: mehrSource.source.id,
  } })
  const oldRetry = await mehrHttp(oldText)
  assert.equal(oldRetry.id, oldRejected.id); assert.equal(oldRetry.duplicate, true); assert.equal(oldRetry.financialApproval, false)
  const retained = await prisma.payBaleNotice.findUniqueOrThrow({ where: { id: oldRejected.id } })
  assert.equal(retained.code, 'SMS_FORWARDER_INVALID_MESSAGE'); assert.equal(retained.amountMinor, null)
  assert.equal(retained.receivedAt.getTime(), oldTime.getTime()); assert.equal(retained.sourceSentAt.getTime(), oldTime.getTime())
  const currentMehr = await prisma.paySmsSource.findUniqueOrThrow({ where: { id: mehrSource.source.id } })
  const changedMehr = await saveSmsSource(admin, { ...settings, id: currentMehr.id, version: currentMehr.version, template: { ...mehrTemplate, creditTemplate: mehrTemplate.creditTemplate.replace('مانده:', 'باقیمانده:') } })
  try {
    const configChangedRetry = await mehrHttp(styledOvernight)
    assert.equal(configChangedRetry.id, overnightNotice.id); assert.equal(configChangedRetry.duplicate, true)
    assert.equal((await prisma.payBaleNotice.findUniqueOrThrow({ where: { id: overnightNotice.id } })).receivedAt.getTime(), overnightNotice.receivedAt.getTime())
  } finally { await saveSmsSource(admin, { ...settings, id: currentMehr.id, version: changedMehr.source.version, template: mehrTemplate }) }
  const presets = (await smsSources(admin)).presets
  for (const [bankCode, base, form] of [
    ['bankmellat', 31010000, 'حساب{account}\nواریز{amount}\nمانده25,617,142\n05/09/21-12:39'],
    ['bankmeli', 31020000, 'بانک ملی ایران\nانتقالی:{amount}+\nحساب:{account}\nمانده:100\n0921-12:39'],
    ['bankrefah', 31030000, 'بانک رفاه\nحساب:{account}\nواریز:{amount}\nمانده:100\n05/09/21-12:39'],
  ]) {
    const saved = await saveSmsSource(admin, { ...settings, label: 'Synthetic ' + bankCode, template: presets.find(p => p.bankCode === bankCode) })
    const sourceId = saved.source.id
    sources.push(sourceId)
    const target = await quote(base)
    const originalText = form.replace('{account}', bank.accountNumber).replace('{amount}', target.row.collectedRial.toLocaleString('en-US'))
    const bodyFor = sms => JSON.stringify({ sms, bank: bankCode, token: saved.secret })
    const post = async sms => {
      const request = new NextRequest('https://mobocom.invalid/api/payment/mobocom-pay/sms-forwarder/' + sourceId, {
        method: 'POST', headers: { origin: 'https://mobocom.invalid', 'content-type': 'application/json' }, body: bodyFor(sms),
      })
      const reply = await load('src/modules/billing/server/http/pay-sms.ts').POST_smsForwarder(request, { params: Promise.resolve({ id: sourceId }) })
      assert.equal(reply.status, 200)
      return (await reply.json()).data
    }
    const escaped = originalText.replaceAll('\n', '\\n').replace(bank.accountNumber, '\u200e' + bank.accountNumber)
    if (bankCode === 'bankmellat') {
      const bad = await post(originalText.replaceAll('\n', ' | '))
      assert.equal(bad.financialApproval, false)
      const compare = (noticeId, sms = originalText) => diagnosePayForwarder(admin, { sourceId, noticeId, payload: bodyFor(sms) })
      assert.equal((await compare(bad.id)).code, 'WIRE_SEPARATOR')
      const request = { sourceId, payload: bodyFor(originalText), mode: 'COMPARE' }
      assert.throws(() => diagnosePayForwarder(admin, request), error => error.status === 422)
      assert.throws(() => diagnosePayForwarder(admin, { ...request, mode: 'SIMULATE', noticeId: bad.id }), error => error.status === 422)
      assert.throws(() => diagnosePayForwarder(admin, { ...request, mode: 'OTHER' }), error => error.status === 422)
      assert.equal((await diagnosePayForwarder(admin, { ...request, noticeId: bad.id })).code, 'WIRE_SEPARATOR')
      assert.equal((await diagnosePayForwarder(admin, { ...request, mode: 'SIMULATE' })).code, 'EXACT_CANDIDATE')
      assert.equal((await compare(bad.id, originalText + ' برداشت')).code, 'WIRE_DIFFERENT')
      assert.equal((await compare(bad.id, originalText.replaceAll('\n', ' | '))).code, 'WIRE_SAME')
      assert.equal((await compare(overnightNotice.id)).code, 'WIRE_UNAVAILABLE')
      assert.throws(() => compare('bad-id'), error => error.status === 422)
      const wrongKey = bodyFor(originalText).replace(saved.secret, 'x'.repeat(43))
      const denied = await diagnosePayForwarder(admin, { sourceId, noticeId: bad.id, payload: wrongKey })
      assert.equal(denied.stage, 'SOURCE')
      assert.equal(denied.steps.find(step => step.id === 'SOURCE').status, 'FAIL')
      await assert.rejects(diagnosePayForwarder(limitedEditor, { sourceId, noticeId: bad.id, payload: bodyFor(originalText) }), e => e.status === 403)
      assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: target.inv.id } })).status, 'UNPAID')
      assert.equal((await prisma.payBaleNotice.findUniqueOrThrow({ where: { id: bad.id } })).status, 'REJECTED')
    }
    assert.equal((await post(escaped.replace(bank.accountNumber, '7777777777777'))).code, 'SMS_FORWARDER_ACCOUNT_MISMATCH')
    assert.equal((await post(escaped + '\\nبرداشت')).financialApproval, false)
    const formatted = originalText.replaceAll('\n', '%0D%0A').replace('12:39', '12\\u200e:\\u200e39')
    if (bankCode === 'bankmellat') {
      const unreadable = await post(formatted.replace('12\\u200e:\\u200e39', '12:39:01'))
      assert.equal(unreadable.code, 'SMS_FORWARDER_TIMESTAMP_FORMAT')
      assert.equal(unreadable.financialApproval, false)
      assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: target.inv.id } })).status, 'UNPAID')
    }
    assert.equal((await diagnosePayForwarder(admin, { sourceId, payload: bodyFor(formatted) })).code, 'EXACT_CANDIDATE')
    assert.equal((await diagnosePayForwarder(admin, { sourceId, payload: bodyFor(escaped) })).code, 'EXACT_CANDIDATE')
    const first = await post(bankCode === 'bankmellat' ? originalText.replaceAll('\n', '\\\\n') : escaped)
    assert.equal(first.financialApproval, true, bankCode)
    assert.equal((await diagnosePayForwarder(admin, { sourceId, noticeId: first.id, payload: bodyFor(originalText) })).code, 'WIRE_UNAVAILABLE')
    assert.equal((await post(originalText)).id, first.id)
    assert.equal((await post(formatted)).id, first.id)
    assert.equal((await post(originalText.replaceAll('\n', '\\\\n'))).id, first.id)
    await once(target)
    const fresh = await quote(base + 2000000)
    const text = form.replace('{account}', bank.accountNumber).replace('{amount}', fresh.row.collectedRial.toLocaleString('en-US'))
    const forwarded = text.replaceAll('\n', '%0A').replace('12:39', '12\\u200e:\\u200e39')
    const accepted = await post(forwarded)
    assert.equal(accepted.financialApproval, true, bankCode)
    assert.equal((await post(text)).id, accepted.id)
    await once(fresh)
    // Frozen clock gives these notices equal timestamps. Look up the exact
    // receipt independently of the five-item history's UUID tie-breaker.
    const active = (await monitor(accepted.id)).sources.find(s => s.id === sourceId)
    assert.deepEqual(active.recentMessages.map(m => m.id), [accepted.id])
    assert.ok(active.insights.duplicates >= 4, bankCode)
    assert.ok(active.insights.confirmed >= 2, bankCode)
    assert.equal(active.recentMessages.find(m => m.id === accepted.id).stage, 'POSTED')
    assert.ok(!JSON.stringify(active.insights).includes(saved.secret))
  }
  await require('./pay-sms-heartbeat.scenarios.cjs')(h)
  const { setBankAccountSms } = load('src/modules/billing/server/card-transfer.ts')
  const off = await quote(20100000)
  await setBankAccountSms(bank.id, false, { actor: admin, req: admin.req })
  try {
    const { baleGatewayReady } = load('src/modules/billing/server/pay/bale/collection-context.ts')
    assert.equal(await baleGatewayReady(undefined, gateway.id), false)
    assert.equal((await probe(body(off.row.collectedRial))).code, 'BANK_AUTOMATIC_OFF')
    const stopped = await receive(body(off.row.collectedRial))
    assert.equal(stopped.financialApproval, false)
    assert.equal(stopped.code, 'BANK_AUTOMATIC_OFF')
    const disabled = (await monitor(stopped.id)).sources.find(s => s.id === created.source.id)
    assert.equal(disabled.insights.autoEnabled, false)
    assert.ok(disabled.insights.paused > 0)
    assert.equal(disabled.recentMessages[0].stage, 'PAUSED')
    assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: off.inv.id } })).status, 'UNPAID')
    assert.equal(await prisma.walletTx.count({ where: { invoiceId: off.inv.id } }), 0)
  } finally { await setBankAccountSms(bank.id, true, { actor: admin, req: admin.req }) }
  const replay = await receive(body(off.row.collectedRial))
  assert.equal(replay.duplicate, true)
  assert.equal(replay.financialApproval, false)
  assert.equal(replay.code, 'BANK_AUTOMATIC_OFF')
  assert.equal(await prisma.walletTx.count({ where: { invoiceId: off.inv.id } }), 0)
  return { sourceId: created.source.id, token: created.secret, bank: template.bankCode }
}
