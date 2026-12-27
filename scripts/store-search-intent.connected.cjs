const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0)
let statements = 0
const db=new PrismaClient({ log: [{ emit: 'event', level: 'query' }] }),stamp='search-intent-'+randomUUID(),products=[];let brand,largeCategory,otherBrand
db.$on('query', () => { statements++ })
const load=require('./connected-source-loader.cjs')({
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 // Fix the viewer to public fixtures; the real catalog SQL still enforces this public clause.
 '@/modules/account/server/item-audience':{audienceClause:async()=>({audienceGroups:'',...(largeCategory ? {categoryId:largeCategory.id} : {id:{in:products}})})},
 '@/modules/settings/server':{readJsonSetting:async()=>null,createSectionSettingsHistory:()=>({})},
})
const {shopListing}=load('src/modules/store/server/catalog.ts'),{parseShopQuery,shopQueryString}=load('src/modules/store/domain/store.ts'),{interpretStoreSearch,applyStoreSearchIntent}=load('src/modules/store/domain/search-intent.ts')
async function product(name,patch={}){const row=await db.product.create({data:{name:'حساب '+name,slug:stamp+'-'+products.length,kind:'VIRTUAL',price:5000,priceMinor:5000n,currency:'IRT',stock:-1,active:true,approval:'APPROVED',brandId:brand.id,...patch}});products.push(row.id);return row}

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
  assert.ok(statements < 35, 'simple listing should not issue a query per 500 products')
  assert.equal(cheapest.category.node.total, 10_000)
  assert.equal(cheapest.total, 10_000)
  assert.equal(cheapest.products[0].id, oldest.id, 'cheapest eligible product predates the former 2,000-row cap')
  assert.equal(cheapest.toggles.available, 10_000)
  assert.deepEqual(cheapest.priceBounds, { min: 500, max: 3000 })
  assert.equal(cheapest.capped, false)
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
  // Force the general evaluator. The same offer must win after trimming intermediate batches.
  await db.product.update({ where: { id: oldest.id }, data: { specifications: '{"test":"a"}' } })
  const complex = await filter({ sort: 'cheap', available: '1' })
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
  const variants = await filter({ brand: brand.slug, available: '1', sort: 'cheap' })
  assert.equal(variants.products[0].price, 750)
  assert.equal(variants.products[0].discount, 0)
  assert.equal(variants.toggles.discounted, 0)
  assert.equal(variants.products[0].saleEndsAt, null)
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
 } finally { await db.$disconnect() }
})
