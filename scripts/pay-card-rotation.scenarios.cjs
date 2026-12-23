const assert = require('node:assert/strict')

// Runs inside the disposable PostgreSQL collection suite, with real intake and settlement.
module.exports = async function rotation({ prisma, load, loadWithDb, admin, partialActors, invoice, prepare, upload, gateway, put, key, policy, rotationAccounts, extraSmsSources, users, stamp, advanceClock }) {
  const { smsBankPresets } = load('src/modules/billing/domain/pay-sms-template.ts')
  const { saveSmsSource } = load('src/modules/billing/server/pay/sms/admin.ts')
  const { receiveForwardedSms } = load('src/modules/billing/server/pay/sms/forwarder.ts')
  const { baleCollectionContext, baleGatewayReady } = load('src/modules/billing/server/pay/bale/collection-context.ts')
  const { changeBaleCheckout } = load('src/modules/billing/server/pay/bale/collection-view.ts')
  const { configureSmsHeartbeat, receiveSmsHeartbeat } = load('src/modules/billing/server/pay/sms/heartbeat.ts')
  const { paySmsOperationalHealth } = load('src/modules/billing/server/pay/operational-health.ts')
  const { transferMonitor } = load('src/modules/billing/server/pay/transfer-operations/monitor.ts')
  const { sampleMonitoring } = load('src/modules/notifications/server/operations-monitor.ts')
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
  const receiving = { ...policy.defaults(), incomingEnabled: true, bankAccountIds: rotationAccounts,
    bale: { enabled: true, minAdjustmentRial: '10', maxAdjustmentRial: '990', minutes: 15 } }
  await put(key, JSON.stringify(receiving))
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
  const enableHeartbeat = card => configureSmsHeartbeat(admin, {
    sourceId: card.source.id, sourceVersion: card.source.version, configVersion: 0, intervalSeconds: 60,
  })
  const ping = (card, sequence) => receiveSmsHeartbeat(card.source.id, card.secret, {
    version: 1, sourceVersion: card.source.version, configVersion: 1, sequence, sentAt: new Date().toISOString(),
  })
  await enableHeartbeat(cards[0])
  await enableHeartbeat(cards[2])
  await enableHeartbeat(cards[3])
  await ping(cards[0], 1)
  await ping(cards[2], 1)
  advanceClock(181_000)
  await ping(cards[2], 2)
  assert.deepEqual(await paySmsOperationalHealth(), { online: 1, stale: 1, awaiting: 1 })
  const cardReport = (await transferMonitor(admin)).cardHealth
  assert.equal(cardReport.truncated, false)
  const monitoredCards = new Map(cardReport.accounts.map(row => [row.id, row]))
  assert.equal(monitoredCards.get(cards[0].account.id).state, 'HEARTBEAT_STALE')
  assert.equal(monitoredCards.get(cards[1].account.id).state, 'SMS_OFF')
  assert.equal(monitoredCards.get(cards[3].account.id).state, 'RECENT_MESSAGE',
    'a current valid SMS is evidence even before the first separate heartbeat')
  assert.equal(monitoredCards.get(cards[0].account.id).cardLast4, cards[0].account.cardNumber.slice(-4))
  assert.doesNotMatch(JSON.stringify(cardReport), /7777777777|000008731/)
  const { transferCardState } = load('src/modules/billing/domain/pay-transfer-operations.ts')
  assert.equal(transferCardState(true, [], true), 'NO_READY_SOURCE')
  assert.equal(transferCardState(true, [], false), 'UNOBSERVED')
  const rejectedOnHealthyConnection = await send(cards[2], cards[0], batch[0])
  assert.equal(rejectedOnHealthyConnection.code, 'SMS_FORWARDER_ACCOUNT_MISMATCH')
  const afterRejection = await transferMonitor(admin)
  const receivingSource = afterRejection.sources.find(source => source.id === cards[2].source.id)
  assert.equal(receivingSource.connection.state, 'ONLINE')
  assert.equal(receivingSource.health, 'REJECTIONS')
  assert.equal(afterRejection.cardHealth.accounts.find(account => account.id === cards[2].account.id).state, 'CHECK_SMS')
  const awaiting = (await transferMonitor(admin)).sources.find(source => source.id === cards[3].source.id)
  assert.equal(awaiting.connection.state, 'AWAITING')
  assert.equal(transferCardState(true, [{ ...awaiting, health: 'UNKNOWN' }], true), 'UNOBSERVED')
  const smsSignal = async () => (await sampleMonitoring({})).signals.find(signal => signal.id === 'mobocom-pay-sms-liveness')
  assert.equal((await smsSignal()).status, 'warning')
  assert.doesNotMatch((await smsSignal()).detail, /000008731|7777777777/)
  assert.equal((await next()).bankAccountId, rotationAccounts[0], 'legacy/default policy keeps stale sources in rotation')
  await put(key, JSON.stringify({ ...receiving, preferHealthySms: true }))
  async function rotatedDestinations(count) {
    const ids = new Set()
    for (let i = 0; i < count; i++) ids.add((await next()).bankAccountId)
    return ids
  }
  assert.deepEqual(await rotatedDestinations(4), new Set([rotationAccounts[2], rotationAccounts[3]]),
    'an online alternate removes a fully stale candidate while an awaiting candidate stays eligible')
  const inFlightIndex = burst.findIndex(row => row.bankAccountId === rotationAccounts[0])
  assert.deepEqual(await issue(bills[inFlightIndex]), burst[inFlightIndex], 'existing quote retains its destination and source binding')
  await setup(rotationAccounts[0])
  assert.equal((await next()).bankAccountId, rotationAccounts[0], 'fixed gateway destination remains available')
  await setup()
  await ping(cards[0], 2)
  assert.deepEqual(await paySmsOperationalHealth(), { online: 2, stale: 0, awaiting: 1 })
  assert.equal((await smsSignal()).status, 'ok')
  assert.ok((await rotatedDestinations(3)).has(rotationAccounts[0]),
    'an authenticated current heartbeat returns the card to rotation')
  advanceClock(181_000)
  assert.ok((await rotatedDestinations(3)).has(rotationAccounts[0]),
    'the normal pool remains available when no candidate has a fresh heartbeat')
  await ping(cards[2], 3)
  const second = await saveSmsSource(admin, {
    label: 'Synthetic independent Melli forwarder', bankAccountId: cards[0].account.id, format: 'FORWARDER_V1',
    template: smsBankPresets.find(preset => preset.bankCode === cards[0].bankCode), verified: true, active: true,
  })
  extraSmsSources.push(second.source.id)
  const mixedBill = await invoice(48200000, 'IRR', 'WALLET_TOPUP', cards[0].buyer.id)
  const otherQuotes = []
  for (let i = 0; i < 3; i++) otherQuotes.push(await issue(i === 0 ? mixedBill : await invoice(48200000, 'IRR', 'WALLET_TOPUP', cards[0].buyer.id)))
  const mixedQuote = otherQuotes.find(row => row.bankAccountId === cards[0].account.id)
  assert(mixedQuote, 'a valid unmonitored source keeps its card eligible alongside a stale source')
  assert.deepEqual(new Set(JSON.parse(mixedQuote.sourceBindings).sms.map(binding => binding.id)), new Set([cards[0].source.id, second.source.id]))

  await enableHeartbeat(second)
  await ping(second, 1)
  advanceClock(181_000)
  await ping(cards[2], 4)
  assert.deepEqual(await rotatedDestinations(4), new Set([cards[2].account.id, cards[3].account.id]),
    'both sources must be stale to exclude a mixed card from automatic rotation')

  // Hold a real checkout after its source query establishes the old snapshot.
  // Let the authenticated heartbeat commit before the allocation continues.
  const raceBill = await invoice(48200000, 'IRR', 'WALLET_TOPUP', cards[0].buyer.id)
  let reportSources, resume
  const readSources = new Promise(resolve => { reportSources = resolve })
  const barrier = new Promise(resolve => { resume = resolve })
  let held = false
  const checkoutReader = prisma.$extends({ query: { paySmsSource: {
    async findMany({ args, query }) {
      const rows = await query(args)
      if (!held && rows.some(row => row.id === second.source.id)) {
        held = true
        reportSources()
        await barrier
      }
      return rows
    },
  } } })
  const allocation = loadWithDb(checkoutReader)('src/modules/billing/server/pay/bale/collection-create.ts')
  const concurrent = allocation.prepareBaleGateway(gateway.id, raceBill.number)
  try {
    await Promise.race([
      readSources,
      concurrent.then(() => { throw Error('Checkout finished before the fixture reached the source read') }),
    ])
    const seen = await ping(second, 2)
    assert.deepEqual([seen.received, seen.duplicate, seen.financialApproval], [true, false, false])
  } finally {
    resume()
    // Always finish outstanding work before the outer test removes fixtures.
    await Promise.allSettled([concurrent])
  }
  const interleaved = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: (await concurrent).txnId } })
  assert([cards[2].account.id, cards[3].account.id].includes(interleaved.bankAccountId),
    'checkout already holding its validated snapshot spends a turn on the eligible pool in that snapshot')
  assert.deepEqual(await issue(raceBill), interleaved, 'reopening after recovery preserves the existing quote')
  const later = []
  for (let i = 0; i < 3; i++) later.push(await issue(await invoice(48200000, 'IRR', 'WALLET_TOPUP', cards[0].buyer.id)))
  assert(later.some(row => row.bankAccountId === cards[0].account.id), 'a newly opened checkout sees the committed heartbeat')
  assert.equal(new Set([mixedQuote, interleaved, ...later].map(row => row.collectedRial)).size, 5)
  assert.equal(await prisma.payment.count({ where: { invoiceId: { in: [interleaved.invoiceId, ...later.map(row => row.invoiceId)] } } }), 0)

  const { SAVE_account } = load('src/modules/billing/server/http/card-transfer/admin.ts')
  const readBank = id => prisma.bankAccount.findUniqueOrThrow({ where: { id } })
  const rotationRequest = (id, enabled, revision, actor = admin, withoutOrigin = false) => {
    const headers = new Headers(actor.req.headers)
    if (withoutOrigin) headers.delete('origin')
    return SAVE_account(new NextRequest('https://mobocom.invalid/api/admin/bank-accounts', {
      method: 'PATCH', headers, body: JSON.stringify({ id, enabled, revision, receivingRule: 'rotation' }),
    }))
  }
  const setRotation = async (id, enabled) => {
    const response = await rotationRequest(id, enabled, (await readBank(id)).updatedAt.toISOString())
    assert.equal(response.status, 200, await response.clone().text())
    assert.deepEqual(await response.json(), { id, automaticRoutingPaused: !enabled })
  }
  const firstBank = cards[0].account.id
  await setup(firstBank)
  const earlierBill = await invoice(49000000)
  const earlier = await issue(earlierBill)
  await setup()
  const originalBank = await readBank(firstBank)
  assert.equal(originalBank.automaticRoutingPaused, false)
  const originalRevision = originalBank.updatedAt.toISOString()
  for (const actor of partialActors) assert.equal((await rotationRequest(firstBank, false, originalRevision, actor)).status, 403)
  assert.equal((await rotationRequest(firstBank, false, originalRevision, admin, true)).status, 403)
  assert.equal((await rotationRequest(firstBank, false, 'invalid')).status, 422)
  const contested = await Promise.all([
    rotationRequest(firstBank, false, originalRevision),
    rotationRequest(firstBank, false, originalRevision),
  ])
  assert.deepEqual(contested.map(result => result.status).sort(), [200, 409])
  const paused = await readBank(firstBank)
  assert.deepEqual({ ...paused, updatedAt: originalBank.updatedAt }, { ...originalBank, automaticRoutingPaused: true })
  assert.equal((await rotationRequest(firstBank, true, originalRevision)).status, 409)
  assert.equal((await rotatedDestinations(4)).has(firstBank), false, 'new rotating quotes exclude the paused card even with a current heartbeat')
  for (const { account } of cards.slice(2)) await setRotation(account.id, false)
  const manual = await prisma.$transaction(tx => baleCollectionContext(tx, gateway.id, undefined, {}, { reserveTurn: true }))
  assert.equal(manual.bank.id, cards[1].account.id, 'merchant manual fallback uses only unpaused candidates')
  await setRotation(cards[1].account.id, false)
  const declined = await invoice(49000000)
  const beforeDecline = await cursor()
  const allPaused = error => error.code === 'PAY_BANK_ROTATION_PAUSED'
  await assert.rejects(issue(declined), allPaused)
  await assert.rejects(prisma.$transaction(tx => baleCollectionContext(tx, gateway.id, undefined, {}, { reserveTurn: true })), allPaused)
  assert.equal(await prisma.payBaleCollection.count({ where: { invoiceId: declined.id } }), 0)
  assert.deepEqual(await cursor(), beforeDecline)
  assert.deepEqual(await issue(earlierBill), earlier, 'a paused rotation preserves a previously issued quote')
  const checkout = await changeBaleCheckout(earlier.id, new NextRequest('https://mobocom.invalid/pay/bank/' + earlier.id), 'accept')
  assert.equal(checkout.bank.cardNumber, cards[0].account.cardNumber)
  const accepted = await send(cards[0], cards[0], earlier)
  assert.equal(accepted.financialApproval, true, accepted.code)
  assert.equal((await send(cards[0], cards[0], earlier)).duplicate, true)
  assert.equal(await prisma.payment.count({ where: { invoiceId: earlier.invoiceId, provider: 'MOBOCOM_PAY' } }), 1)
  const assigned = await prisma.$transaction(tx => baleCollectionContext(tx, gateway.id, undefined, {}, { reserveTurn: true, assignedBankAccountId: firstBank }))
  assert.equal(assigned.bank.id, firstBank)
  await setup(firstBank)
  assert.equal((await next()).bankAccountId, firstBank, 'a configured fixed destination is outside floating rotation')
  await setup()

  await setRotation(firstBank, true)
  assert.equal((await issue(declined)).bankAccountId, firstBank, 'resuming opens the route again without touching the old quote')
  const auditTrail = await prisma.auditLog.findMany({
    where: { actorUserId: admin.id, action: 'bank_account.automatic_rotation', targetType: 'BankAccount', targetId: String(firstBank) },
    select: { metadata: true }, orderBy: { id: 'asc' },
  })
  assert.deepEqual(auditTrail.map(row => JSON.parse(row.metadata)), [{ enabled: false }, { enabled: true }])
  for (const { account } of cards.slice(1)) await setRotation(account.id, true)

  await put(key, JSON.stringify({ ...receiving, bankAccountIds: [firstBank] }))
  const interruptedBill = await invoice(49000000)
  let sawFirstSource, continueAllocation
  const firstSourceRead = new Promise(resolve => { sawFirstSource = resolve })
  const continueAfterPause = new Promise(resolve => { continueAllocation = resolve })
  let sawSource = false
  const rotationReader = prisma.$extends({ query: { paySmsSource: {
    async findMany({ args, query }) {
      const rows = await query(args)
      if (!sawSource && rows.some(row => row.bankAccountId === firstBank)) {
        sawSource = true
        sawFirstSource()
        await continueAfterPause
      }
      return rows
    },
  } } })
  const rotationAllocation = loadWithDb(rotationReader)('src/modules/billing/server/pay/bale/collection-create.ts')
  const interrupted = rotationAllocation.prepareBaleGateway(gateway.id, interruptedBill.number)
    .then(quote => ({ quote }), error => ({ error }))
  try {
    await Promise.race([
      firstSourceRead,
      interrupted.then(() => { throw Error('Checkout finished before rotation could be paused') }),
    ])
    await setRotation(firstBank, false)
  } finally {
    continueAllocation()
    await interrupted
  }
  assert.equal((await interrupted).error?.code, 'PAY_BANK_ROTATION_PAUSED',
    'a source snapshot read before the committed pause cannot issue a later floating quote')
  assert.equal(await prisma.payBaleCollection.count({ where: { invoiceId: interruptedBill.id } }), 0)
  await setRotation(firstBank, true)

  const secondBank = cards[2].account.id
  await put(key, JSON.stringify({
    ...receiving, bankAccountIds: [firstBank, secondBank], balanceOpenQuotes: true,
  }))
  const outstanding = () => ({
    activeInvoiceId: { not: null }, status: 'PENDING', expiresAt: { gt: new Date() },
    invoice: { status: 'UNPAID' },
  })
  const existingSecond = await prisma.payBaleCollection.count({ where: { ...outstanding(), bankAccountId: secondBank } })
  const existingFirst = await prisma.payBaleCollection.count({ where: { ...outstanding(), bankAccountId: firstBank } })
  await setup(firstBank)
  const keep = await invoice(48700000)
  const originalQuote = await issue(keep)
  const extra = Math.max(0, existingSecond + 4 - existingFirst - 1)
  for (let i = 0; i < extra; i++) assert.equal((await issue(await invoice(48700000))).bankAccountId, firstBank)
  await setup()
  const balancingBills = []
  for (let i = 0; i < 3; i++) balancingBills.push(await invoice(48700000))
  const balanced = await Promise.all(balancingBills.map(issue))
  assert.ok(balanced.every(quote => quote.bankAccountId === secondBank), 'fresh quotes use the less loaded account')
  assert.equal(new Set(balanced.map(quote => quote.collectedRial)).size, balancingBills.length)
  assert.deepEqual(await issue(keep), originalQuote, 'reopening retains the original reservation as distribution changes')
  assert.equal(await prisma.payment.count({ where: { invoiceId: { in: balancingBills.map(row => row.id) } } }), 0)

  const countOpen = bankAccountId => prisma.payBaleCollection.count({ where: { ...outstanding(), bankAccountId } })
  const beforeFirstCap = await countOpen(firstBank)
  const beforeSecondCap = await countOpen(secondBank)
  const limited = { ...receiving, bankAccountIds: [firstBank, secondBank], bankOpenQuoteLimits: {
    [firstBank]: beforeFirstCap + 1, [secondBank]: beforeSecondCap + 2,
  } }
  await put(key, JSON.stringify(limited))
  const limitedBills = []
  for (let i = 0; i < 4; i++) limitedBills.push(await invoice(48700000))
  const attempts = await Promise.allSettled(limitedBills.map(issue))
  const issued = attempts.filter(result => result.status === 'fulfilled').map(result => result.value)
  const denied = attempts.filter(result => result.status === 'rejected')
  assert.equal(denied.length, 1)
  assert.equal(denied[0].reason.code, 'PAY_BANK_ROTATION_CAPACITY')
  assert.equal(issued.filter(quote => quote.bankAccountId === firstBank).length, 1)
  assert.equal(issued.filter(quote => quote.bankAccountId === secondBank).length, 2)
  assert.equal(new Set(issued.map(quote => quote.collectedRial)).size, 3)
  assert.equal(await countOpen(firstBank), limited.bankOpenQuoteLimits[firstBank])
  assert.equal(await countOpen(secondBank), limited.bankOpenQuoteLimits[secondBank])
  assert.deepEqual(await issue(keep), originalQuote, 'reopening uses its reservation even when the open-quote cap is full')

  advanceClock(181_000)
  await ping(cards[2], 5)
  const roomOnStaleCard = { ...limited, bankOpenQuoteLimits: { ...limited.bankOpenQuoteLimits,
    [firstBank]: limited.bankOpenQuoteLimits[firstBank] + 1,
  } }
  await put(key, JSON.stringify({ ...roomOnStaleCard, preferHealthySms: true }))
  const healthCapacityBill = await invoice(48700000)
  await assert.rejects(issue(healthCapacityBill), error => error.code === 'PAY_BANK_ROTATION_CAPACITY')
  assert.equal(await prisma.payBaleCollection.count({ where: { invoiceId: healthCapacityBill.id } }), 0)
  await put(key, JSON.stringify(roomOnStaleCard))
  assert.equal((await issue(healthCapacityBill)).bankAccountId, firstBank)

  await put(key, JSON.stringify({ ...receiving, preferHealthySms: true }))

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
  const settled = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: batch[0].id }, include: { notice: true } })
  assert(settled.notice)
  advanceClock(+settled.notice.receivedAt + 86_400_000 - Date.now())
  const reportReader = new Proxy(prisma, { get(target, key) {
    if (key === '$transaction') return (work, options) => target.$transaction(async tx => {
      await tx.$queryRaw`SELECT set_config('TimeZone', 'Asia/Tehran', true)`
      return work(tx)
    }, options)
    return target[key]
  } })
  const { transferMonitor: monitorInTehran } = loadWithDb(reportReader)('src/modules/billing/server/pay/transfer-operations/monitor.ts')
  const atBoundary = (await monitorInTehran(admin, settled.notice.id)).sources.find(source => source.id === cards[0].source.id)
  assert(atBoundary.recentMessages.some(row => row.id === settled.notice.id && row.outcome === 'AUTO_PAID'),
    'the linked notice is visible at the exact 24-hour boundary in Tehran')
  assert(atBoundary.insights.confirmed > 0)
  advanceClock(1)
  const outside = (await monitorInTehran(admin, settled.notice.id)).sources.find(source => source.id === cards[0].source.id)
  assert.equal(outside.recentMessages.some(row => row.id === settled.notice.id), false)
  assert.equal(outside.insights.confirmed, atBoundary.insights.confirmed - 1)
  assert.equal(outside.notices, atBoundary.notices - 1)

  // An online forwarder alone is insufficient to attest that its bank is delivering.
  // Simulate a customer submitting a receipt, with no associated bank notice.
  await setup(cards[2].account.id)
  const silentBill = await invoice(48300000, 'IRR', 'WALLET_TOPUP', cards[2].buyer.id)
  const silentQuote = await issue(silentBill)
  assert.equal(silentQuote.bankAccountId, cards[2].account.id)
  await changeBaleCheckout(silentQuote.id, new NextRequest('https://mobocom.invalid/pay/bank/' + silentQuote.id), 'accept')
  await upload(silentQuote.id, silentQuote.collectedRial)
  const submitted = await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: silentQuote.id } })
  assert.equal(submitted.status, 'UNDER_REVIEW')
  assert.ok(submitted.receiptId)
  assert.equal(submitted.noticeId, null)
  await setup()
  // The fixture uses an advanced JS clock; PostgreSQL supplies its own clock for createdAt.
  await prisma.paymentReceipt.update({ where: { id: submitted.receiptId }, data: { createdAt: new Date() } })
  await ping(cards[2], 6)
  await ping(cards[3], 1)
  const fresh = await transferMonitor(admin)
  assert.equal(fresh.sources.find(source => source.id === cards[2].source.id).health, 'UNKNOWN')
  assert.equal(fresh.cardHealth.accounts.find(account => account.id === cards[2].account.id).state, 'UNOBSERVED')
  advanceClock(16 * 60_000)
  await ping(cards[2], 7)
  await ping(cards[3], 2)
  const silent = await transferMonitor(admin)
  const waiting = silent.sources.find(source => source.id === cards[2].source.id)
  assert.equal(waiting.connection.state, 'ONLINE')
  assert.equal(waiting.health, 'SILENT_BACKLOG')
  assert.equal(silent.cardHealth.accounts.find(account => account.id === cards[2].account.id).state, 'CHECK_SMS')
  const sibling = silent.sources.find(source => source.id === cards[3].source.id)
  assert.equal(sibling.connection.state, 'ONLINE')
  assert.equal(sibling.health, 'UNKNOWN')
  assert.equal(silent.cardHealth.accounts.find(account => account.id === cards[3].account.id).state, 'UNOBSERVED')
  assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: silentBill.id } })).status, 'UNPAID')
  assert.equal(await prisma.payment.count({ where: { invoiceId: silentBill.id } }), 0)
  assert.equal(await prisma.walletTx.count({ where: { invoiceId: silentBill.id, status: 'DONE' } }), 0)
  console.log('Card-specific silent backlog: online heartbeat, old unconfirmed receipt, unaffected sibling and no credit')

  // An old completed movement may remain after an interrupted legacy flow.
  // Only an exact matching credit may be reused when the invoice settles.
  await setup(cards[2].account.id)
  const { moveWallet } = load('src/modules/wallet/server/wallet.ts')
  for (const [amount, previousAmount] of [[48400000, 1], [48500000, 48500000]]) {
    const bill = await invoice(amount, 'IRR', 'WALLET_TOPUP', cards[2].buyer.id)
    const original = await moveWallet({ userId: cards[2].buyer.id, amount: String(previousAmount),
      currency: 'IRR', type: 'TOPUP', invoiceId: bill.id })
    assert.ok(original.ok && original.txId)
    const balanceBefore = await prisma.walletAccount.findUniqueOrThrow({
      where: { userId_currency: { userId: cards[2].buyer.id, currency: 'IRR' } },
    })
    const quote = await issue(bill)
    await changeBaleCheckout(quote.id, new NextRequest('https://mobocom.invalid/pay/bank/' + quote.id), 'accept')
    const deliver = () => send(cards[2], cards[2], quote)
    if (amount === previousAmount) {
      assert.equal((await deliver()).financialApproval, true)
      assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: bill.id } })).status, 'PAID')
    } else {
      await assert.rejects(deliver(), error => error.status === 409)
      assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: bill.id } })).status, 'UNPAID')
      assert.equal(await prisma.payment.count({ where: { OR: [{ invoiceId: bill.id }, { providerTxnId: quote.id }] } }), 0)
      assert.equal((await prisma.payBaleCollection.findUniqueOrThrow({ where: { id: quote.id } })).status, 'PENDING')
    }
    assert.equal(await prisma.walletTx.count({ where: { invoiceId: bill.id, status: 'DONE' } }), 1)
    const balanceAfter = await prisma.walletAccount.findUniqueOrThrow({
      where: { userId_currency: { userId: cards[2].buyer.id, currency: 'IRR' } },
    })
    // The successful retry may update the account lock timestamp. Its
    // monetary values and identity are invariant; a rolled-back retry must
    // also preserve the entire row, including its timestamps.
    assert.deepEqual({ ...balanceAfter, updatedAt: balanceBefore.updatedAt }, balanceBefore)
    if (amount !== previousAmount) assert.deepEqual(balanceAfter, balanceBefore)
  }
  console.log('Historical wallet recovery: unequal credit rolls back settlement; exact credit reused without duplicate')
  console.log('Rotation: heartbeat interleaving, audited pause/resume, open-quote balancing, preserved pinned and existing quotes, old SMS settlement and no-online fallback')
}
