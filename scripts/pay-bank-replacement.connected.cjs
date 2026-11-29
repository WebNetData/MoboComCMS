const assert = require('node:assert/strict')
const { createHash, randomBytes, randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const setup = require('./pay-center.fixture.cjs')

async function main() {
  const f = await setup('bank-replacement')
  const { db, pay, load, actors: [admin, , merchant], bank, gateway, terminal, stamp } = f
  let target, duplicate, fromSource
  const suffix = randomBytes(3).readUIntBE(0, 3).toString().slice(-4).padStart(4, '0')
  const originalNumber = '2' + suffix
  const replacementNumber = '7' + suffix
  try {
    await db.bankAccount.update({ where: { id: bank.id }, data: { accountNumber: originalNumber, cardNumber: '7777777777777708' } })
    target = await db.bankAccount.create({ data: { bankName: stamp + ' target', holderName: stamp, accountNumber: replacementNumber, cardNumber: '7777777777777716', active: true } })
    await f.setPolicy({ bankAccountIds: [bank.id], bale: { ...f.policy.defaults().bale, enabled: true } })
    const config = JSON.stringify({ autoVerify: true, autoSources: ['SMS'], autoBankAccountId: bank.id })
    await db.gateway.update({ where: { id: gateway.id }, data: { config } })
    await db.payMerchant.update({ where: { id: f.merchant.id }, data: { baleAllowed: true } })
    await db.payTerminal.update({ where: { id: terminal.id }, data: { bankAccountId: bank.id, baleEnabled: true } })
    const template = load('src/modules/billing/domain/pay-sms-template.ts').smsBankPresets.find(row => row.bankCode === 'bankmeli')
    const sourceFor = id => pay.saveSmsSource(admin, { label: stamp, bankAccountId: id, template, verified: true, active: true, format: 'FORWARDER_V1' })
    fromSource = await sourceFor(bank.id)
    await assert.rejects(pay.bankReplacementPreview(merchant, bank.id, target.id), error => error.status === 403)
    const blocked = await pay.bankReplacementPreview(admin, bank.id, target.id)
    assert.ok(blocked.blocking.length)
    assert.equal(blocked.smsReady, false)
    const confirm = (preview, actor = admin) => pay.replacePayBankAccount(actor, { from: bank.id, to: target.id, confirmed: true, fingerprint: preview.fingerprint })
    await assert.rejects(confirm(blocked), error => error.status === 409)
    await sourceFor(target.id)
    await assert.rejects(confirm(blocked), error => error.status === 409)
    duplicate = await db.bankAccount.create({ data: { bankName: stamp + ' ambiguous', holderName: stamp, accountNumber: '98' + originalNumber,
      cardNumber: '7777777777777724', active: true } })
    await sourceFor(duplicate.id)
    assert.ok((await pay.bankReplacementPreview(admin, bank.id, duplicate.id)).blocking.some(reason => reason.includes('تکراری')))
    const asked = await pay.createPayPayment(merchant, { terminalId: terminal.id, externalId: stamp, amountRial: '1290000' }, randomUUID())
    const sess = randomBytes(32).toString('base64url')
    const { encryptPanelCredential } = load('src/modules/providers/server/panel-credentials.ts')
    await db.payPayment.update({ where: { id: asked.id }, data: { payerSessionHash: createHash('sha256').update(sess).digest('hex'),
      payerPhoneCiphertext: encryptPanelCredential('+989121212121'), payerPhoneLast4: '2121', payerVerifiedAt: new Date(), payerSessionExpiresAt: new Date(Date.now() + 3600000) } })
    const payer = new NextRequest('https://mobocom.invalid/pay/' + asked.id, { headers: { cookie: 'pay_payer_' + asked.id + '=' + sess } })
    const started = await pay.startPayGateway(payer, asked.id, { gatewayRef: 'db:' + gateway.id })
    const quote = await db.payBaleCollection.findFirstOrThrow({ where: { invoiceId: started.invoiceId } })
    const { baleCheckout, changeBaleCheckout } = load('src/modules/billing/server/pay/bale/collection-view.ts')
    await changeBaleCheckout(quote.id, payer, 'accept')
    const originalCheckout = await baleCheckout(quote.id, payer)
    const unopened = await pay.createPayPayment(merchant, { terminalId: terminal.id, externalId: stamp + ' unopened',
      amountRial: '1390000' }, randomUUID())
    const unopenedSession = randomBytes(32).toString('base64url')
    await db.payPayment.update({ where: { id: unopened.id }, data: { payerSessionHash: createHash('sha256').update(unopenedSession).digest('hex'),
      payerPhoneCiphertext: encryptPanelCredential('+989121212121'), payerPhoneLast4: '2121', payerVerifiedAt: new Date(), payerSessionExpiresAt: new Date(Date.now() + 3600000) } })
    const unopenedPayer = new NextRequest('https://mobocom.invalid/pay/' + unopened.id, { headers: { cookie: 'pay_payer_' + unopened.id + '=' + unopenedSession } })
    const preview = await pay.bankReplacementPreview(admin, bank.id, target.id)
    assert.deepEqual(preview.blocking, [])
    assert.equal(preview.gateways[0].pinned, true)
    assert.equal(preview.openPayments, 2)
    const { payAdminHttp } = load('src/modules/billing/server/http/pay.ts')
    const headers = new Headers(admin.req.headers); headers.delete('origin')
    const missingOrigin = await payAdminHttp(new NextRequest('https://mobocom.invalid/api/admin/mobocom-pay/bank-replacement', {
      method: 'POST', headers, body: JSON.stringify({ from: bank.id, to: target.id, confirmed: true, fingerprint: preview.fingerprint }),
    }), { params: Promise.resolve({ resource: 'bank-replacement' }) })
    assert.equal(missingOrigin.status, 403)
    const attempts = await Promise.allSettled([confirm(preview), confirm(preview)])
    assert.equal(attempts.filter(item => item.status === 'fulfilled').length, 1, attempts.map(item => item.status === 'rejected' && item.reason.message).join(' | '))
    assert.equal((await db.payTerminal.findUniqueOrThrow({ where: { id: terminal.id } })).bankAccountId, target.id)
    assert.equal(JSON.parse((await db.gateway.findUniqueOrThrow({ where: { id: gateway.id } })).config).autoBankAccountId, target.id)
    const { paySettings } = load('src/modules/billing/server/pay/settings.ts')
    assert.deepEqual((await paySettings.read()).bankAccountIds, [target.id])
    assert.equal((await db.payPayment.findUniqueOrThrow({ where: { id: asked.id } })).assignedBankAccountId, bank.id)
    assert.equal((await db.payBaleCollection.findUniqueOrThrow({ where: { id: quote.id } })).bankAccountId, bank.id)
    const oldCheckout = await baleCheckout(quote.id, payer)
    assert.equal(oldCheckout.receiptOnly, originalCheckout.receiptOnly)
    assert.equal(oldCheckout.bank?.cardNumber, originalCheckout.bank?.cardNumber)
    assert.equal((await db.paySmsSource.findUniqueOrThrow({ where: { id: fromSource.source.id } })).active, true)
    assert.ok((await pay.checkoutView(unopened.id, unopenedPayer)).gateways.some(option => option.ref === 'db:' + gateway.id))
    const laterStart = await pay.startPayGateway(unopenedPayer, unopened.id, { gatewayRef: 'db:' + gateway.id })
    const laterQuote = await db.payBaleCollection.findFirstOrThrow({ where: { invoiceId: laterStart.invoiceId } })
    assert.equal(laterQuote.bankAccountId, bank.id)
    await changeBaleCheckout(laterQuote.id, unopenedPayer, 'accept')
    const fresh = await pay.createPayPayment(merchant, { terminalId: terminal.id, externalId: stamp + ' after', amountRial: '1300000' }, randomUUID())
    assert.equal((await db.payPayment.findUniqueOrThrow({ where: { id: fresh.id } })).assignedBankAccountId, target.id)
    const { bankCutoverAllowed } = load('src/modules/billing/server/pay/bank-cutover-history.ts')
    const old = await db.payPayment.findUniqueOrThrow({ where: { id: asked.id } })
    assert.equal(await db.$transaction(tx => bankCutoverAllowed(tx, bank.id, old.createdAt, gateway.id)), true)
    assert.equal(await db.$transaction(tx => bankCutoverAllowed(tx, bank.id, new Date(Date.now() + 5000), gateway.id)), false)
    assert.equal(await db.auditLog.count({ where: { action: 'mobocom-pay.bank-replacement', actorUserId: admin.id } }), 1)
    console.log('Bank replacement: authorized atomic gateway/pool/terminal switch, stale plan, SMS readiness, old and new routing snapshots.')
  } finally {
    const invoices = await db.payPayment.findMany({ where: { merchantId: f.merchant.id, invoiceId: { not: null } }, select: { invoiceId: true } })
    if (invoices.length) await db.$transaction(async tx => {
      await tx.$executeRawUnsafe('ALTER TABLE "PayBaleCollection" DISABLE TRIGGER "PayBaleCollection_no_delete"')
      await tx.payBaleCollection.deleteMany({ where: { invoiceId: { in: invoices.map(row => row.invoiceId) } } })
      await tx.$executeRawUnsafe('ALTER TABLE "PayBaleCollection" ENABLE TRIGGER "PayBaleCollection_no_delete"')
    })
    await db.paySmsSource.deleteMany({ where: { bankAccountId: { in: [bank.id, target?.id, duplicate?.id].filter(Boolean) } } })
    if (target) await db.payTerminal.updateMany({ where: { id: terminal.id, bankAccountId: target.id }, data: { bankAccountId: null } })
    await f.cleanup()
    if (target || duplicate) {
      const cleanup = new (require('@prisma/client').PrismaClient)()
      try { await cleanup.bankAccount.deleteMany({ where: { id: { in: [target?.id, duplicate?.id].filter(Boolean) } } }) }
      finally { await cleanup.$disconnect() }
    }
  }
}
main().catch(error => {console.error(error);process.exitCode=1})
