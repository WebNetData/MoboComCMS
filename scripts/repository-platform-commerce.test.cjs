'use strict';

const load = require('./connected-source-loader.cjs')();
const domain = load('src/modules/repository/domain/platform-commerce.ts');
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parsePlatformPricing,
  parsePlatformCommand,
} = domain;

function assertRejected(fn, message) {
  assert.throws(fn, message ? new RegExp(message) : undefined);
}

test('parsePlatformPricing returns the canonical defaults for nullish and empty records', () => {
  const expected = {
    enabled: false,
    currency: 'IRT',
    monthlyMinor: '8000000',
    yearlyMinor: '80000000',
  };

  assert.deepEqual(parsePlatformPricing(null), expected);
  assert.deepEqual(parsePlatformPricing(undefined), expected);
  assert.deepEqual(parsePlatformPricing({}), expected);

  const first = parsePlatformPricing(null);
  first.monthlyMinor = '1';
  assert.deepEqual(parsePlatformPricing(null), expected);
});

test('parsePlatformPricing accepts complete canonical pricing records and accepts unknown stored fields without mutating input', () => {
  const input = {
    enabled: true,
    currency: 'IRT',
    monthlyMinor: '1',
    yearlyMinor: '900719925474099',
    futurePricingField: { version: 2 },
  };
  const parsed = parsePlatformPricing(input);

  assert.equal(parsed.enabled, true);
  assert.equal(parsed.currency, 'IRT');
  assert.equal(parsed.monthlyMinor, '1');
  assert.equal(parsed.yearlyMinor, '900719925474099');
  assert.deepEqual(input.futurePricingField, { version: 2 });
});

test('parsePlatformPricing rejects invalid enabled and currency values', () => {
  for (const enabled of [
    'true',
    'false',
    1,
    0,
    null,
    undefined,
  ]) {
    assertRejected(() => parsePlatformPricing({
      enabled,
      currency: 'IRT',
      monthlyMinor: '1',
      yearlyMinor: '2',
    }));
  }

  for (const currency of ['IRR', 'USD', '', 'irt', 1, null, undefined]) {
    assertRejected(() => parsePlatformPricing({
      enabled: true,
      currency,
      monthlyMinor: '1',
      yearlyMinor: '2',
    }));
  }
});

test('parsePlatformPricing rejects non-canonical minor-unit values', () => {
  const invalidValues = [
    1,
    0,
    -1,
    '0',
    '-1',
    '01',
    '0001',
    '1.0',
    '1.5',
    ' 1',
    '1 ',
    '\n1',
    '1\n',
    '1e3',
    '1E3',
    '900719925474100',
    '9007199254740991',
    1n,
    null,
    undefined,
  ];

  for (const value of invalidValues) {
    assertRejected(() => parsePlatformPricing({
      enabled: true,
      currency: 'IRT',
      monthlyMinor: value,
      yearlyMinor: '1',
    }));
    assertRejected(() => parsePlatformPricing({
      enabled: true,
      currency: 'IRT',
      monthlyMinor: '1',
      yearlyMinor: value,
    }));
  }
});

test('parsePlatformCommand accepts valid BUY commands with exact canonical fields', () => {
  const input = {
    requestId: 'buy_req-8',
    operation: 'BUY',
    months: 1,
    quoteHash: 'a'.repeat(64),
  };
  const parsed = parsePlatformCommand(input);

  assert.deepEqual(parsed, input);
});

test('parsePlatformCommand accepts valid RENEW commands', () => {
  const input = {
    requestId: 'renew_REQ-12',
    operation: 'RENEW',
    months: 12,
    quoteHash: '0123456789abcdef'.repeat(4),
    licenseId: 2147483647,
    expectedUntil: '2024-02-29T23:59:59.999Z',
  };

  assert.deepEqual(parsePlatformCommand(input), input);
});

test('parsePlatformCommand validates request IDs exactly without normalization', () => {
  const base = {
    operation: 'BUY',
    months: 1,
    quoteHash: 'a'.repeat(64),
  };

  for (const requestId of [
    'short7',
    'a'.repeat(7),
    'a'.repeat(65),
    'has space',
    'has/slash',
    'has.dot',
    'has+plus',
    'has=equals',
    ' leading8',
    'trailing8 ',
    'newline\n8',
    'é'.repeat(8),
  ]) {
    assertRejected(() => parsePlatformCommand({ ...base, requestId }));
  }

  assert.deepEqual(parsePlatformCommand({ ...base, requestId: 'aB0_-xyz' }).requestId, 'aB0_-xyz');
});

test('parsePlatformCommand requires a lowercase hexadecimal quote hash of exactly 64 characters', () => {
  const base = {
    requestId: 'request8',
    operation: 'BUY',
    months: 1,
  };

  for (const quoteHash of [
    'a'.repeat(63),
    'a'.repeat(65),
    'A'.repeat(64),
    'g'.repeat(64),
    '0x' + 'a'.repeat(62),
    'a'.repeat(63) + ' ',
    'a'.repeat(63) + '\n',
    1,
    null,
  ]) {
    assertRejected(() => parsePlatformCommand({ ...base, quoteHash }));
  }
});

test('parsePlatformCommand accepts only the supported operation and numeric month terms', () => {
  const base = {
    requestId: 'request8',
    quoteHash: 'b'.repeat(64),
  };

  for (const operation of ['buy', 'RENEW ', 'renew', 'CANCEL', '', null, 1]) {
    assertRejected(() => parsePlatformCommand({ ...base, operation, months: 1 }));
  }

  for (const months of [0, 2, 6, 13, '1', '12', 1.0 + 0.1, true, null, undefined]) {
    assertRejected(() => parsePlatformCommand({ ...base, operation: 'BUY', months }));
  }

  assert.equal(parsePlatformCommand({ ...base, operation: 'BUY', months: 1 }).months, 1);
  assert.equal(parsePlatformCommand({ ...base, operation: 'BUY', months: 12 }).months, 12);
});

test('BUY commands reject renewal fields, including fields explicitly set to undefined', () => {
  const base = {
    requestId: 'buy_req8',
    operation: 'BUY',
    months: 1,
    quoteHash: 'c'.repeat(64),
  };

  for (const field of ['licenseId', 'expectedUntil']) {
    assertRejected(() => parsePlatformCommand({ ...base, [field]: undefined }));
    assertRejected(() => parsePlatformCommand({ ...base, [field]: field === 'licenseId' ? 1 : '2024-01-01T00:00:00.000Z' }));
  }
});

test('commands reject unknown fields and malformed top-level inputs', () => {
  const buy = {
    requestId: 'request8',
    operation: 'BUY',
    months: 1,
    quoteHash: 'd'.repeat(64),
  };

  assertRejected(() => parsePlatformCommand({ ...buy, userId: 'user' }));
  assertRejected(() => parsePlatformCommand({ ...buy, amount: '1' }));
  assertRejected(() => parsePlatformCommand({ ...buy, extra: undefined }));
  assertRejected(() => parsePlatformCommand(null));
  assertRejected(() => parsePlatformCommand([]));
  assertRejected(() => parsePlatformCommand('command'));
});

test('RENEW commands require a positive signed 32-bit integer license ID', () => {
  const base = {
    requestId: 'renew8id',
    operation: 'RENEW',
    months: 12,
    quoteHash: 'e'.repeat(64),
    expectedUntil: '2024-01-01T00:00:00.000Z',
  };

  for (const licenseId of [
    0,
    -1,
    1.5,
    '1',
    '01',
    '2147483647',
    2147483648,
    Number.MAX_SAFE_INTEGER,
    Infinity,
    NaN,
    null,
    undefined,
  ]) {
    assertRejected(() => parsePlatformCommand({ ...base, licenseId }));
  }

  assert.equal(parsePlatformCommand({ ...base, licenseId: 1 }).licenseId, 1);
  assert.equal(parsePlatformCommand({ ...base, licenseId: 2147483647 }).licenseId, 2147483647);
});

test('RENEW commands require canonical finite UTC timestamps', () => {
  const base = {
    requestId: 'renew8id',
    operation: 'RENEW',
    months: 1,
    quoteHash: 'f'.repeat(64),
    licenseId: 1,
  };

  const invalidDates = [
    '2024-02-30T00:00:00.000Z',
    '2023-02-29T00:00:00.000Z',
    '2024-04-31T00:00:00.000Z',
    '2024-01-01T00:00:00Z',
    '2024-01-01T00:00:00.00Z',
    '2024-01-01T00:00:00.000+00:00',
    '2024-01-01T03:30:00.000+03:30',
    '2024-01-01T00:00:00.000z',
    '2024-01-01 00:00:00.000Z',
    '2024-1-01T00:00:00.000Z',
    '2024-01-1T00:00:00.000Z',
    '0000-01-01T00:00:00.000Z',
    '2024-01-01T24:00:00.000Z',
    '2024-01-01T00:60:00.000Z',
    '2024-01-01T00:00:60.000Z',
    '2024-01-01T00:00:00.000Z\n',
    'not-a-date',
    '',
    null,
    undefined,
    0,
  ];

  for (const expectedUntil of invalidDates) {
    assertRejected(() => parsePlatformCommand({ ...base, expectedUntil }));
  }

  for (const expectedUntil of [
    '2024-01-01T00:00:00.000Z',
    '2024-02-29T23:59:59.999Z',
    '2000-02-29T12:34:56.789Z',
    '2023-12-31T23:59:59.000Z',
  ]) {
    assert.equal(
      parsePlatformCommand({ ...base, expectedUntil }).expectedUntil,
      expectedUntil,
    );
  }
});
