const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/modules/store/domain/line-delivery.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const loaded = { exports: {} }
new Function('require', 'module', 'exports', source)(require, loaded, loaded.exports)
const { lineDeliveryMode, returnedLineQuantity } = loaded.exports

test('a later catalog delivery-mode edit cannot rewrite a paid line snapshot', () => {
  assert.equal(lineDeliveryMode({ kind: 'VIRTUAL', deliveryMode: 'MANUAL', product: { digitalMode: 'FILES' } }), 'MANUAL')
  assert.equal(lineDeliveryMode({ kind: 'VIRTUAL', deliveryMode: 'CODES', product: null }), 'CODES')
  assert.equal(lineDeliveryMode({ kind: 'PHYSICAL', deliveryMode: 'MANUAL' }), 'PHYSICAL')
  assert.equal(lineDeliveryMode({ kind: 'VIRTUAL', product: { digitalMode: 'FILES' } }), 'FILES')
})

test('partial returns preserve remaining units and unrelated lines, malformed legacy refunds close access', () => {
  const requests = [{ lines: JSON.stringify([{ line: 0, quantity: 1 }]) }, { lines: JSON.stringify([{ line: 1, quantity: 2 }]) }]
  assert.equal(returnedLineQuantity(0, 3, requests), 1)
  assert.equal(returnedLineQuantity(2, 1, requests), 0)
  assert.equal(returnedLineQuantity(1, 1, requests), 1)
  for (const lines of ['{broken', '[]', '{}', '[null]', '[{"line":0,"quantity":-1}]']) assert.equal(returnedLineQuantity(0, 3, [{ lines }]), 3)
})
