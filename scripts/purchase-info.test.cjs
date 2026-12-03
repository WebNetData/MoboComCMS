const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

const file = path.resolve(__dirname, '../src/modules/store/domain/purchase-info.ts')
const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const loaded = { exports: {} }
new Function('require', 'module', 'exports', source)(require, loaded, loaded.exports)
const { validatePurchaseInfo, readPurchaseInfo, inferPurchaseIncludes, activationGuidesForPurchase } = loaded.exports

test('purchase info validates bounds, normalizes text, and serializes for storage', () => {
  const info = validatePurchaseInfo({ format: 'SERVICE', includes: ['  راه‌اندازی  '], preparationHours: 24, requirements: ' ورودی ', support: '', instructions: 'قدم‌ها', validityDays: 30 })
  assert.deepEqual(info, { format: 'SERVICE', includes: ['راه‌اندازی'], preparationHours: 24, requirements: 'ورودی', support: '', instructions: 'قدم‌ها', validityDays: 30 })
  assert.deepEqual(readPurchaseInfo(JSON.stringify(info)), info)
  assert.equal(JSON.parse(JSON.stringify(info)).validityDays, 30)
})

test('strict validation rejects unknown fields, excess rows, long strings and invalid numbers', () => {
  assert.throws(() => validatePurchaseInfo({ ...readPurchaseInfo(null), secret: 'never expose' }))
  assert.throws(() => validatePurchaseInfo({ includes: Array.from({ length: 13 }, () => 'item') }))
  assert.throws(() => validatePurchaseInfo({ includes: ['x'.repeat(161)] }))
  assert.throws(() => validatePurchaseInfo({ preparationHours: 8761 }))
  assert.throws(() => validatePurchaseInfo({ validityDays: -1 }))
  assert.throws(() => validatePurchaseInfo('{broken'))
})

test('account terms and general or scoped activation guides round-trip without changing legacy snapshots', () => {
  const accountTerms = { ownership: 'SHARED', simultaneousUsers: 2, devices: 3, changeEmail: 'ALLOWED', changePassword: 'RESTRICTED', transfer: 'RESTRICTED' }
  const activationGuides = [
    { region: '', plan: '', steps: ['  Install the app.  ', '', 'Sign in using the delivery instructions.'] },
    { region: 'TR', plan: ' Premium ', steps: ['Select your region.'] },
    { region: 'DE', plan: 'Family', steps: ['Open the activation screen.'] },
  ]
  const info = validatePurchaseInfo({ accountTerms, activationGuides })
  const snapshot = readPurchaseInfo(JSON.stringify(info))
  assert.deepEqual(snapshot.accountTerms, accountTerms)
  assert.deepEqual(snapshot.activationGuides[0].steps, ['Install the app.', 'Sign in using the delivery instructions.'])
  assert.deepEqual(activationGuidesForPurchase(snapshot.activationGuides, 'PREMIUM'), [snapshot.activationGuides[0], snapshot.activationGuides[1]])
  assert.deepEqual(activationGuidesForPurchase(snapshot.activationGuides, ''), [snapshot.activationGuides[0]])
  assert.deepEqual(validatePurchaseInfo({ accountTerms: {}, activationGuides: [{ region: '', plan: '', steps: [''] }] }), readPurchaseInfo('{}'))
})

test('account terms and activation guides reject invalid policy and ambiguous or invalid scope', () => {
  assert.throws(() => validatePurchaseInfo({ accountTerms: { ownership: 'PRIVATE' } }))
  assert.throws(() => validatePurchaseInfo({ accountTerms: { devices: 1.5 } }))
  assert.throws(() => validatePurchaseInfo({ accountTerms: { simultaneousUsers: 10001 } }))
  assert.throws(() => validatePurchaseInfo({ accountTerms: { password: 'should never be stored' } }))
  assert.throws(() => validatePurchaseInfo({ activationGuides: [{ region: 'Turkey', plan: '', steps: [] }] }))
  assert.throws(() => validatePurchaseInfo({ activationGuides: [{ region: '', plan: '', steps: ['x'.repeat(601)] }] }))
  assert.throws(() => validatePurchaseInfo({ activationGuides: [
    { region: 'TR', plan: 'Premium', steps: ['First'] },
    { region: 'tr', plan: ' premium ', steps: ['Duplicate'] },
  ] }))
})

test('tolerant reads fall back safely and AUTO inference uses product configuration, never secret values', () => {
  assert.equal(readPurchaseInfo('{bad').format, 'AUTO')
  const inferred = inferPurchaseIncludes({ kind: 'VIRTUAL', digitalMode: 'MANUAL', orderFields: [{ label: 'ایمیل حساب', secret: 'private value' }], deliveryTemplate: { rows: [{ label: 'عضویت شش ماهه' }] } })
  assert.ok(inferred.some(row => row.includes('ایمیل حساب')))
  assert.ok(inferred.some(row => row.includes('عضویت شش ماهه')))
  assert.ok(!inferred.some(row => row.includes('private value')))
  assert.equal(inferPurchaseIncludes({ kind: 'PHYSICAL' })[0], 'کالای فیزیکی مطابق مشخصات محصول')
})
