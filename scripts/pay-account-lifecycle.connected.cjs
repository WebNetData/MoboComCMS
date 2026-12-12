const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')
const setup = require('./pay-center.fixture.cjs')

const origin = 'https://mobocom.invalid'

function request(actor, path, method = 'GET', body) {
  const headers = new Headers(actor.req.headers)
  if (body) headers.set('content-type', 'application/json')
  return new NextRequest(origin + path, { method, headers, body: body && JSON.stringify(body) })
}

async function main() {
  const fixture = await setup('pay-account-lifecycle')
  const { db, load, pay, actors: [admin, , merchant], stamp, terminal, merchant: payMerchant } = fixture
  const { GET_accounts, DELETE_account, SAVE_account } = load('src/modules/billing/server/http/card-transfer/admin.ts')
  const template = load('src/modules/billing/domain/pay-sms-template.ts').smsBankPresets.find(item => item.bankCode === 'bankmeli')
  const bank = await db.bankAccount.create({ data: {
    bankName: stamp, holderName: 'Synthetic receiving account',
    accountNumber: '59001', cardNumber: '7777777777777771', collectionUse: 'GENERAL', active: true,
  } })
  let dedicatedId, purposeInvoiceId, evidenceInvoiceId, registrationId, renamedId, bridgeId, otherBankId, correctedId
  try {
    const dedicated = {
      bankName: stamp, holderName: 'Synthetic dedicated account', accountNumber: '9100090008201', cardNumber: '8888888888888888',
      collectionUse: 'MOBOCOM_PAY', dedicatedConfirmed: true,
    }
    const save = (actor, body, method = 'POST') => SAVE_account(request(actor, '/api/admin/bank-accounts', method, body))
    const created = await save(admin, dedicated)
    assert.equal(created.status, 200, await created.clone().text())
    dedicatedId = (await created.json()).account.id
    const conflict = await save(admin, { ...dedicated, collectionUse: 'GENERAL' })
    assert.equal(conflict.status, 409, await conflict.clone().text())
    const detail = await conflict.json()
    assert.equal(detail.code, 'PAY_BANK_ACCOUNT_IDENTITY_CONFLICT')
    assert.doesNotMatch(JSON.stringify(detail), /prisma|9100090008201/i)
    const cardConflict = await save(admin, { ...dedicated, accountNumber: '', cardNumber: '۸۸۸۸ ۸۸۸۸ ۸۸۸۸ ۸۸۸۸', collectionUse: 'GENERAL' })
    assert.equal(cardConflict.status, 409)
    const replacement = await save(admin, { ...dedicated, id: dedicatedId, accountNumber: '9100090008202' }, 'PATCH')
    assert.equal(replacement.status, 409)
    assert.equal((await db.bankAccount.findUniqueOrThrow({ where: { id: dedicatedId } })).accountNumber, dedicated.accountNumber)
    const { listBankAccounts } = load('src/modules/billing/server/card-transfer.ts')
    const editPurpose = (row, collectionUse, dedicatedConfirmed = false) => save(admin, { ...row, collectionUse, dedicatedConfirmed }, 'PATCH')
    const original = (await db.bankAccount.findUniqueOrThrow({ where: { id: dedicatedId } }))
    const invoice = await db.invoice.create({ data: { number: stamp + '-purpose', userId: merchant.id, status: 'UNPAID', kind: 'BILLING', currency: 'IRR', total: 50000, totalMinor: 50000n } })
    purposeInvoiceId = invoice.id
    const receipt = await db.paymentReceipt.create({ data: { invoiceId: invoice.id, userId: merchant.id, bankAccountId: dedicatedId, amountMinor: 50000n } })
    const preview = actor => GET_accounts(request(actor, '/api/admin/bank-accounts?impact=' + dedicatedId + '&purpose=GENERAL'))
    assert.equal((await preview(merchant)).status, 403)
    const impactResponse = await preview(admin)
    assert.equal(impactResponse.status, 200, await impactResponse.clone().text())
    assert.match(impactResponse.headers.get('cache-control'), /no-store/)
    const { data: impact } = await impactResponse.json()
    assert.equal(impact.blocked, 'OPEN_WORK')
    assert.equal(impact.current, 'MOBOCOM_PAY')
    assert.equal(impact.next, 'GENERAL')
    assert.equal(impact.openReceipts, 1)
    assert.doesNotMatch(JSON.stringify(impact), /9100090008201|8888888888888888/)
    assert.equal(await db.auditLog.count({ where: { actorUserId: admin.id, action: 'bank_account.change_purpose', targetId: String(dedicatedId) } }), 0)
    const blocked = await editPurpose(original, 'GENERAL')
    assert.equal(blocked.status, 409, await blocked.clone().text())
    assert.equal((await blocked.json()).code, 'PAY_BANK_ACCOUNT_IN_USE')
    await assert.rejects(db.bankAccount.update({ where: { id: dedicatedId }, data: { collectionUse: 'GENERAL' } }), /bank account purpose has open payments/)
    await db.paymentReceipt.delete({ where: { id: receipt.id } })
    assert.equal((await (await preview(admin)).json()).data.blocked, null)
    const demoted = await editPurpose(original, 'GENERAL')
    assert.equal(demoted.status, 200, await demoted.clone().text())
    const general = (await demoted.json()).account
    assert.equal(general.id, dedicatedId)
    assert.equal(general.collectionUse, 'GENERAL')
    assert.equal((await listBankAccounts(true)).some(row => row.id === dedicatedId), true)
    assert.equal((await editPurpose(general, 'MOBOCOM_PAY')).status, 422)
    const promoted = await editPurpose(general, 'MOBOCOM_PAY', true)
    assert.equal(promoted.status, 200, await promoted.clone().text())
    assert.equal((await promoted.json()).account.id, dedicatedId)
    assert.equal((await listBankAccounts(true)).some(row => row.id === dedicatedId), false)
    assert.equal(await db.auditLog.count({ where: { actorUserId: admin.id, action: 'bank_account.change_purpose', targetId: String(dedicatedId) } }), 2)
    const { source } = await pay.saveSmsSource(admin, {
      label: 'Synthetic verified SMS source', bankAccountId: bank.id,
      template, verified: true, active: true, format: 'FORWARDER_V1',
    })
    const bankRule = (actor, receivingRule, enabled) => save(actor, { id: bank.id, receivingRule, enabled }, 'PATCH')
    assert.equal((await bankRule(merchant, 'sms', false)).status, 403)
    assert.equal((await bankRule(admin, 'sms', 'false')).status, 422)
    assert.equal((await bankRule(admin, 'sms', false)).status, 200)
    assert.equal((await bankRule(admin, 'sms', false)).status, 200)
    assert.equal((await db.bankAccount.findUniqueOrThrow({ where: { id: bank.id } })).smsAutoVerify, false)
    assert.equal((await db.paySmsSource.findUniqueOrThrow({ where: { id: source.id } })).version, source.version)
    assert.equal(await db.auditLog.count({ where: { actorUserId: admin.id, action: 'bank_account.sms_automatic', targetId: String(bank.id) } }), 1)
    assert.equal((await bankRule(admin, 'sms', true)).status, 200)
    assert.equal((await bankRule(admin, 'shared', true)).status, 200)
    assert.ok((await (await GET_accounts(request(admin, '/api/admin/bank-accounts'))).json()).sharedAccountIds.includes(bank.id))
    assert.equal((await bankRule(admin, 'shared', false)).status, 200)
    const remove = actor => DELETE_account(request(actor, '/api/admin/bank-accounts?id=' + bank.id + '&mode=retire', 'DELETE'))
    assert.equal((await remove(merchant)).status, 403)
    const missingOriginHeaders = new Headers(admin.req.headers)
    missingOriginHeaders.delete('origin')
    const missingOrigin = await DELETE_account(new NextRequest(origin + '/api/admin/bank-accounts?id=' + bank.id,
      { method: 'DELETE', headers: missingOriginHeaders }))
    assert.equal(missingOrigin.status, 403)
    assert.equal((await db.bankAccount.findUniqueOrThrow({ where: { id: bank.id } })).active, true)
    const removals = await Promise.all([remove(admin), remove(admin)])
    for (const response of removals) {
      assert.equal(response.status, 200, 'A verified SMS source must not make its bank account impossible to remove')
      assert.equal((await response.json()).deactivated, true)
    }
    assert.equal((await db.bankAccount.findUniqueOrThrow({ where: { id: bank.id } })).active, false)
    assert.equal((await db.paySmsSource.findUniqueOrThrow({ where: { id: source.id } })).active, false)
    assert.equal((await bankRule(admin, 'sms', true)).status, 404)
    assert.equal((await remove(admin)).status, 200)
    const accounts = await GET_accounts(request(admin, '/api/admin/bank-accounts'))
    assert.equal(accounts.status, 200)
    const listing = await accounts.json()
    assert.equal(listing.accounts.some(account => account.id === bank.id), false)
    assert.equal(listing.archivedAccounts.find(account => account.id === bank.id).suffix, '7771')
    assert.doesNotMatch(JSON.stringify(listing.archivedAccounts), /7777777777777771/)
    const restore = { id: bank.id, restore: true }
    assert.equal((await save(merchant, restore, 'PATCH')).status, 403)
    assert.equal((await save(admin, restore)).status, 400)
    const noOrigin = request(admin, '/api/admin/bank-accounts', 'PATCH', restore)
    noOrigin.headers.delete('origin')
    assert.equal((await SAVE_account(noOrigin)).status, 403)
    const restored = await Promise.all([save(admin, restore, 'PATCH'), save(admin, restore, 'PATCH')])
    assert.deepEqual(restored.map(response => response.status).sort(), [200, 409])
    const row = await db.bankAccount.findUniqueOrThrow({ where: { id: bank.id } })
    assert.equal(row.archivedAt, null)
    assert.equal(row.active, false)
    assert.equal((await db.paySmsSource.findUniqueOrThrow({ where: { id: source.id } })).active, false)
    assert.equal(await db.auditLog.count({ where: { actorUserId: admin.id, action: 'bank_account.restore', targetId: String(bank.id) } }), 1)
    const activated = await save(admin, { ...row, active: true }, 'PATCH')
    assert.equal(activated.status, 200, await activated.clone().text())
    assert.equal((await activated.json()).account.active, true)
    const evidenceInvoice = await db.$transaction(async tx => {
      const linked = await tx.invoice.create({ data: { number: stamp + '-evidence', status: 'UNPAID', kind: 'PAY_COLLECTION', currency: 'IRR', total: 50000, totalMinor: 50000n } })
      await tx.payPayment.create({ data: { id: stamp, merchantId: payMerchant.id, terminalId: terminal.id, externalId: stamp,
        idempotencyKey: stamp, fingerprint: stamp, invoiceId: linked.id, amountMinor: 50000n, totalMinor: 50000n, netMinor: 50000n, feeMinor: 0n,
        bankAccountId: dedicatedId, expiresAt: new Date(Date.now() + 60000) } })
      return linked
    })
    evidenceInvoiceId = evidenceInvoice.id
    const historicReceipt = await db.paymentReceipt.create({ data: {
      invoiceId: evidenceInvoiceId, bankAccountId: dedicatedId, amountMinor: 50000n, status: 'APPROVED', trackingCode: 'HISTORY-REFERENCE-123',
    } })
    const openReceipt = await db.paymentReceipt.create({ data: {
      invoiceId: invoice.id, userId: merchant.id, bankAccountId: dedicatedId, amountMinor: 50000n, status: 'PENDING',
    } })
    const previous = await DELETE_account(request(admin, '/api/admin/bank-accounts?id=' + dedicatedId, 'DELETE'))
    assert.equal(previous.status, 409)
    const retirement = await DELETE_account(request(admin, '/api/admin/bank-accounts?id=' + dedicatedId + '&mode=retire', 'DELETE'))
    assert.equal(retirement.status, 200, await retirement.clone().text())
    const retired = await retirement.json()
    assert.equal(retired.archived, true)
    assert.equal(retired.pendingWork, true)
    assert.equal((await db.paymentReceipt.findUniqueOrThrow({ where: { id: openReceipt.id } })).bankAccountId, dedicatedId)
    assert.equal((await db.paymentReceipt.findUniqueOrThrow({ where: { id: historicReceipt.id } })).status, 'APPROVED')
    const registered = await save(admin, { ...dedicated, collectionUse: 'GENERAL' })
    assert.equal(registered.status, 200, await registered.clone().text())
    registrationId = (await registered.json()).account.id
    assert.notEqual(registrationId, dedicatedId)
    assert.equal((await db.bankAccount.findUniqueOrThrow({ where: { id: registrationId } })).active, true)
    assert.equal((await save(admin, { id: dedicatedId, restore: true }, 'PATCH')).status, 409)
    const { approvalReference } = load('src/modules/billing/server/pay/receipt-reference.ts')
    await assert.rejects(db.$transaction(tx => approvalReference(tx, { id: 0, trackingCode: '', bankAccountId: registrationId }, 'HISTORY-REFERENCE-123')),
      error => error.status === 409)
    const renamed = await db.bankAccount.create({ data: {
      bankName: 'بانک ملی ایران', holderName: 'Synthetic holder', accountNumber: bank.accountNumber, active: true,
    } })
    renamedId = renamed.id
    await db.bankAccount.update({ where: { id: bank.id }, data: { bankName: 'ملی' } })
    const otherBank = await db.bankAccount.create({ data: {
      bankName: 'ملت', holderName: 'Synthetic holder', accountNumber: bank.accountNumber, active: true,
    } })
    otherBankId = otherBank.id
    const archivedGeneral = await DELETE_account(request(admin, '/api/admin/bank-accounts?id=' + bank.id + '&mode=retire', 'DELETE'))
    assert.equal(archivedGeneral.status, 200)
    const { bankReferenceScope } = load('src/modules/billing/server/pay/bank-reference-scope.ts')
    const historicalIds = (await db.$transaction(tx => bankReferenceScope(tx, renamed.id))).in
    assert.ok(historicalIds.includes(bank.id))
    assert.ok(!historicalIds.includes(otherBank.id))
    const bridge = await db.bankAccount.create({ data: {
      bankName: 'Synthetic historical bridge', holderName: 'Synthetic holder', cardNumber: dedicated.cardNumber,
      accountNumber: '6543218765456', active: false, archivedAt: new Date(),
    } })
    bridgeId = bridge.id
    await db.bankAccount.update({ where: { id: renamed.id }, data: { accountNumber: bridge.accountNumber } })
    await assert.rejects(db.$transaction(tx => approvalReference(tx, { id: 0, trackingCode: '', bankAccountId: renamed.id }, 'HISTORY-REFERENCE-123')),
      error => error.status === 409)
    const removed = await DELETE_account(request(admin, '/api/admin/bank-accounts?id=' + registrationId + '&mode=retire', 'DELETE'))
    assert.equal(removed.status, 200)
    assert.equal((await removed.json()).archived, false)
    assert.equal(await db.bankAccount.count({ where: { id: registrationId } }), 0)
    assert.equal((await save(admin, { id: dedicatedId, restore: true }, 'PATCH')).status, 200)
    const restoredBank = await db.bankAccount.findUniqueOrThrow({ where: { id: dedicatedId } })
    const removeAs = (actor, id, mode) => DELETE_account(request(actor, `/api/admin/bank-accounts?id=${id}&mode=${mode}`, 'DELETE'))
    assert.equal((await removeAs(merchant, dedicatedId, 'archive')).status, 403)
    assert.equal((await removeAs(admin, dedicatedId, 'permanent')).status, 409)
    const correction = { ...dedicated, id: dedicatedId, accountNumber: '۰۰۱۲۳۴۵۶۷۸۹۰۱۲۳۴۵۶', revision: restoredBank.updatedAt.toISOString(), replaceIdentity: true }
    assert.equal((await save(merchant, correction, 'PATCH')).status, 403)
    assert.equal((await save(admin, { ...correction, revision: new Date(0).toISOString() }, 'PATCH')).status, 409)
    const invalidCorrection = await save(admin, { ...correction, accountNumber: '1234' }, 'PATCH')
    assert.equal(invalidCorrection.status, 400)
    assert.match((await invalidCorrection.json()).error, /شماره حساب/)
    const duplicateCorrection = await save(admin, { ...correction, accountNumber: otherBank.accountNumber }, 'PATCH')
    assert.equal(duplicateCorrection.status, 409)
    assert.equal((await duplicateCorrection.json()).code, 'PAY_BANK_ACCOUNT_IDENTITY_CONFLICT')
    assert.equal((await db.bankAccount.findUniqueOrThrow({ where: { id: dedicatedId } })).archivedAt, null)
    const corrections = await Promise.all([save(admin, correction, 'PATCH'), save(admin, correction, 'PATCH')])
    assert.deepEqual(corrections.map(response => response.status).sort(), [200, 409])
    const corrected = (await corrections.find(response => response.ok).json()).account
    correctedId = corrected.id
    assert.equal(corrected.active, false)
    assert.equal(corrected.accountNumber, '001234567890123456')
    assert.equal(corrected.cardNumber, restoredBank.cardNumber)
    assert.equal(await db.paySmsSource.count({ where: { bankAccountId: correctedId } }), 0)
    const historicalBank = await db.bankAccount.findUniqueOrThrow({ where: { id: dedicatedId } })
    assert.ok(historicalBank.archivedAt)
    assert.equal(historicalBank.accountNumber, restoredBank.accountNumber)
    assert.deepEqual(await db.paymentReceipt.findUniqueOrThrow({ where: { id: historicReceipt.id } }), historicReceipt)
    assert.deepEqual(await db.paymentReceipt.findUniqueOrThrow({ where: { id: openReceipt.id } }), openReceipt)
    assert.equal((await removeAs(admin, dedicatedId, 'permanent')).status, 409)
    assert.equal((await removeAs(merchant, dedicatedId, 'remove')).status, 403)
    for (const result of await Promise.all([removeAs(admin, dedicatedId, 'remove'), removeAs(admin, dedicatedId, 'remove')])) {
      assert.equal(result.status, 200)
      assert.equal((await result.json()).removed, true)
    }
    const afterRemoval = await (await GET_accounts(request(admin, '/api/admin/bank-accounts'))).json()
    assert.equal([...afterRemoval.accounts, ...afterRemoval.archivedAccounts].some(item => item.id === dedicatedId), false)
    assert.equal((await save(admin, { id: dedicatedId, restore: true }, 'PATCH')).status, 409)
    await assert.rejects(db.bankAccount.update({ where: { id: dedicatedId }, data: { archivedAt: null, active: true } }))
    assert.deepEqual(await db.paymentReceipt.findUniqueOrThrow({ where: { id: historicReceipt.id } }), historicReceipt)
    assert.deepEqual(await db.paymentReceipt.findUniqueOrThrow({ where: { id: openReceipt.id } }), openReceipt)
    assert.equal(await db.auditLog.count({ where: { actorUserId: admin.id, action: 'bank_account.remove', targetId: String(dedicatedId) } }), 1)
    assert.equal((await removeAs(admin, correctedId, 'remove')).status, 200)
    assert.ok((await db.bankAccount.findUniqueOrThrow({ where: { id: correctedId } })).removedAt)
    const short = await save(admin, { ...dedicated, cardNumber: '', accountNumber: '۰۰۱۲۳' })
    assert.equal(short.status, 200, await short.clone().text())
    const shortAccount = (await short.json()).account
    registrationId = shortAccount.id
    assert.equal(shortAccount.accountNumber, '00123')
    assert.equal((await removeAs(admin, registrationId, 'archive')).status, 200)
    assert.ok((await db.bankAccount.findUniqueOrThrow({ where: { id: registrationId } })).archivedAt)
    assert.equal((await removeAs(admin, registrationId, 'permanent')).status, 200)
    assert.equal(await db.bankAccount.count({ where: { id: registrationId } }), 0)
    console.log('Verified full-admin drain, bank re-registration and cross-lifecycle duplicate protection.')
    console.log('Verified account archive is authorized, repeatable, and removes the account from new receiving options.')
  } finally {
    await db.bankAccount.deleteMany({ where: { id: { in: [registrationId, renamedId, bridgeId, otherBankId, correctedId].filter(Boolean) } } })
    if (evidenceInvoiceId) {
      await db.paymentReceipt.deleteMany({ where: { invoiceId: evidenceInvoiceId } })
      await db.payPayment.deleteMany({ where: { invoiceId: evidenceInvoiceId } })
      await db.invoice.delete({ where: { id: evidenceInvoiceId } })
    }
    if (purposeInvoiceId) {
      await db.paymentReceipt.deleteMany({ where: { invoiceId: purposeInvoiceId } })
      await db.invoice.delete({ where: { id: purposeInvoiceId } })
    }
    if (dedicatedId) {
      await db.paySmsSource.deleteMany({ where: { bankAccountId: dedicatedId } })
      await db.bankAccount.deleteMany({ where: { id: dedicatedId } })
    }
    await db.paySmsSource.deleteMany({ where: { bankAccountId: bank.id } })
    await db.bankAccount.deleteMany({ where: { id: bank.id } })
    await fixture.cleanup()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
