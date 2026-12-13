const assert = require('node:assert/strict')

// Runs inside the disposable PostgreSQL collection suite, with real intake and settlement.
module.exports = async function rotation({ prisma, load, admin, invoice, prepare, gateway, put, key, policy, rotationAccounts, extraSmsSources, users, stamp }) {
  const { smsBankPresets } = load('src/modules/billing/domain/pay-sms-template.ts')
  const { saveSmsSource } = load('src/modules/billing/server/pay/sms/admin.ts')
  const { receiveForwardedSms } = load('src/modules/billing/server/pay/sms/forwarder.ts')
  const { baleGatewayReady } = load('src/modules/billing/server/pay/bale/collection-context.ts')
  const { changeBaleCheckout } = load('src/modules/billing/server/pay/bale/collection-view.ts')
  const { NextRequest } = require('next/server')
  const cards = []
  for (const [index, bankCode] of ['bankmeli', 'bankmeli', 'bankmeli', 'bankmellat'].entries()) {
    const account = await prisma.bankAccount.create({ data: {
      bankName: bankCode, holderName: 'Synthetic', accountNumber: '000008731' + index, cardNumber: '777777777777781' + index,
      sortOrder: Math.floor(index / 2), active: true, smsAutoVerify: true, collectionUse: 'MOBOCOM_PAY',
    } })
    rotationAccounts.push(account.id)
    const template = smsBankPresets.find(p => p.bankCode === bankCode)
    const saved = await saveSmsSource(admin, { label: 'Synthetic ' + index, bankAccountId: account.id, template, format: 'FORWARDER_V1', verified: true, active: true })
    extraSmsSources.push(saved.source.id)
    const buyer = await prisma.user.create({ data: { email: stamp + '-rotation-' + index + '@example.invalid', passwordHash: '!', role: 'CUSTOMER', status: 'ACTIVE' } })
    users.push(buyer)
    cards.push({ account, bankCode, buyer, ...saved })
  }
  const setup = async (fixed = null) => prisma.gateway.update({ where: { id: gateway.id }, data: {
    active: true, config: JSON.stringify({ autoVerify: true, autoSources: ['SMS'], autoBankAccountId: fixed }),
  } })
  await setup()
  await put(key, JSON.stringify({ ...policy.defaults(), incomingEnabled: true, bankAccountIds: rotationAccounts,
    bale: { enabled: true, minAdjustmentRial: '10', maxAdjustmentRial: '990', minutes: 15 } }))
  const issue = async bill => {
    const { txnId } = await prepare(bill)
    return prisma.payBaleCollection.findUniqueOrThrow({ where: { id: txnId } })
  }
  const next = async () => issue(await invoice(48200000))
  const batch = []
  for (const card of cards) {
    assert.equal(await baleGatewayReady(undefined, gateway.id), true)
    const bill = await invoice(48200000, 'IRR', 'WALLET_TOPUP', card.buyer.id)
    const quote = await issue(bill)
    assert.equal(quote.bankAccountId, card.account.id, 'next eligible account in display order')
    assert.deepEqual(JSON.parse(quote.sourceBindings).sms, [{ id: card.source.id, version: card.source.version }])
    assert.deepEqual(await issue(bill), quote)
    const request = new NextRequest('https://mobocom.invalid/pay/bank/' + quote.id)
    const checkout = await changeBaleCheckout(quote.id, request, 'accept')
    assert.equal(checkout.bank.cardNumber, card.account.cardNumber)
    batch.push(quote)
  }
  const bills = []
  for (const card of cards) bills.push(await invoice(48200000, 'IRR', 'WALLET_TOPUP', card.buyer.id))
  const burst = await Promise.all(bills.map(issue))
  assert.deepEqual(new Set(burst.map(row => row.bankAccountId)), new Set(rotationAccounts))
  assert.equal(new Set([...batch, ...burst].map(row => row.collectedRial)).size, 8)
  const { prepareBaleGateway } = load('src/modules/billing/server/pay/bale/collection-create.ts')
  const aborted = await invoice(48200000)
  const cursor = () => prisma.payBankRotation.findUniqueOrThrow({ where: { gatewayId: gateway.id } })
  const position = await cursor()
  await assert.rejects(prisma.$transaction(async tx => {
    await prepareBaleGateway(gateway.id, aborted.number, tx)
    throw new Error('abort synthetic checkout')
  }), /abort synthetic checkout/)
  assert.equal(await prisma.payBaleCollection.count({ where: { invoiceId: aborted.id } }), 0)
  assert.deepEqual(await cursor(), position)
  const send = (source, destination, row) => {
    const bank = source.bankCode, account = destination.account.accountNumber
    const sms = bank === 'bankmeli'
      ? 'بانک ملی ایران\nانتقال:' + row.collectedRial + '+\nحساب:' + account.slice(-5) + '\nمانده:987654321\n0922-19:57'
      : 'حساب' + account + '\nواریز' + row.collectedRial + '\nمانده987654321\n05/09/22-19:57'
    return receiveForwardedSms(source.source.id, Buffer.from(JSON.stringify({ sms, bank, token: source.secret })))
  }
  assert.equal((await send(cards[1], cards[0], batch[0])).code, 'SMS_FORWARDER_ACCOUNT_MISMATCH')
  assert.equal((await send(cards[1], cards[1], batch[0])).code, 'NO_EXACT_QUOTE')
  assert.equal((await send(cards[3], cards[3], batch[0])).code, 'NO_EXACT_QUOTE')
  assert.equal(await prisma.payment.count({ where: { invoiceId: { in: batch.map(row => row.invoiceId) } } }), 0)
  const credits = () => prisma.walletTx.findMany({ where: { userId: { in: cards.map(c => c.buyer.id) }, type: 'TOPUP', status: 'DONE' },
    select: { userId: true, invoiceId: true, amountMinor: true }, orderBy: { invoiceId: 'asc' } })
  assert.deepEqual(await credits(), [])
  for (const i of [2, 0, 3, 1]) {
    const result = await send(cards[i], cards[i], batch[i])
    assert.equal(result.financialApproval, true, result.code)
    assert.equal((await send(cards[i], cards[i], batch[i])).duplicate, true)
    assert.equal(await prisma.payment.count({ where: { invoiceId: batch[i].invoiceId, provider: 'MOBOCOM_PAY' } }), 1)
  }
  assert.deepEqual(await credits(), batch.map((row, i) => ({ invoiceId: row.invoiceId, userId: cards[i].buyer.id, amountMinor: row.principalRial })))
  assert.equal(await prisma.payment.count({ where: { invoiceId: { in: burst.map(row => row.invoiceId) } } }), 0)
  await setup(rotationAccounts[2])
  assert.equal((await next()).bankAccountId, rotationAccounts[2])
  assert.deepEqual(await cursor(), position)
  await setup()
  assert.equal((await next()).bankAccountId, rotationAccounts[0])
  await prisma.bankAccount.update({ where: { id: rotationAccounts[1] }, data: { smsAutoVerify: false } })
  assert.equal((await next()).bankAccountId, rotationAccounts[2])
  assert.equal((await next()).bankAccountId, rotationAccounts[3])
  // A second verified Melli account outside the pool reports the same five digits.
  const alias = await prisma.bankAccount.create({ data: { bankName: 'bankmeli', holderName: 'Synthetic', accountNumber: '9911187310',
    cardNumber: '7777777777777829', active: true, smsAutoVerify: true, collectionUse: 'MOBOCOM_PAY' } })
  rotationAccounts.push(alias.id)
  const collision = await saveSmsSource(admin, { label: 'Ambiguous', bankAccountId: alias.id,
    template: smsBankPresets.find(p => p.bankCode === 'bankmeli'), format: 'FORWARDER_V1', verified: true, active: true })
  extraSmsSources.push(collision.source.id)
  const ambiguous = burst.find(row => row.bankAccountId === cards[0].account.id)
  await changeBaleCheckout(ambiguous.id, new NextRequest('https://mobocom.invalid/pay/bank/' + ambiguous.id), 'accept')
  assert.equal((await send(cards[0], cards[0], ambiguous)).code, 'SMS_FORWARDER_ACCOUNT_MISMATCH')
  assert.equal((await credits()).length, 4)
  console.log('Rotation: 3 Melli + Mellat, overlap, pinned, retries, cross-account denial, replay, disabled account')
}
