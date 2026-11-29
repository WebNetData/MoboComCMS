const assert = require('node:assert/strict')

async function main() {
  assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_pay_test_/)
  const fixture = await require('./pay-center.fixture.cjs')('financial-period')
  const { db, pay, bank, stamp, actors: [manager, reviewer, merchant] } = fixture
  try {
    const saved = await db.payFinancialPeriod.findMany({ select: { fromDay: true, toDay: true } })
    let from, to
    for (let index = 0; !from; index++) {
      const start = new Date(Date.UTC(2001, 0, index * 7 + 1)).toISOString().slice(0, 10)
      const end = new Date(Date.UTC(2001, 0, index * 7 + 4)).toISOString().slice(0, 10)
      if (!saved.some(row => row.fromDay <= end && row.toDay >= start)) [from, to] = [start, end]
    }
    const change = (actor, action, version, extra = {}) => pay.changePayFinancialPeriod(actor, { from, to, action, version, ...extra })
    await assert.rejects(change(merchant, 'SUBMIT', 0, { reviewerId: reviewer.id }), error => error.status === 403)
    const submitted = await change(manager, 'SUBMIT', 0, { reviewerId: reviewer.id })
    assert.equal(submitted.period.version, 1)
    await assert.rejects(change(manager, 'REVIEW', 1, { note: 'Unauthorized review' }), error => error.status === 403)
    await assert.rejects(change(reviewer, 'CLOSE', 1, { note: 'Skipped review' }), error => error.status === 409)
    const attempts = await Promise.allSettled(['Verified references', 'Concurrent review'].map(note => change(reviewer, 'REVIEW', 1, { note })))
    assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1)
    assert.equal(attempts.find(result => result.status === 'rejected').reason.status, 409)
    assert.equal((await change(reviewer, 'CLOSE', 2, { note: 'Approved closing' })).period.status, 'CLOSED')
    assert.equal((await change(manager, 'CORRECT', 3, { note: 'Correction explanation' })).period.version, 4)
    const revision = await pay.payFinancialPeriod(manager, new URLSearchParams({ from, to, revision: '1' }))
    assert.equal(revision.selectedSnapshot.from, from)
    assert.deepEqual(revision.period.history.map(row => row.action), ['CORRECT', 'CLOSE', 'REVIEW', 'SUBMIT'])
    const record = await db.payFinancialPeriod.findUniqueOrThrow({ where: { fromDay_toDay: { fromDay: from, toDay: to } } })
    await assert.rejects(db.payFinancialPeriodRevision.updateMany({ where: { periodId: record.id, version: 1 }, data: { note: 'altered' } }))
    await assert.rejects(pay.changePayFinancialPeriod(manager, { from, to: from, action: 'SUBMIT', version: 0, reviewerId: manager.id }), error => error.status === 409)
    let day = '2003-01-01'
    for (let i = 1; saved.some(item => item.fromDay <= day && item.toDay >= day); i++) {
      day = new Date(Date.UTC(2003, 0, i + 1)).toISOString().slice(0, 10)
    }
    const boundary = Date.parse(day + 'T00:00:00+03:30')
    const incoming = (id, at, value) => db.payBankEvent.create({ data: {
      id: stamp + id, externalId: stamp + id, providerId: 'fixture', transferReference: id, bankAccountId: bank.id,
      amountMinor: value, occurredAt: new Date(at), payloadHash: stamp,
    } })
    const dailyParams = new URLSearchParams({ from: day, to: day })
    const dailyChange = (action, version, extra) => pay.changePayFinancialPeriod(manager, { from: day, to: day, action, version, ...extra })
    await incoming('DAYSTART', boundary, 50n)
    await incoming('DAYBEFORE', boundary - 1, 90n)
    await incoming('DAYAFTER', boundary + 86400000, 110n)
    const live = (await pay.payFinancialReport(manager, 'admin', dailyParams)).dailyBank
    assert.equal(live.groups.BANK_ACTIVITY.count, 1)
    assert.equal(live.groups.BANK_ACTIVITY.observed, '50')
    assert.equal(live.groups.UNLINKED_BANK.count, 1)
    assert.equal(live.groups.UNLINKED_BANK.observed, '50')
    assert.equal(live.groups.UNLINKED_BANK.entries[0].reference, 'DAYSTART')
    await assert.rejects(pay.payFinancialReport(merchant, 'admin', dailyParams), error => error.status === 403)
    assert.equal((await pay.payFinancialReport(merchant, 'merchant', dailyParams)).dailyBank, undefined)
    const caseFields = { action: 'ASSIGN', day, kind: 'UNLINKED_BANK', sourceId: stamp + 'DAYSTART', assigneeId: reviewer.id, dueDay: '2099-02-15' }
    const listCases = (actor, params = {}) => pay.readDiscrepancyCases(actor, new URLSearchParams(params))
    await assert.rejects(listCases(merchant), error => error.status === 403)
    await assert.rejects(pay.saveDiscrepancyCase(manager, { ...caseFields, sourceId: stamp + 'DAYAFTER' }), error => error.status === 404)
    await assert.rejects(pay.saveDiscrepancyCase(manager, { ...caseFields, assigneeId: merchant.id }), error => error.status === 422)
    const assignments = await Promise.allSettled([1, 2].map(() => pay.saveDiscrepancyCase(manager, caseFields)))
    const assigned = assignments.find(item => item.status === 'fulfilled').value
    assert.deepEqual(assignments.filter(item => item.status === 'rejected').map(item => item.reason.status), [409])
    const carryover = (await listCases(reviewer, { day: '2003-05-02' })).rows.find(row => row.id === assigned.id)
    assert.equal(carryover.day, day)
    assert.equal(carryover.assigneeId, reviewer.id)
    assert.equal(carryover.evidence.reference, 'DAYSTART')
    assert.equal(carryover.evidence.observed, '50')
    assert.deepEqual((await pay.payFinancialReport(manager, 'admin', dailyParams)).dailyBank, live)
    const daily = await dailyChange('SUBMIT', 0, { reviewerId: manager.id })
    assert.deepEqual(daily.period.snapshot.dailyBank, live)
    await dailyChange('REVIEW', 1, { note: 'Bank day compared' })
    await incoming('DAYLATE', boundary + 1000, 75n)
    await assert.rejects(dailyChange('CLOSE', 2, { note: 'Data changed' }), error => error.status === 409)
    const reviewed = await dailyChange('REVIEW', 2, { note: 'Late bank row reviewed' })
    assert.equal(reviewed.period.snapshot.dailyBank.groups.UNLINKED_BANK.count, 2)
    assert.equal((await dailyChange('CLOSE', 3, { note: 'Daily comparison approved' })).period.status, 'CLOSED')
    assert.equal((await pay.payFinancialPeriod(manager, new URLSearchParams({ from: day, to: day, revision: '1' }))).selectedSnapshot.dailyBank.groups.UNLINKED_BANK.count, 1)
    const decisions = await Promise.allSettled(['Bank evidence reviewed', 'Second click'].map(result => pay.saveDiscrepancyCase(reviewer, { action: 'RESOLVE', id: assigned.id, version: 1, result })))
    assert.deepEqual(decisions.filter(item => item.status === 'rejected').map(item => item.reason.status), [409])
    const closedCase = (await listCases(manager, { status: 'RESOLVED' })).rows.find(row => row.id === assigned.id)
    assert.equal(closedCase.version, 2)
    assert.ok(closedCase.result)
    assert.equal((await listCases(manager)).rows.some(row => row.id === assigned.id), false)
    assert.equal((await pay.payFinancialPeriod(manager, dailyParams)).period.status, 'CLOSED')
    await db.payDiscrepancyCase.deleteMany({ where: { id: assigned.id } })
    console.log('Financial period review, immutable revisions and discrepancy case assignment/close race passed')
  } finally {
    await fixture.cleanup()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
