const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_pay_test_[a-f0-9]{12}$/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/modules/account/server/item-audience': { audienceClause: async () => ({ audienceGroups: '' }) },
  react: { ...require('react'), cache: fn => fn },
})
const { parseShopQuery } = load('src/modules/store/domain/store.ts')
const { shopListing } = load('src/modules/store/server/catalog.ts')
const { feedProducts } = load('src/modules/store/server/feeds.ts')
const { normalizeFeeds } = load('src/modules/store/domain/feeds.ts')
const { estimateProductDelivery } = load('src/modules/shipping/server/product-estimate.ts')
const { getCarrierSettings } = load('src/modules/shipping/server/carriers.ts')

async function main() {
  const stamp = 'customer-journey-' + randomUUID()
  const group = await db.productAttributeGroup.create({ data: { name: stamp, fields: JSON.stringify([
    { key: 'color', label: 'رنگ', kind: 'select', variant: true, options: ['قرمز', 'آبی'] },
    { key: 'capacity', label: 'حافظه', kind: 'select', variant: true, options: ['۶۴', '۱۲۸'] },
  ]) } })
  const category = await db.productCategory.create({ data: { slug: stamp, name: stamp, attributeGroupId: group.id } })
  const brand = await db.productBrand.create({ data: { slug: stamp, name: 'برند آزمون', nameEn: 'JourneyBrand' } })
  const base = { name: 'گوشيِ مدل ۱۲۸', nameEn: 'Fixture Phone', categoryId: category.id, brandId: brand.id, kind: 'PHYSICAL', stock: 10, currency: 'IRT', priceMinor: 100n, active: true, approval: 'APPROVED' }
  const variant = (key, color, capacity, price, stock, active = true) => ({ sku: stamp + key, name: key, attributes: JSON.stringify({ color, capacity }), priceMinor: BigInt(price), stock, active })
  const product = await db.product.create({ data: { ...base, slug: stamp, variants: { create: [
    variant('red', 'قرمز', '۶۴', 900, 0), variant('blue', 'آبی', '۱۲۸', 1600, 3), variant('off', 'قرمز', '۱۲۸', 100, 8, false),
  ] } }, include: { variants: { orderBy: { id: 'asc' } } } })
  const hidden = await db.product.create({ data: { ...base, slug: stamp + '-private', audienceGroups: 'fixture' } })
  const noVariant = await db.product.create({ data: { ...base, slug: stamp + '-disabled', name: 'disabled', nameEn: '', brandId: null, variants: { create: [variant('off-only', 'قرمز', '۱۲۸', 100, 8, false)] } } })

  const listed = input => shopListing(parseShopQuery({ category: stamp, ...input }))
  const persian = await listed({ q: 'گوشی ١٢٨', kind: 'physical' })
  assert.deepEqual(persian.products.map(row => [row.id, row.price]), [[product.id, 1600]])
  assert.deepEqual((await listed({ q: 'FIXTURE journeybrand' })).products.map(row => row.id), [product.id])
  assert.equal((await listed({ q: 'fixture', s_color: 'قرمز', s_capacity: '۱۲۸' })).total, 0)
  assert.equal((await listed({ q: 'fixture', s_color: 'قرمز', s_capacity: '۶۴', available: '1' })).total, 0)
  assert.equal((await listed({ q: 'fixture', s_color: 'آبی', s_capacity: '۱۲۸', available: '1' })).total, 1)

  const feed = await feedProducts(normalizeFeeds({ includeOutOfStock: true }), 1, { ids: [product.id, hidden.id, noVariant.id] })
  assert.deepEqual(feed.products.map(row => [row.id, row.price, row.available]), [[product.id, 1600, true]])

  const original = await getCarrierSettings()
  const carriers = [{ ...original.carriers[0], id: 'journey-freight', name: 'باربری آزمایشی', enabled: true, pricing: 'collect', extraRial: 5000, areaIds: [], minOrderRial: 0, maxOrderRial: 0, zones: { city: true, province: true, country: true } }]
  const key = 'shipping.carriers.v1'
  const value = JSON.stringify({ ...original, enabled: true, originProvince: 'تهران', originCity: 'تهران', carriers })
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  const destination = { province: 'تهران', city: 'تهران' }
  const opts = await estimateProductDelivery({ id: product.id, variantId: product.variants[1].id, ...destination })
  assert.equal(opts.options[0]?.fee, 500)
  assert.equal(opts.options[0]?.collect, true)
  await assert.rejects(estimateProductDelivery({ id: product.id, variantId: product.variants[0].id, ...destination }), { status: 409 })
  await assert.rejects(estimateProductDelivery({ id: hidden.id, variantId: null, ...destination }), { status: 404 })
  console.log('Store customer journey passed on PostgreSQL: bilingual catalog, variant combinations, feed and collect delivery')
}

main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
