const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
assert(/test|check/i.test(new URL(process.env.DATABASE_URL).pathname),'disposable database required')
const db=new PrismaClient(),stamp='searchcorrection'+Date.now(),ids=[],transposedRefs=[],off=new Set(),closed=new Set()
const load=require('./connected-source-loader.cjs')({
 '@/platform/database/prisma':{db},react:{...require('react'),cache:fn=>fn},
 '@/extensions/server/modules':{isModuleEnabled:async id=>!off.has(id),getModuleStates:async()=>Object.fromEntries([...off].map(id=>[id,false]))},
 '@/modules/site/server/maintenance':{closedSectionPlugins:async()=>closed},
 '@/modules/analytics/server/collect':{recordSearch:async()=>{}},
})
const search=load('src/modules/search/server/search.ts')
const hosting=load('src/modules/hosting/server/catalog.ts')
const { hostingSearchOffers }=load('src/modules/hosting/server/search-offers.ts')
const { saveForm, deleteForm } = load('src/modules/forms/server/service.ts')
const { createPage, updatePage } = load('src/modules/site/server/page-commands.ts')
const { searchPages } = load('src/modules/site/server/search-pages.ts')
let oldIndex
async function create(title){const row=await db.cinemaTitle.create({data:{slug:stamp+'-'+ids.length,title,status:'PUBLISHED',publishedAt:new Date(Date.now()-60000)}});ids.push(row.id);await search.reindexItem({type:'title',id:row.id});return row}
async function checkPersianTransposition() {
 const title = stamp + ' پرواز'
 const misspelled = stamp + ' پوراز'
 const publishedAt = new Date(Date.now() - 60000)
 await create(title)
 const game = await db.gameTitle.create({ data: { slug: stamp + '-game', title, status: 'PUBLISHED', publishedAt } })
 transposedRefs.push({ type: 'game', id: game.id })
 const post = await db.post.create({ data: { slug: stamp + '-post', title, content: '<p>متن آزمایشی</p>', status: 'PUBLISHED', publishedAt } })
 transposedRefs.push({ type: 'post', id: post.id })
 const product = await db.product.create({ data: { slug: stamp + '-product', name: title, price: 1000, priceMinor: 1000n, active: true, approval: 'APPROVED' } })
 transposedRefs.push({ type: 'product', id: product.id })
 for (const ref of transposedRefs) await search.reindexItem(ref)
 for (const type of ['title', 'game', 'post', 'product', 'all']) {
  assert.equal((await search.searchSite({ q: misspelled, type, log: false })).total, 0)
  assert.equal(await search.suggestSearchCorrection(misspelled, type), title, type)
 }
 const corrected = await search.searchSite({ q: title, log: false })
 assert.deepEqual(corrected.hits.map(hit => hit.type).sort(), ['game', 'post', 'product', 'title'])
 const unlisted = await db.hostingProduct.create({ data: {
  slug: stamp + '-unlisted', name: title, kind: 'VPS',
  prices: { create: { currency: 'IRT', cycle: 'HOURLY', amountMinor: 120n } },
 } })
 const slug = stamp + '-server'
 const offer = await hosting.saveHostingProduct({
  slug, name: title, kind: 'CLOUD_SERVER', prices: [{ cycle: 'HOURLY', amountMinor: '120' }],
 })
 transposedRefs.push({ type: 'hosting-plan', id: offer.id })
 assert.ok(!(await hosting.publicHostingCatalog('servers')).some(plan => plan.id === unlisted.id))
 assert.deepEqual((await hostingSearchOffers({ afterId: unlisted.id - 1, take: 1 })).map(plan => plan.id), [offer.id])
 const withHosting = await search.searchSite({ q: title, log: false })
 assert.deepEqual(withHosting.hits.map(hit => hit.type).sort(), ['game', 'hosting-plan', 'post', 'product', 'title'])
 const target = '/servers?plan=' + slug + '#plan-' + slug
 assert.equal(withHosting.hits.find(hit => hit.type === 'hosting-plan').url, target)
 assert.equal((await search.suggest(title, ['hosting-plan']))[0].url, target)
 assert.equal(await search.suggestSearchCorrection(misspelled, 'hosting-plan'), title)
 closed.add('hosting')
 try {
  assert.ok(!(await search.searchSite({ q: title, log: false })).counts['hosting-plan'])
  assert.deepEqual(await search.suggest(title, ['hosting-plan']), [])
 } finally { closed.clear() }
 off.add('hosting')
 try { assert.equal(await search.suggestSearchCorrection(misspelled, 'hosting-plan'), null) }
 finally { off.clear() }
 await db.hostingPrice.deleteMany({ where: { productId: offer.id } })
 assert.equal(await db.searchDocument.count({ where: { itemType: 'hosting-plan', itemId: offer.id } }), 1)
 assert.deepEqual(await search.suggest(title, ['hosting-plan']), [], 'a stale plan without a price cannot appear in search')
 assert.ok(await hosting.deleteHostingProduct(offer.id))
 assert.equal(await db.searchDocument.count({ where: { itemType: 'hosting-plan', itemId: offer.id } }), 0)
 await db.product.update({ where: { id: product.id }, data: { active: false } })
 assert.equal(await search.suggestSearchCorrection(misspelled, 'product'), null, 'a stale inactive offer cannot support a correction')
}
async function checkPagesAndForms() {
 const query = 'گزارش پرواز'
 const pageSlug = stamp + '-page'
 const formSlug = stamp + '-form'
 const actor = await db.user.create({ data: { email: stamp + '@example.invalid', passwordHash: 'synthetic fixture' } })
 try {
  const page = await createPage({}, { slug: pageSlug, title: query, content: '<p>چارتر</p><p>باربری</p>', status: 'PUBLISHED' }, actor)
  const formInput = { slug: formSlug, title: query, description: 'پرواز آموزشی', published: true,
   fields: [{ id: 'name', type: 'text', label: 'واژهداخلی' }], successText: 'پیامداخلی' }
  const form = await saveForm(formInput)
  for (const [type, url] of [['page', '/p/' + pageSlug], ['form', '/forms/' + formSlug]]) {
   const result = await search.searchSite({ q: query, type, log: false })
   assert.equal(result.total, 1)
   assert.equal(result.hits[0].url, url)
   assert.equal((await search.suggest(query, [type]))[0].url, url)
  }
  assert.deepEqual((await search.searchSite({ q: query, log: false })).counts, { page: 1, form: 1 })
  assert.equal((await search.searchSite({ q: 'چارتر باربری', type: 'page', log: false })).total, 1)
  for (const phrase of ['واژهداخلی', 'پیامداخلی']) assert.deepEqual(await search.suggest(phrase, ['form']), [])
  off.add('forms')
  try { assert.deepEqual(await search.suggest(query, ['form']), []) } finally { off.delete('forms') }
  await db.page.update({ where: { id: page.id }, data: { content: '<p>باربری</p>' } })
  assert.equal((await search.searchSite({ q: 'چارتر', type: 'page', log: false })).total, 0)
  assert.doesNotMatch((await search.searchSite({ q: 'باربری', type: 'page', log: false })).hits[0].snippet, /چارتر/)
  await db.siteForm.update({ where: { id: form.id }, data: { settings: '{"requireLogin":true}' } })
  assert.equal(await db.searchDocument.count({ where: { itemType: 'form', itemId: form.id } }), 1)
  assert.deepEqual(await search.suggest(query, ['form']), [])
  await saveForm({ ...formInput, id: form.id, settings: { requireLogin: true } })
  assert.equal(await db.searchDocument.count({ where: { itemType: 'form', itemId: form.id } }), 0)
  await saveForm({ ...formInput, id: form.id, title: 'ثبت درخواست تازه' })
  assert.equal((await search.suggest('درخواست تازه', ['form']))[0].url, '/forms/' + formSlug)
  await deleteForm(form.id)
  assert.equal(await db.searchDocument.count({ where: { itemType: 'form', itemId: form.id } }), 0)
  await updatePage(page.id, {}, { status: 'DRAFT' }, actor)
  assert.equal(await db.searchDocument.count({ where: { itemType: 'page', itemId: page.id } }), 0)
  assert.deepEqual((await searchPages({ ids: [page.id] })).cards, [])
 } finally {
  const pages = await db.page.findMany({ where: { slug: pageSlug }, select: { id: true } })
  const forms = await db.siteForm.findMany({ where: { slug: formSlug }, select: { id: true } })
  for (const [itemType, rows] of [['page', pages], ['form', forms]]) {
   await db.searchDocument.deleteMany({ where: { itemType, itemId: { in: rows.map(row => row.id) } } })
  }
  await db.page.deleteMany({ where: { slug: pageSlug } })
  await db.siteForm.deleteMany({ where: { slug: formSlug } })
  await db.user.delete({ where: { id: actor.id } })
 }
}
async function main(){
 oldIndex=await db.setting.findUnique({where:{key:'search.indexedAt'}});await db.setting.upsert({where:{key:'search.indexedAt'},create:{key:'search.indexedAt',value:new Date().toISOString()},update:{value:new Date().toISOString()}})
 const row=await create(stamp+' Nebula')
 assert.equal((await search.searchSite({q:stamp+' Nebulla',type:'title',log:false})).total,0)
 assert.equal(await search.suggestSearchCorrection(stamp+' Nebulla','title'),stamp+' nebula')
 assert.equal(await search.suggestSearchCorrection(stamp+' Nebulla','product'),null)
 await db.cinemaTitle.update({where:{id:row.id},data:{status:'DRAFT'}});assert.equal(await search.suggestSearchCorrection(stamp+' Nebulla','title'),null)
 await db.cinemaTitle.update({where:{id:row.id},data:{status:'PUBLISHED'}})
 closed.add('cinema');assert.equal(await search.suggestSearchCorrection(stamp+' Nebulla','title'),null);closed.clear()
 off.add('cinema');assert.equal(await search.suggestSearchCorrection(stamp+' Nebulla','title'),null);off.clear()
 off.add('search');assert.equal(await search.suggestSearchCorrection(stamp+' Nebulla','title'),null);off.clear()
 await create(stamp+' Nebulla');assert.equal((await search.searchSite({q:stamp+' Nebulla',type:'title',log:false})).total,1,'exact query owner unchanged')
 await create(stamp + ' Planet')
 assert.equal(await search.suggestSearchCorrection(stamp + ' plnaet', 'title'), stamp + ' planet')
 const movie = await create('داستان ماینکرافت')
 assert.equal((await search.searchSite({ q:'lhdk;vhtj', type:'title', log:false })).total,0)
 assert.equal(await search.suggestSearchCorrection('lhdk;vhtj','title'),'ماینکرافت')
 assert.equal(await search.suggestSearchCorrection('lhdk;vhtj','product'),null)
 closed.add('cinema');assert.equal(await search.suggestSearchCorrection('lhdk;vhtj','title'),null);closed.clear()
 await db.cinemaTitle.update({where:{id:movie.id},data:{access:'MEMBERS'}})
 assert.equal(await search.suggestSearchCorrection('lhdk;vhtj','title'),null,'member-only titles do not produce a keyboard correction')
 await db.cinemaTitle.update({where:{id:movie.id},data:{status:'DRAFT'}})
 assert.equal(await search.suggestSearchCorrection('lhdk;vhtj','title'),null,'stale index entries do not produce a correction')
 await checkPersianTransposition()
 await checkPagesAndForms()
 console.log('Persian search passed: spelling correction, published pages and forms, post-save indexing, current visibility, safe snippets and module disable')
}
main().finally(async()=>{
 const refs = [...ids.map(id => ({ type: 'title', id })), ...transposedRefs]
 if (refs.length) await db.searchDocument.deleteMany({ where: { OR: refs.map(({ type, id }) => ({ itemType: type, itemId: id })) } })
 await db.cinemaTitle.deleteMany({ where: { id: { in: ids } } })
 await db.gameTitle.deleteMany({ where: { slug: stamp + '-game' } })
 await db.post.deleteMany({ where: { slug: stamp + '-post' } })
 await db.product.deleteMany({ where: { slug: stamp + '-product' } })
 await db.hostingProduct.deleteMany({ where: { slug: { in: [stamp + '-server', stamp + '-unlisted'] } } })
 if (oldIndex) await db.setting.upsert({ where: { key: oldIndex.key }, create: { key: oldIndex.key, value: oldIndex.value }, update: { value: oldIndex.value } })
 else await db.setting.deleteMany({ where: { key: 'search.indexedAt' } })
 await db.$disconnect()
}).catch(e=>{console.error(e);process.exitCode=1})
