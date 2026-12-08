'use strict';

function classifyAgentExecution(input) {
  const value = input && typeof input === 'object' ? input : {};
  const expectedModel = value.expectedModel;
  const runResult = value.runResult;
  const model = runResult && typeof runResult === 'object' ? runResult.model : null;

  const transportCompleted =
    typeof expectedModel === 'string' &&
    expectedModel.length > 0 &&
    typeof value.exitCode === 'number' &&
    value.exitCode === 0 &&
    runResult !== null &&
    typeof runResult === 'object' &&
    runResult.finishReason === 'completed' &&
    model !== null &&
    typeof model === 'object' &&
    model.id === expectedModel &&
    model.provider === 'openai-compatible';

  const classifyEvidence = evidence => {
    if (!evidence || typeof evidence !== 'object' || evidence.executed !== true) {
      return 'not-executed';
    }

    return (
      typeof evidence.exitCode === 'number' &&
      evidence.exitCode === 0 &&
      Number.isSafeInteger(evidence.testsPassed) &&
      evidence.testsPassed > 0 &&
      Number.isSafeInteger(evidence.testsFailed) &&
      evidence.testsFailed === 0
    ) ? 'passed' : 'failed';
  };

  const directTestStatus = classifyEvidence(value.directTest);
  const independentTestStatus = classifyEvidence(value.independentTest);
  const directPassed = directTestStatus === 'passed';
  const independentPassed = independentTestStatus === 'passed';
  const verified = transportCompleted && (directPassed || independentPassed);

  let executionPath = 'unverified';
  if (verified) {
    executionPath = directPassed && independentPassed
      ? 'cline-and-sol'
      : directPassed
        ? 'cline-direct'
        : 'sol-independent';
  }

  return {
    transportCompleted,
    directTestStatus,
    independentTestStatus,
    verified,
    executionPath
  };
}

module.exports = { classifyAgentExecution };
