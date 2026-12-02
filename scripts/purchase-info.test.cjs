const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

const file = path.resolve(__dirname, '../src/modules/store/domain/purchase-info.ts')
const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const loaded = { exports: {} }
new Function('require', 'module', 'exports', source)(require, loaded, loaded.exports)
const { validatePurchaseInfo, readPurchaseInfo, inferPurchaseIncludes } = loaded.exports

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

test('tolerant reads fall back safely and AUTO inference uses product configuration, never secret values', () => {
  assert.equal(readPurchaseInfo('{bad').format, 'AUTO')
  const inferred = inferPurchaseIncludes({ kind: 'VIRTUAL', digitalMode: 'MANUAL', orderFields: [{ label: 'ایمیل حساب', secret: 'private value' }], deliveryTemplate: { rows: [{ label: 'عضویت شش ماهه' }] } })
  assert.ok(inferred.some(row => row.includes('ایمیل حساب')))
  assert.ok(inferred.some(row => row.includes('عضویت شش ماهه')))
  assert.ok(!inferred.some(row => row.includes('private value')))
  assert.equal(inferPurchaseIncludes({ kind: 'PHYSICAL' })[0], 'کالای فیزیکی مطابق مشخصات محصول')
})
