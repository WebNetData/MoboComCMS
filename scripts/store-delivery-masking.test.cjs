const assert = require('node:assert/strict')
const { test } = require('node:test')
const { createElement } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const load = require('./connected-source-loader.cjs')({ './card.module.css': {} })
const DeliveredDetails = load('src/components/store/DeliveredDetails.tsx').default
const { DEFAULT_CARD_DESIGN } = load('src/modules/store/domain/card-designs.ts')
const { deliveryRows } = load('src/components/store/delivery-rows.ts')

test('delivery keys survive polling and unrelated insertions without exposing values', () => {
  const secret = { label: 'Access', value: 'private-one', secret: true }
  const duplicate = { ...secret, value: 'private-two' }
  const aside = { ...secret, place: 'aside' }
  const original = deliveryRows([secret, duplicate, aside])
  const polled = deliveryRows([{ label: 'Email', value: 'mail', secret: false }, { ...secret }, { ...duplicate }, { ...aside }])
  const keys = original.map(entry => entry.key)
  assert.equal(new Set(keys).size, original.length)
  assert.deepEqual(polled.slice(1).map(entry => entry.key), keys)
  assert.ok(keys.every(key => !key.includes('private-')))
  const notice = { tone: 'info', text: 'Keep this code' }
  const notices = deliveryRows([notice, { ...notice }])
  assert.notEqual(notices[0].key, notices[1].key)
})

for (const place of ['aside', 'card', 'email', 'hero']) {
  test(`initial delivery markup masks a secret in ${place} and plain rows`, () => {
    const items = [
      { label: 'Account', value: 'public-item', secret: false },
      { label: 'Answer', value: 'synthetic-private-value', secret: true, place },
    ]
    for (const card of [null, { design: { ...DEFAULT_CARD_DESIGN, reveal: 'scratch' }, product: 'Example', brand: { title: 'Demo', logo: '' } }]) {
      const html = renderToStaticMarkup(createElement(DeliveredDetails, { orderId: 123, items, note: '', locale: 'en', card }))
      assert.match(html, /public-item/)
      assert.match(html, /Answer/)
      assert.doesNotMatch(html, /synthetic-private-value/)
      assert.match(html, /aria-pressed="false"/)
    }
  })
}
