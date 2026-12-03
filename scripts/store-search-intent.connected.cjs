const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL).pathname,/mobocom_pay_test_/);assert.notEqual(process.getuid?.(),0)
const db=new PrismaClient(),stamp='search-intent-'+randomUUID(),products=[];let brand
const load=require('./connected-source-loader.cjs')({
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 // Fix the viewer to public fixtures; the real catalog SQL still enforces this public clause.
 '@/modules/account/server/item-audience':{audienceClause:async()=>({audienceGroups:'',id:{in:products}})},
 '@/modules/settings/server':{readJsonSetting:async()=>null,createSectionSettingsHistory:()=>({})},
})
const {shopListing}=load('src/modules/store/server/catalog.ts'),{parseShopQuery,shopQueryString}=load('src/modules/store/domain/store.ts'),{interpretStoreSearch,applyStoreSearchIntent}=load('src/modules/store/domain/search-intent.ts')
async function product(name,patch={}){const row=await db.product.create({data:{name:'حساب '+name,slug:stamp+'-'+products.length,kind:'VIRTUAL',price:5000,priceMinor:5000n,currency:'IRT',stock:-1,active:true,approval:'APPROVED',brandId:brand.id,...patch}});products.push(row.id);return row}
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
 console.log('PASS native Store search intent: real parsed URL/catalog filters, public and active scope, stock/type/price, actual brand IDs, declined text and mixed-currency refusal')
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{try{await db.product.deleteMany({where:{id:{in:products}}});if(brand)await db.productBrand.deleteMany({where:{id:brand.id}})}finally{await db.$disconnect()}})
