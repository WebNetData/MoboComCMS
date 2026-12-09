const assert = require('node:assert/strict')
const runtime = require('./runtime.cjs')
const { startMellatFixture, readState } = require('./mellat-fixture.cjs')

async function main() {
  const c = runtime.readRuntime(process.argv[2]); runtime.enter(c)
  assert.equal(process.getuid(), 1000)
  const fixture = await startMellatFixture(c, { unit: true })
  const original = process.env.MELLAT_API_URL
  process.env.MELLAT_API_URL = fixture.url
  try {
    const load = require('../connected-source-loader.cjs')()
    const bank = load('src/modules/billing/infrastructure/mellat.ts')
    const credentials = { terminalId: '1', userName: 'owned-fixture', password: 'owned-fixture' }
    const input = { orderId: 12345678, amountRial: 2000000000n, callbackUrl: 'http://localhost:3000/api/payment/mellat/callback', description: 'synthetic-only' }
    const first = await bank.mellatPayRequest(credentials, input)
    assert.equal(first.ok, true, 'actual Mellat adapter SOAP must be accepted')
    const again = await bank.mellatPayRequest(credentials, input)
    assert.equal(again.refId, first.refId)
    const wrongAmount = await bank.mellatPayRequest(credentials, { ...input, amountRial: 1n })
    assert.equal(wrongAmount.ok, false); assert.equal(wrongAmount.code, '21')
    let state = readState(c, { unit: true }); assert.equal(state.transactions.length, 1)
    assert.equal(state.transactions[0].amountRial, '2000000000')
    const refs = { orderId: '12345678', saleOrderId: '12345678', saleReferenceId: state.transactions[0].saleReferenceId }
    const unknown = await bank.mellatVerify(credentials, { ...refs, saleReferenceId: '999999999999' })
    assert.equal(unknown.code, '25'); assert.equal(readState(c, { unit: true }).droppedVerifyResponses, 0)
    assert.equal((await bank.mellatSettle(credentials, refs)).code, '25')
    assert.equal((await bank.mellatVerify(credentials, refs)).network, true, 'one controlled verify response loss')
    assert.equal((await bank.mellatInquiry(credentials, refs)).code, '0')
    assert.equal((await bank.mellatVerify(credentials, refs)).code, '43')
    assert.equal((await bank.mellatSettle(credentials, refs)).code, '0')
    assert.equal((await bank.mellatSettle(credentials, refs)).code, '45')
    assert.equal((await bank.mellatReversal(credentials, refs)).code, '0')
    assert.equal((await bank.mellatInquiry(credentials, refs)).code, '48')
    const raw = async body => fetch(fixture.url, { method: 'POST', headers: { 'Content-Type': 'text/xml' }, body, signal: AbortSignal.timeout(6000) })
    for (const body of ['not xml', '<!DOCTYPE x><x/>', '<!ENTITY x SYSTEM="https://example.invalid">']) assert.equal((await raw(body)).status, 400)
    assert.equal((await fetch(fixture.url, { signal: AbortSignal.timeout(6000) })).status, 404)
    await assert.rejects(raw('A'.repeat(17000)))
    state = readState(c, { unit: true }); assert.equal(state.droppedVerifyResponses, 1)
    assert.equal(state.transactions[0].verified, true); assert.equal(state.transactions[0].settled, true)
    assert.equal(readState(c).transactions.length, 0, 'unit fixture must never pollute browser fixture state')
    assert(!JSON.stringify(state).includes('owned-fixture'), 'auth values must never be persisted')
    const fs = require('node:fs'); assert.equal(fs.statSync(c.workspace + '/mellat-fixture-unit-state.json').mode & 0o777, 0o600)
    console.log(JSON.stringify({ status: 'passed', actualAdapterHTTP: true, loopbackOnly: true, uid: 1000, amountIRR: '2000000000', sameOrderIdempotent: true, rejectedChangedAmount: true, unknownReferenceRejected: true, verifyLossInquiry: true, settledReplay: true, malformedAndOversizedRejected: true, noBankNetwork: true, noAuthPersisted: true }))
  } finally {
    if (original === undefined) delete process.env.MELLAT_API_URL
    else process.env.MELLAT_API_URL = original
    await fixture.close()
  }
}
main().catch(error => { console.error(error.name + ': ' + error.message); process.exitCode = 1 })
