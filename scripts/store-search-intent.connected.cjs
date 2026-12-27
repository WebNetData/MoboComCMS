const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0)
let statements = 0
const db=new PrismaClient({ log: [{ emit: 'event', level: 'query' }] }),stamp='search-intent-'+randomUUID(),products=[];let brand,largeCategory,otherBrand,reviewer
db.$on('query', () => { statements++ })
const load=require('./connected-source-loader.cjs')({
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 // Fix the viewer to public fixtures; the real catalog SQL still enforces this public clause.
 '@/modules/account/server/item-audience':{audienceClause:async()=>({audienceGroups:'',...(!largeCategory ? {id:{in:products}} : {})})},
 '@/modules/settings/server':{readJsonSetting:async()=>null,createSectionSettingsHistory:()=>({})},
})
const {shopListing}=load('src/modules/store/server/catalog.ts'),{parseShopQuery,shopQueryString}=load('src/modules/store/domain/store.ts'),{interpretStoreSearch,applyStoreSearchIntent}=load('src/modules/store/domain/search-intent.ts')
async function product(name,patch={}){const row=await db.product.create({data:{name:'حساب '+name,slug:stamp+'-'+products.length,kind:'VIRTUAL',price:5000,priceMinor:5000n,currency:'IRT',stock:-1,active:true,approval:'APPROVED',brandId:brand.id,...patch}});products.push(row.id);return row}

// Opt in only on the dedicated scratch fixture. Do not turn host latency into a correctness gate.
async function measureListing(mode, filter, expectedPrice) {
  if (!process.argv.includes('--measure-listings') && !(mode === 'dense-variants' && process.argv.includes('--measure-dense'))) return
  assert.ok(global.gc, 'Use node --expose-gc for the heap measurement')
  const samples = []
  for (let run = 0; run < 22; run++) {
    global.gc()
    const before = process.memoryUsage().heapUsed
    statements = 0
    const start = performance.now()
    const page = await filter({ sort: 'cheap', available: '1' })
    const elapsed = performance.now() - start
    const heapDelta = process.memoryUsage().heapUsed - before
    assert.equal(page.total, 10_000)
    assert.equal(page.products[0].price, expectedPrice)
    if (run >= 2) samples.push({ ms: elapsed, heapKiB: heapDelta / 1024, sql: statements })
  }
  const sorted = key => samples.map(sample => sample[key]).sort((a, b) => a - b)
  const median = key => (sorted(key)[9] + sorted(key)[10]) / 2
  console.log(JSON.stringify({ mode, p95Ms: sorted('ms')[18], medianMs: median('ms'),
    medianHeapDeltaKiB: median('heapKiB'), medianSql: median('sql'), samples }))
}

async function largeListing() {
  const search = 'scale' + randomUUID().replaceAll('-', '')
  largeCategory = await db.productCategory.create({ data: { name: search, slug: search } })
  otherBrand = await db.productBrand.create({ data: { name: search, slug: search } })
  const base = { name: search, categoryId: largeCategory.id, currency: 'IRT', stock: 3, priceMinor: 3000n, active: true, approval: 'APPROVED' }
  const oldest = await db.product.create({ data: { ...base, slug: search + '-oldest', priceMinor: 500n, brandId: brand.id } })
  await db.product.create({ data: { ...base, slug: search + '-hidden', priceMinor: 100n, audienceGroups: '["other"]' } })
  const filter = input => shopListing(parseShopQuery({ category: search, ...input }))
  let count = 1
  for (const target of [1_999, 2_000, 2_001, 10_000]) {
    await db.product.createMany({ data: Array.from({ length: target - count }, (_, index) => ({
      ...base, slug: search + '-' + (count + index), brandId: otherBrand.id,
      priceMinor: [1000n, 1500n, 2500n, 3000n][(count + index) % 4],
    })) })
    count = target
    if (target === 10_000) break
    const boundary = await filter({ sort: 'cheap' })
    assert.equal(boundary.total, target)
    assert.equal(boundary.products[0].id, oldest.id)
  }
  statements = 0
  const started = performance.now()
  const cheapest = await filter({ sort: 'cheap', available: '1' })
  console.log('10k listing:', statements, 'SQL statements,', Math.round(performance.now() - started), 'ms')
  assert.ok(statements <= 14, 'simple listing should read totals, page and quartiles without separate scans from the application')
  assert.equal(cheapest.category.node.total, 10_000)
  assert.equal(cheapest.total, 10_000)
  assert.equal(cheapest.products[0].id, oldest.id, 'cheapest eligible product predates the former 2,000-row cap')
  assert.equal(cheapest.toggles.available, 10_000)
  assert.deepEqual(cheapest.priceBounds, { min: 500, max: 3000 })
  assert.deepEqual(cheapest.priceSteps, [
    { min: 0, max: 1000 }, { min: 1000, max: 1500 }, { min: 1500, max: 2500 }, { min: 2500, max: 0 },
  ], 'exact quartile ranks remain stable for repeated prices')
  assert.equal(cheapest.capped, false)
  await measureListing('simple', filter, 500)
  const page2 = await filter({ sort: 'cheap', available: '1', page: '2' })
  assert.equal(page2.products.length, 24)
  assert.equal(new Set([...cheapest.products, ...page2.products].map(row => row.id)).size, 48, 'price ties stay stable across pages')

  const filtered = await filter({ min: '499.9', max: '500.1', page: '99' })
  assert.equal(filtered.page, 1)
  assert.deepEqual(filtered.products.map(row => row.id), [oldest.id])
  assert.deepEqual(filtered.priceRange, { min: 500, max: 3000 })
  const searched = await filter({ q: search, max: '600', brand: brand.slug })
  assert.deepEqual(searched.products.map(row => row.id), [oldest.id], 'search no longer drops matches beyond 5,000 IDs')
  assert.equal(searched.total, 1)
  assert.equal(searched.brands.find(row => row.id === otherBrand.id)?.count, 9_999)
  assert.equal(searched.brands.find(row => row.id === brand.id)?.count, 1)
  for (const page of [500, 501]) {
    const next = await shopListing(parseShopQuery({ category: search, page: String(page) }), 10)
    assert.equal(next.page, page)
    assert.equal(next.products.length, 10)
  }
  const last = await shopListing(parseShopQuery({ category: search, sort: 'expensive', page: '1000' }), 10)
  assert.equal(last.page, 1000)
  assert.equal(last.products.at(-1).id, oldest.id)
  const sold = await db.product.update({ where: { slug: search + '-1' }, data: { stock: 0, priceMinor: 10n } })
  const soldLast = await shopListing(parseShopQuery({ category: search, sort: 'cheap', page: '1000' }), 10)
  assert.equal(soldLast.products.at(-1).id, sold.id, 'a sold-out bargain follows all available options')
  const availableOnly = await filter({ sort: 'cheap', available: '1' })
  assert.equal(availableOnly.total, 9_999)
  assert.equal(availableOnly.priceBounds.min, 10)
  assert.equal(availableOnly.priceRange.min, 500)
  await db.product.update({ where: { id: sold.id }, data: { stock: 3, priceMinor: 1500n } })
  // Free-form specifications must not change offers or invent a facet.
  await db.product.update({ where: { id: oldest.id }, data: { specifications: '{"test":"a"}' } })
  statements = 0
  const mixedStarted = performance.now()
  const complex = await filter({ sort: 'cheap', available: '1' })
  console.log('10k listing with specifications:', statements, 'SQL statements,', Math.round(performance.now() - mixedStarted), 'ms')
  assert.ok(statements <= 35, 'the general PostgreSQL path returns offer inputs, variants and ratings in one statement per batch')
  assert.equal(complex.total, cheapest.total)
  assert.deepEqual(complex.products.map(row => row.id), cheapest.products.map(row => row.id))
  assert.deepEqual(complex.priceSteps, cheapest.priceSteps)
  assert.deepEqual(complex.toggles, cheapest.toggles)
  await db.product.update({ where: { id: oldest.id }, data: {
    compareAtMinor: 1200n, saleEndsAt: new Date(0),
    variants: { create: [
      { sku: search + '-sold', name: 'sold', stock: 0, priceMinor: 100n },
      { sku: search + '-active', name: 'active', stock: 1, priceMinor: 750n },
    ] },
  } })
  statements = 0
  const variantStart = performance.now()
  const acrossBrands = await filter({ available: '1', sort: 'cheap' })
  console.log('10k mixed offers:', statements, 'SQL statements,', Math.round(performance.now() - variantStart), 'ms')
  assert.equal(acrossBrands.total, 10_000)
  assert.equal(acrossBrands.products[0].price, 750)
  assert.equal(acrossBrands.priceBounds.min, 750)
  await measureListing('sparse-variants', filter, 750)
  const variants = await filter({ brand: brand.slug, available: '1', sort: 'cheap' })
  assert.equal(variants.products[0].price, 750)
  assert.equal(variants.products[0].discount, 0)
  assert.equal(variants.toggles.discounted, 0)
  assert.equal(variants.products[0].saleEndsAt, null)
  reviewer = await db.user.create({ data: { name: search, email: search + '@example.test', passwordHash: 'unusable-fixture' } })
  await db.productReview.create({ data: {
    userId: reviewer.id, productId: oldest.id, rating: 5, title: 'Fixture review', body: 'Approved', status: 'APPROVED',
  } })
  const rated = await filter({ q: search, brand: brand.slug, rating: '4', available: '1' })
  assert.deepEqual(rated.products.map(row => [row.id, row.price, row.rating]), [[oldest.id, 750, 5]])
  assert.equal(rated.toggles.rating4, 1)
  await db.product.update({ where: { id: sold.id }, data: { currency: 'USD', priceMinor: 1500n } })
  const mixed = await filter({ q: search, sort: 'cheap' })
  assert.equal(mixed.priceCurrency, null)
  assert.deepEqual(mixed.priceSteps, [])
  assert.equal(mixed.priceRange, null)
  await db.$executeRaw`
    WITH ranked AS (
      SELECT id, row_number() OVER (ORDER BY id) AS position
      FROM "Product" WHERE "categoryId" = ${largeCategory.id} AND "audienceGroups" = ''
    )
    UPDATE "Product" product SET "priceMinor" = ranked.position * 10000, currency = 'IRT'
    FROM ranked WHERE product.id = ranked.id
  `
  const distinct = await filter({ q: search, sort: 'cheap', available: '1' })
  assert.equal(distinct.total, 10_000)
  assert.deepEqual(distinct.priceRange, { min: 750, max: 100_000_000 })
  assert.deepEqual(distinct.priceSteps, [
    { min: 0, max: 25_000_000 }, { min: 25_000_000, max: 50_000_000 },
    { min: 50_000_000, max: 75_000_000 }, { min: 75_000_000, max: 0 },
  ], 'the general path preserves exact quartiles with 10,000 distinct prices')
  // Include a free download in the range but only paid offers in the quartiles.
  await db.product.updateMany({ where: { slug: { in: [1, 2, 3, 4, 5].map(i => search + '-' + i) } }, data: { brandId: brand.id } })
  await db.product.update({ where: { id: sold.id }, data: { kind: 'VIRTUAL', digitalMode: 'FILES', price: 0, priceMinor: 0n } })
  for (const count of [6, 7]) {
    if (count === 7) await db.product.update({ where: { slug: search + '-6' }, data: { brandId: brand.id } })
    const fast = await filter({ brand: brand.slug })
    const general = await filter({ q: search, brand: brand.slug })
    assert.equal(fast.total, count)
    assert.equal(fast.priceRange.min, 0)
    assert.equal(fast.priceSteps.length > 0, count === 7)
    assert.deepEqual(fast.priceSteps, general.priceSteps)
    assert.deepEqual(fast.toggles, general.toggles)
  }

  // Include more than the sparse exception limit on ordinary runs. Opt in to the full 40k variants.
  const dense = process.argv.includes('--measure-dense')
  const ids = await db.product.findMany({ where: { categoryId: largeCategory.id, audienceGroups: '' },
    select: { id: true }, orderBy: { id: 'asc' }, take: dense ? 10_000 : 150 })
  const scope = { productId: { in: ids.map(p => p.id) } }
  await db.productVariant.deleteMany({ where: scope })
  await db.product.updateMany({ where: { id: scope.productId }, data: {
    stock: 5, priceMinor: 3000n, specifications: '{}', compareAtMinor: 0n, saleEndsAt: null,
  } })
  for (let i = 0; i < ids.length; i += 500) {
    await db.productVariant.createMany({ data: ids.slice(i, i + 500).flatMap(({ id }) =>
      [10n, 100n, 1700n, id === oldest.id ? 650n : 900n].map((priceMinor, n) => ({
        productId: id, name: String(n), sku: search + '-' + id + '-' + n, priceMinor,
        active: n !== 0, stock: n === 1 ? 0 : n === 3 ? -1 : 4,
      }))) })
  }
  // An empty scratch database otherwise estimates one variant and may scan all rows per product.
  if (dense) await db.$executeRaw`ANALYZE "Product", "ProductVariant", "ProductReview"`
  await measureListing('dense-variants', filter, 650)
  statements = 0
  const densePage = await filter({ sort: 'cheap', available: '1' })
  console.log('Dense listing', ids.length, 'variant products', statements, 'SQL statements')
  assert.equal(densePage.products[0].id, oldest.id)
  assert.equal(densePage.products[0].price, 650)
  assert.equal(densePage.total, 10_000)
  if (dense) assert.deepEqual(densePage.priceRange, { min: 650, max: 900 })
  await db.product.update({ where: { id: oldest.id }, data: { stock: 0 } })
  await db.productVariant.updateMany({ where: { productId: ids[1].id }, data: { active: false } })
  await db.productVariant.updateMany({ where: { productId: ids[2].id }, data: { stock: 0 } })
  await db.productVariant.updateMany({ where: { productId: ids[3].id, priceMinor: 900n }, data: { compareAtMinor: 1100n } })
  for (const available of ['1', '']) {
    const input = { sort: 'cheap', available }
    const fast = await filter(input)
    const general = await filter({ ...input, q: search })
    for (const key of ['total', 'priceRange', 'priceBounds', 'priceSteps', 'toggles']) assert.deepEqual(fast[key], general[key], key)
    assert.deepEqual(fast.products.map(p => p.id), general.products.map(p => p.id))
  }
}

;(async()=>{
 brand=await db.productBrand.create({data:{name:'برند ساختگی آزمون',slug:stamp}})
 const allowed=await product('ارزان'),expensive=await product('گران',{price:20000,priceMinor:20000n}),physical=await product('فیزیکی',{kind:'PHYSICAL'}),sold=await product('ناموجود',{stock:0})
 const hidden=await product('مخفی',{audienceGroups:'["private-fixture"]'}),inactive=await product('غیرفعال',{active:false})
 const query=parseShopQuery({q:'حساب'}),publicListing=await shopListing(query)
 assert.equal(publicListing.priceCurrency,'IRT');assert(publicListing.brands.some(row=>row.slug===brand.slug))
 const options={currency:publicListing.priceCurrency,brands:publicListing.brands,facets:publicListing.specFacets}
 const intent=interpretStoreSearch('حساب دیجیتال زیر ۱۰ هزار تومان فقط موجود',options)
 const intended=applyStoreSearchIntent(query,intent,intent.filters.map(filter=>filter.id))
 assert.equal(intended.max,10000,'recognized price bound reaches the actual Store query')
 const actualQuery=parseShopQuery(Object.fromEntries(new URLSearchParams(shopQueryString(intended).slice(1))))
 const result=await shopListing(actualQuery)
 assert.deepEqual(result.products.map(row=>row.id),[allowed.id]);assert.equal(result.total,1)
 assert(!result.products.some(row=>[expensive.id,physical.id,sold.id,hidden.id,inactive.id].includes(row.id)))
 const noPrice=applyStoreSearchIntent(query,intent,intent.filters.filter(filter=>filter.id!=='maximum').map(filter=>filter.id))
 assert(noPrice.q.includes('زیر 10 هزار تومان'),'declined price is preserved as editable search text')
 const branded=interpretStoreSearch('حساب برند برند ساختگی آزمون',options)
 assert.deepEqual(applyStoreSearchIntent(query,branded,branded.filters.map(filter=>filter.id)).brands,[brand.slug])
 await product('ارزی',{currency:'USD',price:10,priceMinor:1000n})
 const mixed=await shopListing(query);assert.equal(mixed.priceCurrency,null,'mixed display amounts never establish an assumed price unit')
 assert(!interpretStoreSearch('حساب زیر ۱۰ هزار تومان',{...options,currency:mixed.priceCurrency}).filters.some(filter=>filter.id==='maximum'))
 assert.equal(await db.order.count({where:{productId:{in:products}}}),0,'search creates no order or financial side effect')
 await largeListing()
 console.log('PASS Store catalog beyond both old caps: older result, audience scope, brand counts, price bounds and stable pagination on 10,000 public products')
 console.log('PASS native Store search intent: real parsed URL/catalog filters, public and active scope, stock/type/price, actual brand IDs, declined text and mixed-currency refusal')
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
 try {
  await db.product.deleteMany({ where: { id: { in: products } } })
  if (largeCategory) {
   await db.product.deleteMany({ where: { categoryId: largeCategory.id } })
   await db.productCategory.delete({ where: { id: largeCategory.id } })
  }
  await db.productBrand.deleteMany({ where: { id: { in: [brand?.id, otherBrand?.id].filter(Boolean) } } })
  if (reviewer) await db.user.delete({ where: { id: reviewer.id } })
 } finally { await db.$disconnect() }
})
