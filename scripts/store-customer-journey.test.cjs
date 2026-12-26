const assert = require('node:assert/strict')
const { test } = require('node:test')
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db: {} },
  '@/modules/settings/server': { getSettings: async () => ({}) },
  '@/modules/site/config/store': {},
  '@/modules/seo/server/config': {},
})
const { publicProductOffer } = load('src/modules/store/server/public-offer.ts')
const { customerOrderJourney } = load('src/modules/store/domain/customer-order-journey.ts')
const { translatedLocales } = load('src/i18n/publication-languages.ts')
const { productJsonLd } = load('src/modules/site/server/seo.ts')

const now = new Date('2026-12-11T12:00:00Z')
const variant = (id, priceMinor, stock, active = true) => ({ id, price: 0, priceMinor, stock, active, memberPriceMinor: 0n, compareAtMinor: 0n })
const product = {
  id: 1, kind: 'PHYSICAL', digitalMode: 'MANUAL', sellerId: null, onlineSalePauses: '[]', purchaseInfo: '{}',
  currency: 'IRT', price: 1, priceMinor: 1n, compareAtMinor: 0n, memberPriceMinor: 0n, saleEndsAt: null, stock: -1,
  variants: [variant(1, 200n, 0), variant(2, 410n, -1), variant(3, 300n, 2), variant(4, 100n, 2, false)],
}

test('public offer selects the cheapest active purchasable variant, including unlimited stock', () => {
  const offer = publicProductOffer(product, false, now)
  assert.deepEqual([offer.variantId, offer.unitMinor, offer.available], [3, 300n, true])
  const noStock = publicProductOffer({ ...product, stock: 0 }, false, now)
  assert.deepEqual([noStock.variantId, noStock.unitMinor, noStock.available], [1, 200n, false])
  assert.equal(publicProductOffer({ ...product, variants: [product.variants[3]] }, false, now), undefined)
  assert.equal(publicProductOffer({ ...product, variants: [] }, false, now).available, true)
  assert.equal(publicProductOffer(product, true, now).available, false)
})

test('the public offer respects a variant sale pause and retains exact currency in JSON-LD', () => {
  const paused = { ...product, kind: 'VIRTUAL', onlineSalePauses: JSON.stringify([{ variantId: 3, notice: 'موقتاً متوقف', until: null }]) }
  const offer = publicProductOffer(paused, false, now)
  assert.deepEqual([offer.variantId, offer.unitMinor, offer.available], [2, 410n, true])
  const input = {
    name: 'Test', description: 'Variant test', priceMinor: 9_007_199_254_740_997n, currency: 'IRT', sku: 'variant-three', condition: 'USED',
    base: 'https://example.invalid', path: '/products/test', available: true, preorder: true,
  }
  const data = productJsonLd(input)
  assert.equal(data.sku, 'variant-three')
  assert.equal(data.offers.priceCurrency, 'IRR')
  assert.equal(data.offers.price, '90071992547409970')
  assert.equal(data.offers.availability, 'https://schema.org/PreOrder')
  assert.equal(data.offers.itemCondition, 'https://schema.org/UsedCondition')
  assert.equal(productJsonLd({ ...input, available: false }).offers.availability, 'https://schema.org/OutOfStock')
})

test('physical tracking accounts for mixed package states, pickup, refunds and ongoing returns', () => {
  const paid = { payment: 'PAID', fulfilment: 'PACKED' }
  assert.equal(customerOrderJourney({ ...paid, payment: 'PENDING' }).action, '#order-payment')
  assert.equal(customerOrderJourney({ ...paid, pickup: 'READY' }).action, '#order-pickup')
  const shipment = { status: 'DELIVERED', packages: [{ status: 'DELIVERED' }, { status: 'IN_TRANSIT' }] }
  const partial = customerOrderJourney({ ...paid, fulfilment: 'DELIVERED', shipment })
  assert.equal(partial.steps[3].status, 'بخشی تحویل شد')
  assert.equal(partial.action, '#order-shipment')
  const returns = {
    eligibility: { cancel: false, return: false },
    requests: [{ status: 'REJECTED', kindLabel: 'مرجوعی کالا', statusLabel: 'رد شد' }, { status: 'APPROVED', kindLabel: 'مرجوعی کالا', statusLabel: 'تأیید شد' }],
  }
  assert.equal(customerOrderJourney({ ...paid, returns }).action, '#order-returns')
  assert.equal(customerOrderJourney({ ...paid, payment: 'REFUNDED' }).steps[0].status, 'بازپرداخت شد')
  const spanish = customerOrderJourney({ ...paid, fulfilment: 'DELIVERED', shipment }, 'es')
  assert.equal(spanish.steps[3].status, 'Entregado parcialmente')
  assert.equal(spanish.action, partial.action)
  const cases = [paid, { ...paid, pickup: 'READY' }, { ...paid, payment: 'PENDING' }, { ...paid, returns }, { ...paid, fulfilment: 'DELIVERED', shipment }]
  for (const locale of translatedLocales) {
    for (const input of cases) {
      const source = customerOrderJourney(input)
      const output = customerOrderJourney(input, locale)
      assert.equal(output.action, source.action, locale)
      assert.ok(output.title && output.next && output.steps.every(step => step.label && step.status), locale)
      if (output.action) assert.ok(output.actionLabel, locale)
    }
  }
})
