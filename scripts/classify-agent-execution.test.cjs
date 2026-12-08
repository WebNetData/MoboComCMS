'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyAgentExecution } = require('./classify-agent-execution.cjs');

const completedRun = {
  finishReason: 'completed',
  model: { id: 'pilot-model', provider: 'openai-compatible' }
};

const passedTest = {
  executed: true,
  exitCode: 0,
  testsPassed: 3,
  testsFailed: 0
};

function baseInput(overrides = {}) {
  return {
    expectedModel: 'pilot-model',
    exitCode: 0,
    runResult: completedRun,
    directTest: { executed: false },
    independentTest: { executed: false },
    ...overrides
  };
}

test('completed transport alone provides no proof', () => {
  assert.deepEqual(classifyAgentExecution(baseInput()), {
    transportCompleted: true,
    directTestStatus: 'not-executed',
    independentTestStatus: 'not-executed',
    verified: false,
    executionPath: 'unverified'
  });
});

test('claimed passed text and submit claims are ignored', () => {
  const result = classifyAgentExecution(baseInput({
    runResult: { ...completedRun, text: 'verified: passed; submit_and_exit' }
  }));
  assert.equal(result.verified, false);
  assert.equal(result.executionPath, 'unverified');
});

test('genuine direct test pass verifies cline-direct', () => {
  const result = classifyAgentExecution(baseInput({ directTest: passedTest }));
  assert.equal(result.directTestStatus, 'passed');
  assert.equal(result.verified, true);
  assert.equal(result.executionPath, 'cline-direct');
});

test('direct failure with independent pass verifies as sol-independent', () => {
  const result = classifyAgentExecution(baseInput({
    directTest: { executed: true, exitCode: 1, testsPassed: 2, testsFailed: 1 },
    independentTest: passedTest
  }));
  assert.equal(result.directTestStatus, 'failed');
  assert.equal(result.independentTestStatus, 'passed');
  assert.equal(result.executionPath, 'sol-independent');
});

test('independent failure is not proof', () => {
  const result = classifyAgentExecution(baseInput({
    independentTest: { executed: true, exitCode: 0, testsPassed: 2, testsFailed: 1 }
  }));
  assert.equal(result.independentTestStatus, 'failed');
  assert.equal(result.verified, false);
});

test('model mismatch prevents transport completion', () => {
  const result = classifyAgentExecution(baseInput({
    runResult: { ...completedRun, model: { ...completedRun.model, id: 'other-model' } },
    directTest: passedTest
  }));
  assert.equal(result.transportCompleted, false);
  assert.equal(result.verified, false);
  assert.equal(result.executionPath, 'unverified');
});

test('malformed evidence and strict flags are rejected', () => {
  for (const evidence of [
    { executed: 'true', exitCode: 0, testsPassed: 1, testsFailed: 0 },
    { executed: true, exitCode: '0', testsPassed: 1, testsFailed: 0 },
    { executed: true, exitCode: 0, testsPassed: 0, testsFailed: 0 },
    { executed: true, exitCode: 0, testsPassed: -1, testsFailed: 0 },
    { executed: true, exitCode: 0, testsPassed: NaN, testsFailed: 0 },
    { executed: true, exitCode: 0, testsPassed: '1', testsFailed: 0 },
    { executed: true, exitCode: 0, testsPassed: 1, testsFailed: '0' }
  ]) {
    assert.equal(classifyAgentExecution(baseInput({ directTest: evidence })).directTestStatus, evidence.executed === true ? 'failed' : 'not-executed');
  }
  const malformed = classifyAgentExecution(null);
  assert.deepEqual(malformed, {
    transportCompleted: false,
    directTestStatus: 'not-executed',
    independentTestStatus: 'not-executed',
    verified: false,
    executionPath: 'unverified'
  });
});

test('input is not mutated and both genuine tests select cline-and-sol', () => {
  const input = baseInput({ directTest: { ...passedTest }, independentTest: { ...passedTest } });
  const before = JSON.stringify(input);
  Object.freeze(input.runResult.model);
  Object.freeze(input.runResult);
  Object.freeze(input.directTest);
  Object.freeze(input.independentTest);
  Object.freeze(input);
  const result = classifyAgentExecution(input);
  assert.equal(result.executionPath, 'cline-and-sol');
  assert.equal(result.verified, true);
  assert.equal(JSON.stringify(input), before);
});
