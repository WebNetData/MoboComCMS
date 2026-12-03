const assert = require('node:assert/strict')
const { test } = require('node:test')
const { physicalDispatchPlan, freezeReadyFirstDispatch, readReadyFirstDispatch } = require('./connected-source-loader.cjs')({})('src/modules/shipping/domain/physical-dispatch-plan.ts')

const preorder = expectedOn => JSON.stringify({ preorder: { expectedOn, delayPolicy: 'در صورت تأخیر فروشگاه اطلاع می‌دهد.' } })
const lines = [
  { line: 0, kind: 'PHYSICAL', purchaseInfo: preorder('2027-01-19') },
  { line: 1, kind: 'VIRTUAL' },
  { line: 2, kind: 'PHYSICAL' },
  { line: 3, kind: 'PHYSICAL', purchaseInfo: preorder('2027-01-23') },
]

test('combined delivery preserves physical line order and shows the latest preorder estimate', () => {
  assert.deepEqual(physicalDispatchPlan(lines), {
    choice: 'COMBINED', canSendReadyFirst: true, groups: [{ lines: [0, 2, 3], estimatedReadyOn: '2027-01-23' }],
  })
})

test('ready-first partitions physical lines and never assigns virtual items to a parcel', () => {
  assert.deepEqual(physicalDispatchPlan(lines, 'READY_FIRST').groups, [
    { lines: [2], estimatedReadyOn: null },
    { lines: [0, 3], estimatedReadyOn: '2027-01-23' },
  ])
})

test('invalid, all-ready and seller-controlled plans cannot claim ready-first', () => {
  assert.throws(() => physicalDispatchPlan(lines, null), /معتبر نیست/)
  assert.throws(() => physicalDispatchPlan([lines[2]], 'READY_FIRST'), error => error.code === 'DISPATCH_CHOICE_UNAVAILABLE')
  assert.throws(() => physicalDispatchPlan(lines.map(line => line.line === 3 ? { ...line, sellerId: 7 } : line), 'READY_FIRST'), error => error.code === 'DISPATCH_CHOICE_UNAVAILABLE')
})

test('packing reads only exact stored groups from the frozen purchased lines', () => {
  const physicalDispatch = freezeReadyFirstDispatch(lines)
  assert.deepEqual(readReadyFirstDispatch(JSON.stringify({ physicalDispatch }), lines), physicalDispatch)
  assert.equal(readReadyFirstDispatch('{}', lines), null)
  physicalDispatch.groups[0].lines = [0]
  assert.throws(() => readReadyFirstDispatch(JSON.stringify({ physicalDispatch }), lines), error => error.code === 'DISPATCH_PLAN_CHANGED')
})
