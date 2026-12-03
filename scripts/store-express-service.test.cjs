const assert = require('node:assert/strict')
const { test } = require('node:test')
const { expressTerms, expressHoldUntil, expressStartDeadline } = require('./connected-source-loader.cjs')({})('src/modules/store/domain/express-service.ts')

const terms = { startWithinMinutes: 45, surchargeMinor: '25000', requirements: 'آماده‌بودن اطلاعات سفارش' }

test('express terms preserve exact minor units and normalize requirements', () => {
  assert.deepEqual(expressTerms(terms), terms)
  assert.equal(expressTerms({ ...terms, requirements: '\u0000 آماده ' }).requirements, 'آماده')
})

test('express terms reject invalid time limits, inexact prices and incomplete requirements', () => {
  for (const patch of [
    { startWithinMinutes: 14 }, { startWithinMinutes: 1441 }, { startWithinMinutes: 15.5 }, { surchargeMinor: 5 },
    { surchargeMinor: '0' }, { surchargeMinor: '-1' }, { surchargeMinor: '1.1' }, { surchargeMinor: '9'.repeat(13) },
    { requirements: '<>' }, { requirements: 'x'.repeat(701) }, { otherPrice: '50' },
  ]) assert.throws(() => expressTerms({ ...terms, ...patch }))
})

test('provisional capacity expires with expert presence and the start deadline uses the paid instant', () => {
  const now = new Date('2026-12-04T08:00:00Z')
  assert.equal(expressHoldUntil(now, new Date('2026-12-04T08:05:00Z')).toISOString(), '2026-12-04T08:05:00.000Z')
  assert.equal(expressHoldUntil(now, new Date('2026-12-04T09:00:00Z')).toISOString(), '2026-12-04T08:20:00.000Z')
  assert.equal(expressHoldUntil(now, now), null)
  assert.equal(expressStartDeadline(new Date('2026-12-04T08:02:00Z'), terms).toISOString(), '2026-12-04T08:47:00.000Z')
})
