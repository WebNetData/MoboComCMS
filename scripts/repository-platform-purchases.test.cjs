const test = require('node:test');
const assert = require('node:assert/strict');

const load = require('./connected-source-loader.cjs')();
const purchasesDomain = load('src/modules/repository/domain/platform-purchases.ts');
const {
  projectPlatformPurchase,
  purchaseSelect,
} = load('src/modules/repository/server/platform-commerce/purchase-view.ts');

const {
  parsePurchaseFilters,
  parsePurchaseCheck,
} = purchasesDomain;

function assertRepo500(fn) {
  assert.throws(fn, (error) => {
    assert.equal(error?.status ?? error?.statusCode, 500);
    return true;
  });
}

function validPurchase(overrides = {}) {
  return {
    id: 9,
    userId: 23,
    requestId: 'owned-request-001',
    operation: 'BUY',
    months: 1,
    priceMinor: 8000000n,
    currency: 'IRT',
    expectedUntil: null,
    entitlementUntil: new Date('2027-01-09T12:00:00.000Z'),
    walletTxId: 12,
    licenseId: 15,
    createdAt: new Date('2026-12-09T12:00:00.000Z'),
    license: {
      status: 'ACTIVE',
      entitlementUntil: new Date('2027-02-09T12:00:00.000Z'),
    },
    walletTx: {
      id: 12,
      userId: 23,
      currency: 'IRR',
      amountMinor: -80000000n,
      status: 'DONE',
      type: 'PURCHASE',
      idempotencyKey: 'repo:platform:23:owned-request-001',
    },
    ...overrides,
  };
}

function expectedPublicRow(overrides = {}) {
  return {
    id: 9,
    userId: 23,
    requestId: 'owned-request-001',
    operation: 'BUY',
    months: 1,
    priceMinor: '8000000',
    currency: 'IRT',
    expectedUntil: null,
    entitlementUntil: '2027-01-09T12:00:00.000Z',
    walletTxId: 12,
    licenseId: 15,
    createdAt: '2026-12-09T12:00:00.000Z',
    proof: 'MATCH',
    currentLicense: {
      status: 'ACTIVE',
      entitlementUntil: '2027-02-09T12:00:00.000Z',
    },
    ...overrides,
  };
}

test('parsePurchaseFilters accepts the canonical raw query record and defaults page', () => {
  assert.deepEqual(parsePurchaseFilters({}), { page: 1 });
  assert.deepEqual(
    parsePurchaseFilters({
      page: '12',
      userId: '23',
      licenseId: '15',
      requestId: 'owned-request-001',
      operation: 'RENEW',
    }),
    {
      page: 12,
      userId: 23,
      licenseId: 15,
      requestId: 'owned-request-001',
      operation: 'RENEW',
    },
  );
});

test('parsePurchaseFilters ignores optional null and empty-string values', () => {
  assert.deepEqual(
    parsePurchaseFilters({
      page: '',
      userId: null,
      licenseId: '',
      requestId: null,
      operation: '',
    }),
    { page: 1 },
  );
});

test('parsePurchaseFilters rejects unknown keys and non-record inputs', () => {
  for (const input of [null, [], 'x', 1, { extra: 'nope' }]) {
    assert.throws(() => parsePurchaseFilters(input));
  }
});

test('parsePurchaseFilters rejects non-canonical pages and IDs', () => {
  for (const value of [
    '0',
    '-1',
    '01',
    ' 1',
    '1 ',
    '\n1',
    '1\n',
    '1.0',
    '1e1',
    1,
    1n,
    '10001',
  ]) {
    assert.throws(() => parsePurchaseFilters({ page: value }));
  }

  for (const key of ['userId', 'licenseId']) {
    for (const value of [
        '0',
      '-1',
      '01',
      ' 1',
      '1 ',
      '\n1',
      '1\n',
      '1.0',
      '1e1',
      1,
      '2147483648',
      '12345678901',
    ]) {
      assert.throws(() => parsePurchaseFilters({ [key]: value }));
    }
  }
});

test('parsePurchaseFilters validates operation and requestId without coercion', () => {
  for (const operation of [undefined, 'BUYER', 'buy', 'RENEW ', 1, null]) {
    if (operation === undefined || operation === null) continue;
    assert.throws(() => parsePurchaseFilters({ operation }));
  }

  for (const requestId of [
    1,
    'short',
    'a'.repeat(65),
    'with space',
    'with\nnewline',
    'with\rnewline',
    'with\ttab',
    'with/slash',
    'with+plus',
  ]) {
    assert.throws(() => parsePurchaseFilters({ requestId }));
  }

  for (const requestId of ['abcdefgh', 'A-Z_09abcdefgh', 'a'.repeat(64)]) {
    assert.doesNotThrow(() => parsePurchaseFilters({ requestId }));
  }
});

test('parsePurchaseFilters does not mutate its input', () => {
  const input = {
    page: '2',
    userId: '23',
    licenseId: '15',
    requestId: 'owned-request-001',
    operation: 'BUY',
  };
  const before = structuredClone(input);
  parsePurchaseFilters(input);
  assert.deepEqual(input, before);
});

test('parsePurchaseCheck requires both raw userId and requestId', () => {
  assert.deepEqual(
    parsePurchaseCheck({ userId: '23', requestId: 'owned-request-001' }),
    { userId: 23, requestId: 'owned-request-001' },
  );

  for (const input of [
    {},
    { userId: '23' },
    { requestId: 'owned-request-001' },
    { userId: null, requestId: 'owned-request-001' },
    { userId: '23', requestId: null },
    null,
    [],
    'x',
    { userId: '23', requestId: 'owned-request-001', extra: true },
  ]) {
    assert.throws(() => parsePurchaseCheck(input));
  }
});

test('parsePurchaseCheck applies the same canonical userId and requestId rules', () => {
  for (const userId of ['01', '0', '2147483648', '1e1', ' 23', 23]) {
    assert.throws(() => parsePurchaseCheck({ userId, requestId: 'abcdefgh' }));
  }
  for (const requestId of ['short', 'a'.repeat(65), 'has space', 'has\nnewline', 8]) {
    assert.throws(() => parsePurchaseCheck({ userId: '23', requestId }));
  }
});

test('parsePurchaseCheck does not mutate its input', () => {
  const input = { userId: '23', requestId: 'owned-request-001' };
  const before = structuredClone(input);
  parsePurchaseCheck(input);
  assert.deepEqual(input, before);
});

test('projectPlatformPurchase returns only the public projection with serialized values', () => {
  const row = projectPlatformPurchase(validPurchase());
  assert.deepEqual(row, expectedPublicRow());
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'walletTx'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'license'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'requestHash'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'quoteHash'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'key'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'keyEnc'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'keyHash'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'note'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'description'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'email'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'auth'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'balance'), false);
});

test('projectPlatformPurchase does not leak malicious private input fields through JSON', () => {
  const row = projectPlatformPurchase({
    ...validPurchase(),
    requestHash: 'secret-request-hash',
    quoteHash: 'secret-quote-hash',
    key: 'secret-key',
    note: 'secret-note',
    email: 'secret@example.test',
    auth: { token: 'secret-token' },
    balance: 999999999n,
  });
  const serialized = JSON.stringify(row);
  for (const secret of [
    'secret-request-hash',
    'secret-quote-hash',
    'secret-key',
    'secret-note',
    'secret@example.test',
    'secret-token',
  ]) {
    assert.equal(serialized.includes(secret), false);
  }
});

test('proof is MATCH only when every wallet proof dimension matches', () => {
  const dimensions = {
    id: 13,
    userId: 24,
    currency: 'IRT',
    amountMinor: -80000001n,
    status: 'PENDING',
    type: 'REFUND',
    idempotencyKey: 'other-key',
  };
  for (const [field, value] of Object.entries(dimensions)) {
    const walletTx = { ...validPurchase().walletTx, [field]: value };
    assert.equal(projectPlatformPurchase(validPurchase({ walletTx })).proof, 'MISMATCH', field);
  }
  assert.equal(projectPlatformPurchase(validPurchase()).proof, 'MATCH');
});

test('proof remains historical when current license changes independently', () => {
  assert.equal(
    projectPlatformPurchase(validPurchase({
      license: { status: 'ACTIVE', entitlementUntil: new Date('2028-01-01T00:00:00.000Z') },
    })).proof,
    'MATCH',
  );
  assert.equal(
    projectPlatformPurchase(validPurchase({
      license: { status: 'REVOKED', entitlementUntil: new Date('2026-01-01T00:00:00.000Z') },
    })).proof,
    'MATCH',
  );
  assert.deepEqual(
    projectPlatformPurchase(validPurchase({ license: { status: 'ACTIVE', entitlementUntil: null } })).currentLicense,
    { status: 'ACTIVE', entitlementUntil: null },
  );
});

test('projectPlatformPurchase validates operation, term, currency, price, dates, and relations', () => {
  for (const operation of ['BUYER', 'buy', '', null, 1]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ operation })));
  }
  for (const months of [0, 2, 13, '1', 1.5, null]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ months })));
  }
  for (const currency of ['IRR', 'USD', '', null, 1]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ currency })));
  }
  for (const priceMinor of [0n, -1n, 900719925474100n, 1, 8000000, '8000000', NaN]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ priceMinor })));
  }
  for (const createdAt of [null, '2026-12-09T12:00:00.000Z', new Date('invalid')]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ createdAt })));
  }
  for (const entitlementUntil of [null, '2027-01-09T12:00:00.000Z', new Date('invalid')]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ entitlementUntil })));
  }
  for (const expectedUntil of ['2027-01-09T12:00:00.000Z', new Date('invalid')]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ expectedUntil })));
  }
  for (const license of [null, {}, { status: 'ACTIVE' }, { entitlementUntil: new Date() }]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ license })));
  }
  for (const walletTx of [null, {}, { id: 12 }]) {
    assertRepo500(() => projectPlatformPurchase(validPurchase({ walletTx })));
  }
});

test('projectPlatformPurchase preserves precise maximum valid numeric price', () => {
  const priceMinor = 900719925474099n;
  const row = projectPlatformPurchase(validPurchase({
    priceMinor,
    walletTx: {
      ...validPurchase().walletTx,
      amountMinor: -(priceMinor * 10n),
    },
  }));
  assert.equal(row.priceMinor, '900719925474099');
  assert.equal(row.proof, 'MATCH');
});

test('purchaseSelect never loads private license, auth or wallet description fields', () => {
  const forbidden=new Set(['key','keyEnc','keyHash','requestHash','quoteHash','passwordHash','description','email','note','balanceMinor','walletBalance']);
  function visit(value){for(const [key,child] of Object.entries(value)){assert.equal(forbidden.has(key),false,key);if(child&&typeof child==='object')visit(child);}}
  visit(purchaseSelect);
});
test('query boundaries and undefined optional fields remain canonical',()=>{
 assert.deepEqual(parsePurchaseFilters({page:undefined,userId:undefined}),{page:1});
 assert.deepEqual(parsePurchaseFilters({page:'10000',userId:'2147483647',licenseId:'1'}),{page:10000,userId:2147483647,licenseId:1});
});
