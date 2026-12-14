const { test } = require('node:test')
const assert = require('node:assert/strict')
const { check } = require('./react-doctor-review.cjs')

const done = { complete: true, analyzedFileCount: 1, skippedChecks: [], diagnostics: [] }

test('React Doctor report must include completed analysis for each project', () => {
  assert.doesNotThrow(() => check({ ok: true, projects: [done] }))
  for (const project of [
    { ...done, complete: false },
    { ...done, analyzedFileCount: 0 },
    { ...done, skippedChecks: ['dead-code'], skippedCheckReasons: { 'dead-code': 'jsx-node-limit' } },
  ]) {
    assert.throws(() => check({ ok: true, projects: [done, project] }), /Incomplete/)
  }
  assert.throws(() => check({ ok: true, projects: [] }))
  assert.throws(() => check({ ok: false, projects: [done] }))
})

test('a completed scan retains its warnings and diagnostics', () => {
  const input = { ok: true, projects: [{ ...done, diagnostics: [{ severity: 'warning', rule: 'duplicate-jsx-subtree' }] }] }
  const original = JSON.stringify(input)
  check(input)
  assert.equal(JSON.stringify(input), original)
})
