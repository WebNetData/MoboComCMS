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
  const { db, load, pay, actors: [admin, , merchant], stamp } = fixture
  const { GET_accounts, DELETE_account, SAVE_account } = load('src/modules/billing/server/http/card-transfer/admin.ts')
  const template = load('src/modules/billing/domain/pay-sms-template.ts').smsBankPresets.find(item => item.bankCode === 'bankmeli')
  const bank = await db.bankAccount.create({ data: {
    bankName: stamp, holderName: 'Synthetic receiving account',
    accountNumber: '59001', cardNumber: '7777777777777771', collectionUse: 'GENERAL', active: true,
  } })
  let dedicatedId, purposeInvoiceId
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
    const remove = actor => DELETE_account(request(actor, '/api/admin/bank-accounts?id=' + bank.id, 'DELETE'))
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
    console.log('Verified account archive is authorized, repeatable, and removes the account from new receiving options.')
  } finally {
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
