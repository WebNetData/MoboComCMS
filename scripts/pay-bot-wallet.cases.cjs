const { test } = require('node:test'), assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { parseBotWalletCredit, botWalletAcknowledged, botWalletCapability, botWalletUrl } = load('src/modules/billing/domain/pay-bot-wallet.ts')
const { walletResolutionAmounts } = load('src/modules/billing/domain/pay-wallet-resolution.ts')
const { overpaymentAmounts } = load('src/modules/billing/domain/pay-wallet-resolution.ts')
const { reportedReceiptAmount } = load('src/modules/billing/domain/pay-receipt-amount.ts')
const request = { version: 1, actions: 'wallet_credit_v1', delivery_id: 'c0d04abb-18bb-4a14-938a-64be786a9e34', order_id: 'order-123', user_id: '123456789', requested_amount_rial: '750000', received_amount_rial: '740000', credit_amount_rial: '725200', currency: 'IRR' }
const proof = { version: 1, delivery_id: request.delivery_id, order_id: request.order_id, user_id: request.user_id, credit_amount_rial: request.credit_amount_rial, currency: 'IRR', status: 'credited', service_delivered: false }

test('reported deposit is bounded whole-toman bot evidence, not canonical invoice money', () => {
  assert.equal(reportedReceiptAmount(undefined,751640n,true),null)
  assert.equal(reportedReceiptAmount('۷۴۰۰۰۰',751640n,true),740000n)
  assert.equal(reportedReceiptAmount('900000',751640n,true),900000n)
  assert.equal(reportedReceiptAmount('751640',751640n,false),751640n)
  for(const amount of ['0','740001','-1','1e6','0740000','740,000','9223372036854775810',740000])assert.throws(()=>reportedReceiptAmount(amount,751640n,true))
  assert.throws(()=>reportedReceiptAmount('740000',751640n,false))
})

test('wallet disposition cannot become a purchase command or excess payment', () => {
  assert.deepEqual(parseBotWalletCredit(JSON.stringify(request)), request)
  for (const patch of [{ actions: 'custom_payment_verify' }, { received_amount_rial: '750000' }, { received_amount_rial: '760000' }, { credit_amount_rial: '740010' }, { credit_amount_rial: '725201' }, { user_id: '01' }, { currency: 'TMN' }, { version: '1' }, { requested_amount_rial: '9223372036854775808' }, { order_id: '../order' }, { extra: 'ignored' }]) assert.throws(() => parseBotWalletCredit(JSON.stringify({ ...request, ...patch })))
  assert.throws(() => parseBotWalletCredit(JSON.stringify(request).replace('{', '{"actions":"custom_payment_verify",')))
})

test('wallet acknowledgement proves exact recipient, event, amount and no service', () => {
  assert.equal(botWalletAcknowledged(200, JSON.stringify(proof), request), true)
  for (const patch of [{ status: 'delivered' }, { service_delivered: true }, { service_delivered: 'false' }, { user_id: '987654321' }, { order_id: 'another-order' }, { credit_amount_rial: '750000' }, { delivery_id: '6bf5c5ce-080e-4df5-8a77-1df450ccd79e' }, { currency: 'TMN' }, { ok: true }]) assert.equal(botWalletAcknowledged(200, JSON.stringify({ ...proof, ...patch }), request), false)
  for (const [status, body] of [[204, ''], [302, JSON.stringify(proof)], [500, JSON.stringify(proof)], [200, '{"status":true}'], [200, JSON.stringify(proof).replace('{', '{"service_delivered":true,')]]) assert.equal(botWalletAcknowledged(status, body, request), false)
})

test('wallet capability must explicitly prove the selected profile and service guard', () => {
  const capability = { version: 1, profile: 'MIRZA_WALLET_V1', wallet_only: true, idempotency: true, status_query: true, currency: 'IRR', service_guard: true }
  assert.equal(botWalletCapability(200, JSON.stringify(capability), 'MIRZA_WALLET_V1'), true)
  assert.equal(botWalletCapability(200, JSON.stringify(capability), 'CIRO_WALLET_V1'), false)
  for (const key of ['wallet_only','idempotency','status_query','service_guard']) assert.equal(botWalletCapability(200, JSON.stringify({ ...capability, [key]: false }), 'MIRZA_WALLET_V1'), false)
  assert.equal(botWalletCapability(200, JSON.stringify({ ...capability, currency: 'USD' }), 'MIRZA_WALLET_V1'), false)
  assert.equal(botWalletCapability(200, JSON.stringify(capability), 'NONE'), false)
})

test('wallet transport always has its own fixed receiver path without URL secrets', () => {
  assert.equal(botWalletUrl('https://merchant.example/api/payment'), 'https://merchant.example/api/mobocom-pay-wallet.php')
  for (const url of ['http://merchant.example/api/payment','https://user:secret@merchant.example/api/payment','https://merchant.example:8443/api/payment','https://merchant.example/api/payment?token=secret','https://merchant.example/api/payment#fragment']) assert.throws(() => botWalletUrl(url))
})

test('actual gross fees preserve chosen shares, cap and whole-toman customer credit', () => {
  const terms={feeBearer:'MERCHANT',feeBps:200,flatFeeRial:'0',feeCapRial:'0',customerFeeShareBps:3333}
  const result=walletResolutionAmounts('740000',JSON.stringify(terms))
  assert.equal(result.feeRial,14808n);assert.equal(result.customerFeeRial,4940n)
  assert.equal(result.customerCreditRial,735060n);assert.equal(result.merchantCreditRial,725192n);assert.equal(result.roundingRial,8n)
  assert.equal(result.receivedRial,result.merchantCreditRial+result.feeRial)
  assert.equal(result.receivedRial,result.customerCreditRial+result.customerFeeRial)
  const capped=walletResolutionAmounts('745000',JSON.stringify({...terms,feeBps:3000,flatFeeRial:'800',feeCapRial:'1000',customerFeeShareBps:10000}))
  assert.equal(capped.feeRial,1000n);assert.equal(capped.customerCreditRial,744000n)
  assert.equal(walletResolutionAmounts('740000',JSON.stringify({...terms,feeBps:0,customerFeeShareBps:0})).feeRial,0n)
  for(const amount of ['0','740001','9223372036854775808'])assert.throws(()=>walletResolutionAmounts(amount,JSON.stringify(terms)))
  assert.throws(()=>walletResolutionAmounts('10',JSON.stringify({...terms,flatFeeRial:'10'})))
})

test('V2 overpayment proof binds mode and paid order without claiming service completion', () => {
  for (const disposition of ['ALL_WALLET','SURPLUS']) {
    const body = { ...request, version: 2, actions: 'wallet_credit_v2', received_amount_rial: '900000', credit_amount_rial: disposition === 'SURPLUS' ? '132000' : '882000', disposition }
    assert.deepEqual(parseBotWalletCredit(JSON.stringify(body)), body)
    const ack = { version: 2, delivery_id: body.delivery_id, order_id: body.order_id, user_id: body.user_id, credit_amount_rial: body.credit_amount_rial, currency: 'IRR', status: 'credited', disposition, order_paid: disposition === 'SURPLUS' }
    assert.equal(botWalletAcknowledged(200, JSON.stringify(ack), body), true)
    for (const patch of [{ order_paid: !ack.order_paid }, { disposition: disposition === 'SURPLUS' ? 'ALL_WALLET' : 'SURPLUS' }, { version: 1 }, { service_delivered: true }, { credit_amount_rial: '1' }]) assert.equal(botWalletAcknowledged(200, JSON.stringify({ ...ack, ...patch }), body), false)
    for (const patch of [{ received_amount_rial: '740000' }, { version: 1 }, { disposition: 'PURCHASE' }, { credit_amount_rial: '900010' }]) assert.throws(() => parseBotWalletCredit(JSON.stringify({ ...body, ...patch })))
    if(disposition==='ALL_WALLET')for(const received of ['740000','750000'])assert.equal(parseBotWalletCredit(JSON.stringify({...body,received_amount_rial:received,credit_amount_rial:'730000'})).received_amount_rial,received)
  }
  assert.throws(() => parseBotWalletCredit(JSON.stringify({ ...request, version: 2, actions: 'wallet_credit_v2', received_amount_rial: '900000', credit_amount_rial: '150010', disposition: 'SURPLUS' })))
})

test('V2 saved capability explicitly proves surplus-after-paid without accepting V1', () => {
  const c = { version: 2, profile: 'CIRO_WALLET_V2', wallet_only: true, idempotency: true, status_query: true, currency: 'IRR', service_guard: true, surplus_after_paid: true }
  assert.equal(botWalletCapability(200, JSON.stringify(c), 'CIRO_WALLET_V2'), true)
  for (const patch of [{ version: 1 }, { surplus_after_paid: false }, { profile: 'CIRO_WALLET_V1' }, { service_guard: false }]) assert.equal(botWalletCapability(200, JSON.stringify({ ...c, ...patch }), 'CIRO_WALLET_V2'), false)
})

test('overpayment aggregate fees preserve cap/flat/split and allocate only incremental child fees', () => {
  for (const share of [0,3333,5000,10000]) for (const cap of [0n,1000n]) for (const flat of [0n,800n]) {
    const bps=200n,P=750000n,F0=cap>0n?cap:(P*bps+9999n)/10000n+flat,C0=F0*BigInt(share)/10000n
    const original={amountMinor:P,totalMinor:P+C0,feeMinor:F0,netMinor:P+C0-F0}
    const A=120n+(10n-original.totalMinor%10n)%10n
    const terms=JSON.stringify({feeBearer:share===10000?'CUSTOMER':'MERCHANT',feeBps:200,flatFeeRial:String(flat),feeCapRial:String(cap),customerFeeShareBps:share})
    for(const mode of ['OVERPAID_WALLET','SERVICE_SURPLUS']) {
      const r=overpaymentAmounts('900000',terms,mode,original,A),service=mode==='SERVICE_SURPLUS'
      assert.equal(r.receivedRial,r.merchantCreditRial+r.feeRial)
      assert.equal(r.receivedRial,r.customerCreditRial+r.customerFeeRial+(service?P:0n))
      assert.equal(r.childTotalRial+(service?original.totalMinor:0n),r.receivedRial)
      assert.equal(r.childFeeRial+(service?F0:0n),r.feeRial)
      assert.equal(r.childNetRial+(service?original.netMinor:0n),r.merchantCreditRial)
      assert.equal(r.customerCreditRial%10n,0n);assert.equal(r.collectionAdjustmentRial,A)
    }
  }
  const incompatible={amountMinor:750000n,totalMinor:750000n,feeMinor:90000n,netMinor:660000n}
  assert.throws(()=>overpaymentAmounts('900000',JSON.stringify({feeBearer:'MERCHANT',feeBps:0,flatFeeRial:'0',feeCapRial:'0',customerFeeShareBps:0}),'SERVICE_SURPLUS',incompatible,0n))
})
