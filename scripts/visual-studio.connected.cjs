// Canonical owners on real PostgreSQL; only JWT transport, modules and the remote model are doubled.
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server')
assert(/test|check/i.test(new URL(process.env.DATABASE_URL).pathname),'disposable database required')
const db=new PrismaClient(),stamp='studio-'+Date.now().toString(36),started=new Date(),ids=[],templateIds=[]
let viewer,disabled=false,fault=false,modelCalls=0,modelText=''
const disabledModules=new Set()
const wrap=target=>new Proxy(target,{get(object,key){
  if(key==='$transaction')return(work,options)=>object.$transaction(tx=>work(wrap(tx)),options)
  if(key==='auditLog')return new Proxy(object[key],{get(model,method){if(method==='create')return args=>{if(fault==='expired')throw Object.assign(Error('private transaction detail'),{code:'P2028'});if(fault)throw Error('owned audit outage');return model.create(args)};return typeof model[method]==='function'?model[method].bind(model):model[method]}})
  return typeof object[key]==='function'?object[key].bind(object):object[key]
}})
class AiError extends Error{}
const load=require('./connected-source-loader.cjs')({
  '@/platform/database/prisma':{db:wrap(db)},'next-auth/jwt':{getToken:async()=>viewer?{uid:viewer.id,authAt:started.toISOString()}:null},
  '@/extensions/server/modules':{isModuleEnabled:async id=>!disabled&&!disabledModules.has(id),moduleGuard:async()=>disabled?new Response('{}',{status:404}):null,requireModule:async()=>{},getModuleSettings:async()=>({}),getModuleStates:async()=>({})},
  '@/platform/http/rate-limit':{rateLimitStrict:async()=>({ok:true})},
  '@/platform/observability/logger':{logEvent(){},requestIdFrom:()=>stamp},
  '@/modules/ai/server/admin-context':{withPersonalAi:async(_id,work,purpose)=>{assert.equal(purpose,'builder');return work()}},
  '@/modules/ai/server/client':{AiError,generate:async input=>{modelCalls++;assert.doesNotMatch(input.user,/passwordHash|DATABASE_URL/);return{text:modelText,model:'owned-studio-model'}}},
  react:{...require('react'),cache:fn=>fn},
})
const builder=load('src/modules/site/server/builder.ts'),domain=load('src/modules/site/domain/builder.ts'),themes=load('src/modules/site/server/theme-templates.ts'),surface=load('src/modules/site/server/builder-surfaces.ts')
const api=load('src/modules/site/server/http/admin/page-builder/route.ts'),themeApi=load('src/modules/site/server/http/theme/templates.ts'),aiApi=load('src/modules/site/server/http/builder/design.ts'),draftApi=load('src/modules/site/server/http/builder/draft.ts')
const request=(path,method='GET',body,origin=true)=>new NextRequest('http://site.invalid'+path,{method,headers:{host:'site.invalid',cookie:'owned-fixture=1',...(origin?{origin:'http://site.invalid'}:{}),'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})})
async function call(handler,method,path,body,origin=true){const response=await handler(request(path,method,body,origin));return{status:response.status,body:await response.json()}}
function doc(text){const d=domain.emptyDoc(),s=domain.createSection(1),w=domain.createWidget('heading');w.props.text=text;s.columns[0].widgets.push(w);d.sections.push(s);return d}
async function curatedFeeds(grid,cat,group) {
  const picker=load('src/modules/site/server/builder-entries.ts')
  for(const type of ['posts','products']){
    const journal=type==='posts'
    const queryOf=journal?grid.postQueryOf:grid.productQueryOf
    const key=journal?grid.postQueryKey:grid.productQueryKey
    const page=journal?grid.getPostPage:grid.getProductPage
    const list=journal?grid.getBuilderPosts:grid.getBuilderProducts
    const categoryId=journal?cat.id:group.id
    const source=await (journal?db.post:db.product).findMany({where:{categoryId},select:{id:true},orderBy:{id:'asc'}})
    const ids=source.map(row=>row.id)
    const pick=[9,2,0,3,7,1,8].map(i=>ids[i])
    const expected=[9,0,7,1,8].map(i=>ids[i])
    const query=(rows,entryMode='manual',props={},ctx={})=>queryOf({props:{
      entries:rows.join(','),entryMode,sort:'title',category:stamp,limit:'2',paginationStyle:'numbers',...props,
    }},ctx)
    const req={page:1,term:'',group:categoryId,facets:true}
    const selected=query(pick)
    assert.notEqual(key(selected),key(query([...pick].reverse())))
    assert.notEqual(key(selected),key(query(pick,'include')))
    const local=async q=>(await list(q)).map(row=>row.id)
    assert.deepEqual(await local(selected),expected.slice(0,2))
    assert.deepEqual(await local(query(pick,'include')), [ids[1],ids[0]])
    assert.deepEqual(await local(query(pick,'manual',{skip:'1'},journal?{currentPostId:ids[9]}:{currentProductId:ids[9]})),[ids[7],ids[1]])
    assert.deepEqual(await local(query([ids[2],ids[3],2147483647])),[])
    assert.deepEqual(await local(query(['@missing'],'exclude')),[])
    const numbered=await page(selected,{...req,page:3})
    assert.deepEqual([numbered.pages,numbered.more,numbered.rows.map(r=>r.id),numbered.groups.map(g=>g.id)],[3,false,[ids[8]],[categoryId]])
    const appended=await page(query(pick,'manual',{paginationStyle:'more'}),{...req,page:2})
    assert.deepEqual([appended.more,appended.rows.map(r=>r.id)],[true,expected.slice(0,4)])
    const search=await page(selected,{...req,term:'Zed'})
    assert.deepEqual([search.pages,search.rows.map(r=>r.id)],[2,[ids[9],ids[7]]])
    const omitted=await page(query(pick,'exclude'),req)
    assert(omitted.rows.length===2&&omitted.rows.every(r=>!pick.includes(r.id)))
    const get=(after='')=>picker.feedEntries(type,new URLSearchParams({q:stamp,after,selected:pick.join(',')}))
    const first=await get()
    assert.deepEqual(first.selected.map(row=>row.id),expected)
    assert.equal(first.entries.length,16)
    assert(first.next>0)
    const next=await get(String(first.next))
    assert.deepEqual(next.entries.map(row=>row.id),[ids[1],ids[0]])
    assert.equal(next.next,null)
    assert.deepEqual(await picker.feedEntries(type,new URLSearchParams({q:stamp+'%'})),{entries:[],selected:[],next:null})
  }
}

async function singlePreviewChecks(cat, group, grid) {
  const {singleSamples,singleRuleSamples}=load('src/modules/site/server/single-preview-samples.ts')
  const include=target=>({mode:'include',target}), exclude=target=>({mode:'exclude',target})
  const posts=(...conditions)=>singleSamples({type:'single-post',generation:1,conditions})
  const products=(...conditions)=>singleSamples({type:'single-product',conditions})
  const post=await db.post.findUniqueOrThrow({where:{slug:stamp+'-0'}})
  const product=await db.product.findUniqueOrThrow({where:{slug:stamp+'-0'}})
  const article='post-id:'+post.id, item='product-id:'+product.id
  const root=await db.postCategory.create({data:{name:stamp+' root',slug:stamp+'-root'}})
  const child=await db.postCategory.create({data:{name:stamp+' leaf',slug:stamp+'-leaf',parentId:root.id}})
  const setting=await db.setting.findUnique({where:{key:'storeEnabled'}})
  try {
    await db.setting.upsert({where:{key:'storeEnabled'},create:{key:'storeEnabled',value:'true'},update:{value:'true'}})
    await db.postCategoryAssignment.create({data:{postId:post.id,categoryId:child.id}})
    await curatedFeeds(grid,cat,group)
    const parent='post-category:'+root.id
    const {detailOptions,availableDetails}=load('src/modules/site/server/preview-samples.ts')
    const singles=(type,...conditions)=>({type,generation:1,conditions})
    const articleMeta=singles('single-post',include('posts'))
    const productMeta=singles('single-product',include('products'))
    for(const [meta,row,exact,groupRule] of [[articleMeta,post,article,parent],[productMeta,product,item,'product-category:'+group.id]]){
      const key='entry:'+row.id
      assert(!(await detailOptions(meta)).some(option=>option.key===key))
      assert.deepEqual((await detailOptions(meta,row.slug)).map(o=>o.key),[key])
      assert.deepEqual((await availableDetails(meta,{choice:key})).map(o=>o.id),[row.id])
      assert.deepEqual(await detailOptions(meta,row.slug+'%'),[])
      assert.deepEqual(await availableDetails(meta,{choice:'entry:0'}),[])
      const targeted=singles(meta.type,include(exact),include(groupRule),exclude(exact))
      assert.deepEqual(await availableDetails(targeted,{choice:key}),[])
      assert.deepEqual(await detailOptions(targeted,row.slug),[])
      const categoryOnly=singles(meta.type,include(groupRule))
      assert.deepEqual((await detailOptions(categoryOnly,row.slug)).map(o=>o.key),[key])
      assert.deepEqual(await availableDetails(singles(meta.type,include(exact),exclude(groupRule)),{choice:key}),[])
    }
    assert.equal((await detailOptions({type:'single-post',generation:1,conditions:[include(article)]}))[0].path,'/blog/'+post.slug)
    assert.equal((await detailOptions({type:'single-product',conditions:[include(item)]}))[0].path,'/products/'+product.slug)
    assert.deepEqual((await posts(include(parent))).map(row=>row.id),[post.id])
    assert.deepEqual(await posts(include(article),exclude(parent)),[])
    assert.deepEqual(await singleSamples({type:'single-post',conditions:[include(article)]}),[])
    assert.deepEqual((await products(include(item),exclude('product-category:'+group.id))),[])
    assert.deepEqual((await products(include(item),exclude('product-kind:'+product.kind))),[])
    assert.equal((await products(include('product-kind:PHYSICAL'),include('product-category:'+group.id))).length,16)
    for(const [get,id,category] of [[posts,article,'post-category:'+cat.id],[products,item,'product-category:'+group.id]]){
      const picks=await get(include(category),include(id))
      assert.equal(picks[0].slug,stamp+'-0','explicit item beyond the recent page')
      assert.equal(picks.length,17)
      assert.equal(new Set(picks.map(row=>row.id)).size,picks.length)
      assert.deepEqual(await get(include(id),exclude('all')),[])
    }
    for(const index of [2,3]){
      const slug=stamp+'-'+index
      const a=await db.post.findUniqueOrThrow({where:{slug}}),b=await db.product.findUniqueOrThrow({where:{slug}})
      assert.deepEqual(await posts(include('post-id:'+a.id)),[])
      assert.deepEqual(await products(include('product-id:'+b.id)),[])
    }
    await db.membershipRule.create({data:{ownerType:'cat:post',ownerId:root.id,minRank:1}})
    assert.deepEqual(await singleRuleSamples('single-post',{ids:[post.id]}),[])
    assert.deepEqual(await detailOptions(articleMeta,post.slug),[])
    assert.deepEqual(await availableDetails(articleMeta,{choice:'entry:'+post.id}),[])
    assert.deepEqual(await posts(include(article)),[])
    await db.membershipRule.deleteMany({where:{ownerType:'cat:post',ownerId:root.id}})
    await db.paidItem.create({data:{ownerType:'post',ownerId:post.id,priceMinor:100n}})
    assert.deepEqual(await singleRuleSamples('single-post',{query:post.slug}),[])
    assert.deepEqual(await detailOptions(articleMeta,post.slug),[])
    assert.deepEqual(await availableDetails(articleMeta,{choice:'entry:'+post.id}),[])
    assert.deepEqual(await posts(include(article)),[])
    await db.paidItem.deleteMany({where:{ownerType:'post',ownerId:post.id}})
    await db.post.update({where:{id:post.id},data:{publishedAt:new Date(Date.now()+3600000)}})
    assert.deepEqual(await posts(include(article)),[])
    await db.setting.update({where:{key:'storeEnabled'},data:{value:'false'}})
    assert.deepEqual(await availableDetails(productMeta,{choice:'entry:'+product.id}),[])
    assert.deepEqual(await products(include(item)),[])
    const off=await load('src/modules/site/server/builder-entries.ts').feedEntries('products',new URLSearchParams({selected:String(product.id)}))
    assert.deepEqual(off,{entries:[],selected:[],next:null})
  } finally {
    await db.membershipRule.deleteMany({where:{ownerType:'cat:post',ownerId:root.id}})
    await db.paidItem.deleteMany({where:{ownerType:'post',ownerId:post.id}})
    await db.postCategory.deleteMany({where:{id:{in:[child.id,root.id]}}})
    if(setting)await db.setting.update({where:{key:'storeEnabled'},data:{value:setting.value}})
    else await db.setting.deleteMany({where:{key:'storeEnabled'}})
  }
}

async function journalFacets(grid,cat,posts,query) {
  const owned=[]
  const make=async name=>{
    const category=await db.postCategory.create({data:{name,slug:stamp+'-'+name}})
    owned.push(category.id)
    return category.id
  }
  try {
    const x=await make('one'), y=await make('two'), secret=await make('private')
    const excluded = await db.post.findMany({where:{categoryId:cat.id,title:{in:['Hidden','Draft','Ordinary']}},select:{id:true}})
    const future=await db.post.create({data:{slug:stamp+'-future',categoryId:cat.id,featured:true,title:'Future',content:stamp,
      status:'PUBLISHED',publishedAt:new Date(Date.now()+3600000)}})
    await db.postCategoryAssignment.createMany({data:[
      ...[cat.id,x,y].map(categoryId=>({postId:posts[0].id,categoryId})),
      {postId:posts[1].id,categoryId:x},
      ...[...excluded,future].map(row=>({postId:row.id,categoryId:secret})),
    ]})
    const request={page:1,group:x,facets:true,term:''}
    const primary=await grid.getPostPage(query,request)
    assert.deepEqual(primary.rows,[])
    assert.deepEqual(primary.groups.map(g=>g.id),[cat.id])
    const selected=await grid.getPostPage({...query,facetMode:'assigned'},request)
    assert.deepEqual(selected.rows.map(r=>r.title),['A','B'])
    assert.deepEqual(new Set(selected.groups.map(g=>g.id)),new Set([cat.id,x,y]))
    const multi={...request,groups:[x,y]}
    const any=await grid.getPostPage({...query,facetMode:'any',limit:1},multi)
    assert.deepEqual(any.rows.map(row=>row.title),['A'])
    assert.equal(any.more,true)
    const rest=await grid.getPostPage({...query,facetMode:'any',limit:1},{...multi,page:2})
    assert.deepEqual(rest.rows.map(row=>row.title),['B'])
    const all={...query,facetMode:'all'}
    assert.deepEqual((await grid.getPostPage(all,multi)).rows.map(row=>row.title),['A'])
    assert.equal((await grid.getPostPage({...all,numbered:true,limit:1},multi)).pages,1)
    assert.equal((await grid.getPostPage({...all,numbered:true,limit:1,facetMode:'any'},multi)).pages,2)
    assert.deepEqual((await grid.getPostPage(all,{...multi,term:'B'})).rows,[])
    assert.deepEqual((await grid.getPostPage({...all,exclude:posts[0].id},multi)).rows,[])
    assert.deepEqual((await grid.getPostPage(all,{...request,group:secret})).rows,[])
    const local=await grid.getBuilderPosts(all)
    assert.deepEqual(local[0].groups.map(g=>g.id),[cat.id,x,y])
    assert.equal(posts[0].groups,undefined)
    assert.notEqual(grid.postQueryKey(query),grid.postQueryKey(all))
    const tagged=(tags,tagMode='any',ctx={})=>grid.postQueryOf({props:{
      category:cat.slug,limit:'12',sort:'title',featured:'only',filter:'both',facetMode:'assigned',tags,tagMode,
    }},ctx)
    const titles=async q=>(await grid.getBuilderPosts(q)).map(row=>row.title)
    const pair=[x,y].join(',')
    assert.deepEqual(await titles(tagged(pair)),['A','B'])
    assert.deepEqual(await titles(tagged(pair,'all')),['A'])
    assert.deepEqual((await titles(tagged(String(y),'exclude')))[0],'B')
    assert.deepEqual(await titles(tagged(String(secret))),[])
    const current={currentPostId:posts[0].id,currentPostTagIds:[x,y,x]}
    assert.deepEqual(await titles(tagged('@current','any',current)),['B'])
    assert.deepEqual(await titles(tagged('@current','all',current)),[])
    assert.deepEqual(await titles(tagged('@current','exclude')),[])
    assert.deepEqual(await titles(tagged('2147483647','exclude')),[])
    assert.deepEqual(await titles(tagged('1,broken','exclude')),[])
    assert.notEqual(grid.postQueryKey(tagged(pair)),grid.postQueryKey(tagged(pair,'all')))
    const scoped=await grid.getPostPage({...tagged(String(y),'exclude'),numbered:true,limit:1},request)
    assert.deepEqual([scoped.pages,scoped.rows[0].title,new Set(scoped.groups.map(g=>g.id))],[1,'B',new Set([cat.id,x])])
    const more=await grid.getPostPage({...tagged(pair),append:true,limit:1},{...request,page:2})
    assert.deepEqual(more.rows.map(row=>row.title),['A','B'])
    const many=[x,y,secret]
    while(many.length<10)many.push(await make('extra'+many.length))
    assert.deepEqual(await titles(tagged('@current','any',{currentPostTagIds:many})),['A','B'])
    assert.deepEqual(await titles(tagged('@current','all',{currentPostTagIds:many})),[])
  } finally {
    await db.postCategory.deleteMany({where:{id:{in:owned}}})
    await db.post.deleteMany({where:{categoryId:cat.id,slug:stamp+'-future'}})
  }
}

async function relatedFeeds(grid,cat,group) {
  const products=await db.product.findMany({where:{categoryId:group.id},orderBy:{id:'asc'},take:4})
  const articles=await db.post.findMany({where:{categoryId:cat.id},orderBy:{id:'asc'},take:4})
  const itemId=products[0].id
  await db.postItemLink.createMany({data:articles.map(({id},index)=>({
    postId:id,itemType:index===1?'game':'product',itemId,position:0,
  }))})
  const widget=relationship=>({props:{relationship,category:cat.slug,sort:'title',paginationStyle:'numbers'}})
  const mentions=grid.postQueryOf(widget('product'),{currentProductId:itemId})
  const request={page:1,facets:true,group:0,term:''}
  const page=await grid.getPostPage(mentions,request)
  assert.deepEqual([page.pages,page.rows.map(r=>r.id),page.groups.map(g=>g.id)],[1,[articles[0].id],[cat.id]])
  assert.deepEqual(await grid.getBuilderPosts(grid.postQueryOf(widget('product'),{})),[])
  const context={currentPostId:articles[0].id,currentPostItems:[
    {type:'game',id:itemId},...products.slice(0,1).concat(products.slice(2)).map(({id})=>({type:'product',id})),
  ]}
  const shared=grid.postQueryOf(widget('shared'),context)
  assert.deepEqual((await grid.getBuilderPosts(shared)).map(r=>r.id),[articles[1].id])
  assert.notEqual(grid.postQueryKey(mentions),grid.postQueryKey(shared))
  assert.deepEqual(await grid.getBuilderPosts(grid.postQueryOf(widget('shared'),{})),[])
  const linked=grid.productQueryOf(widget('article'),context)
  const empty=grid.productQueryOf(widget('article'),{})
  assert.notEqual(grid.productQueryKey(empty),grid.productQueryKey(grid.productQueryOf(widget('none'),{})))
  assert.deepEqual(await grid.getBuilderProducts(empty),[])
  assert.deepEqual((await grid.getBuilderProducts(linked)).map(r=>r.id),[itemId])
  const store=await grid.getProductPage(linked,request)
  assert.deepEqual([store.pages,store.rows.map(r=>r.id),store.groups.map(g=>g.id)],[1,[itemId],[group.id]])
  assert.deepEqual((await grid.getProductPage(linked,{...request,term:'A'})).rows,[])
  return linked
}

async function liveGrid() {
  const cat = await db.postCategory.create({ data:{ name:stamp,slug:stamp } })
  let group
  try {
    group = await db.productCategory.create({ data:{ name:stamp,slug:stamp } })
    for (const [index, title] of ['B','A','Hidden','Draft','Ordinary'].entries()) {
      const common = { slug:stamp+'-'+index, featured:index!==4, audienceGroups:index===2?'["scoped"]':'' }
      await db.post.create({ data:{ ...common, title, views: 10+index, categoryId:cat.id, status:index===3?'DRAFT':'PUBLISHED', publishedAt:new Date(Date.now()-10000), content:stamp } })
      await db.product.create({ data:{ ...common, name:title, categoryId:group.id, approval:'APPROVED', active:index!==3, price:1, priceMinor:100n, currency:'USD' } })
    }
    let storeEnabled = 'true'
    const counts=[]
    const measured=db.$extends({query:{
      $allModels:{async count({model,args,query}){
        counts.push({model,take:args.take})
        return query(args)
      }},
    }})
    const grid = require('./connected-source-loader.cjs')({
      '@/platform/database/prisma':{db:measured}, '@/modules/settings/server':{getSettings:async()=>({storeEnabled})},
    })('src/modules/site/server/builder-data.ts')
    const query = {category:stamp,limit:12,featured:true,sort:'title'}
    const posts = await grid.getBuilderPosts(query)
    assert.deepEqual(posts.map(row=>row.title), ['A','B'])
    assert.deepEqual((await grid.getBuilderPosts({...query,sort:'popular',skip:1})).map(row=>row.title),['B'])
    assert.deepEqual((await grid.getBuilderPosts({...query,exclude:posts[0].id})).map(row=>row.title),['B'])
    assert.deepEqual((await grid.getBuilderProducts(query)).map(row=>row.name),['A','B'])
    assert.deepEqual((await grid.getBuilderProducts({...query,sort:'newest',skip:1})).map(row=>row.name),['B'])
    const linkedProducts=await relatedFeeds(grid,cat,group)
    const rows = Array.from({length:15}, (_,i) => ({slug:stamp+'-page-'+i,featured:true}))
    const label = i => 'Zed ' + String(i).padStart(2,'0')
    await db.post.createMany({data:rows.map((entry,i)=>({...entry,title:label(i),categoryId:cat.id,status:'PUBLISHED',publishedAt:new Date(Date.now()-10000),content:stamp}))})
    await db.product.createMany({data:rows.map((entry,i)=>({...entry,name:label(i),categoryId:group.id,approval:'APPROVED',active:true,price:1,priceMinor:100n,currency:'USD'}))})
    for (const [load, field, categoryId] of [[grid.getPostPage,'title',cat.id],[grid.getProductPage,'name',group.id]]) {
      const first = {page:1,term:'',group:0,facets:true}
      const before=counts.length
      const top = await load(query, first)
      assert.equal(top.pages,undefined)
      const progressive={...query,append:true,limit:4,skip:1}
      const prefix=await load(progressive,{...first,page:2,group:categoryId})
      assert.deepEqual(prefix.rows.map(row=>row[field]),top.rows.slice(1,9).map(row=>row[field]))
      assert.equal(prefix.more,true)
      const final=await load({...progressive,skip:0},{...first,page:5})
      assert.deepEqual([final.rows.length,final.more,final.pages],[17,false,undefined])
      const search=await load({...progressive,exclude:top.rows[0].id,limit:2},{...first,group:categoryId,page:2,term:'Zed 1'})
      assert.deepEqual(search.rows.map(row=>row[field]),[11,12,13,14].map(label))
      assert.equal(search.more,false)
      assert.deepEqual((await load(progressive,{...first,page:10000})).rows,[])
      assert.deepEqual((await load(progressive,{...first,page:3,term:'Hidden'})).rows,[])
      assert.equal(counts.length,before,'append uses a lookahead instead of a count')
      const numbered={...query,numbered:true,limit:4,skip:1}
      assert.equal((await load(numbered)).pages,undefined)
      assert.equal(counts.length,before,'local and default navigation never count')
      const last=await load(numbered,{...first,page:4})
      assert.deepEqual(counts.slice(before),[{model:field==='title'?'Post':'Product',take:40001}])
      assert.deepEqual([last.pages,last.rows.length,last.more],[4,4,false])
      const partial=await load({...numbered,skip:0},{...first,page:5})
      assert.deepEqual([partial.pages,partial.rows.length,partial.more],[5,1,false])
      const beyond=await load(numbered,{...first,page:10000})
      assert.deepEqual([beyond.pages,beyond.rows,beyond.more],[4,[],false])
      const narrowed=await load({...numbered,exclude:top.rows[0].id,limit:2},{...first,group:categoryId,term:'Zed 1'})
      assert.deepEqual([narrowed.pages,narrowed.rows.map(row=>row[field]),narrowed.more],[2,[label(11),label(12)],true])
      const none=await load(numbered,{...first,term:'Hidden'})
      assert.deepEqual([none.pages,none.rows,none.more],[0,[],false])
      const removed=await load({...numbered,limit:1,exclude:top.rows[0].id},first)
      assert.equal(removed.pages,15)
      assert.equal((await load(numbered,{...first,group:2147483647})).pages,0)
      assert.equal(top.rows.length,12)
      assert.equal(top.more,true)
      assert.deepEqual(top.groups.map(item=>item.id),[categoryId])
      const end = await load(query,{...first,page:2,group:categoryId})
      assert.deepEqual(end.rows.map(row=>row[field]),[10,11,12,13,14].map(label))
      assert.equal(end.more,false)
      const found = await load(query,{...first,term:'zed 14'})
      assert.deepEqual(found.rows.map(row=>row[field]),[label(14)])
      const after = await load({...query,skip:1,exclude:top.rows[0].id},{...first,page:2})
      assert.deepEqual(after.rows.map(row=>row[field]),[12,13,14].map(label))
      for(const term of ['Hidden','Draft','Ordinary','%','_']) {
        const result = await load(query,{...first,term})
        assert.equal(result.failed,undefined)
        assert.deepEqual(result.rows,[])
      }
      assert.deepEqual((await load(query,{...first,group:2147483647})).rows,[])
    }
    const literal = '100%_off'
    await journalFacets(grid,cat,posts,query)
    await db.post.update({where:{slug:rows[0].slug},data:{title:literal}})
    await db.product.update({where:{slug:rows[0].slug},data:{name:literal}})
    for (const [load, field] of [[grid.getPostPage,'title'],[grid.getProductPage,'name']]) {
      for (const term of ['%','_']) {
        const exact = await load(query,{page:1,term,group:0,facets:false})
        assert.deepEqual(exact.rows.map(row=>row[field]), [literal])
      }
    }
    await singlePreviewChecks(cat,group,grid)
    // Cross a full set. The next address must continue the same order without dropping any records.
    const extra = Array.from({length:38}, (_,i) => ({slug:stamp+'-extra-'+i,featured:true}))
    await db.post.createMany({data:extra.map((entry,i)=>({...entry,title:label(i+15),categoryId:cat.id,status:'PUBLISHED',publishedAt:new Date(Date.now()-10000),content:stamp}))})
    await db.product.createMany({data:extra.map((entry,i)=>({...entry,name:label(i+15),categoryId:group.id,approval:'APPROVED',active:true,price:1,priceMinor:100n,currency:'USD'}))})
    for (const [load, field] of [[grid.getPostPage,'title'],[grid.getProductPage,'name']]) {
      const read=page=>load({...query,append:true},{page,group:0,facets:false,term:'Zed'})
      const full=await read(4)
      const tail=await read(5)
      assert.deepEqual([full.rows.length,full.more,tail.rows.length,tail.more],[48,true,4,false])
      assert.deepEqual(tail.rows.map(row=>row[field]),[49,50,51,52].map(label))
      assert.equal(new Set([...full.rows,...tail.rows].map(row=>row.id)).size,52)
    }
    storeEnabled='false'
    assert.deepEqual(await grid.getBuilderProducts(linkedProducts),[])
    const countBefore=counts.length
    assert.deepEqual((await grid.getProductPage({...query,append:true},{page:2,term:'',group:0,facets:false})).rows,[])
    assert.equal((await grid.getProductPage({...query,numbered:true},{page:1,term:'',group:0,facets:true})).pages,undefined)
    assert.equal(counts.length,countBefore)
    assert.deepEqual((await grid.getProductPage(query,{page:2,term:'',group:0,facets:true})).rows,[])
    assert.notEqual(grid.postQueryKey(query),grid.postQueryKey({...query,skip:1}))
    assert.notEqual(grid.productQueryKey(query),grid.productQueryKey({...query,featured:false}))
  } finally {
    await db.post.deleteMany({where:{categoryId:cat.id}})
    await db.postCategory.delete({where:{id:cat.id}})
    if(group) {
      await db.product.deleteMany({where:{categoryId:group.id}})
      await db.productCategory.delete({where:{id:group.id}})
    }
  }
}

async function verifyDesignImagePicks(editor, owner, pageId, file) {
  const fs=require('node:fs/promises'), path=require('node:path')
  const root=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'studio-images-'))
  const previous=process.env.DOWNLOADS_ROOT
  const key='uploads/general/2026-12/'+stamp+'.webp'
  const target='/files/'+key
  const transfer=load('src/app/api/admin/page-builder/route.ts').POST
  const send=(imageMappings,origin=true,destination=pageId)=>call(transfer,'POST','/api/admin/page-builder',
    {action:'import',pageId:destination,file:JSON.stringify(file),imageMappings},origin)
  let asset
  try {
    process.env.DOWNLOADS_ROOT=root
    await fs.mkdir(path.dirname(path.join(root,key)),{recursive:true})
    await fs.copyFile('public/images/network-earth.webp',path.join(root,key))
    asset=await load('src/modules/media/server/library').registerLocalAsset(target,owner.id)
    viewer=editor
    const embedded=domain.createWidget('text')
    embedded.props.html='<a href="/images/network-earth.webp"><img src="/images/network-earth.webp" alt="original" /></a>'
    const {withTabBlocks}=load('src/modules/site/domain/builder-tab-blocks.ts')
    const tabs=domain.createWidget('tabs')
    const picture=domain.createWidget('image')
    picture.id='local-image'
    picture.props.src=picture.props.href='/images/network-earth.webp'
    const panel=withTabBlocks({title:'Standalone',tabColumns:'2'},[
      {columnId:'panel-1',widget:picture},
      {columnId:'panel-2',widget:{...embedded,id:'local-text'}},
    ])
    tabs.props.items=JSON.stringify([panel])
    const canonical=domain.validateBuilderDoc({...domain.emptyDoc(),sections:[{...domain.createSection(),columns:[
      {id:'column',width:100,widgets:[tabs]},
    ]}]})
    file.sections[0].columns[0].widgets.push(canonical.sections[0].columns[0].widgets[0],embedded)
    const review=await send()
    assert.equal(review.status,200)
    const source=review.body.imageSources.findIndex(item=>item.url==='/images/network-earth.webp')
    assert(source>=0)
    assert.equal(review.body.imageSources[source].count,4)
    const pick={source,assetId:asset.id,revision:asset.revision}
    const verify=(changes={},origin=true)=>call(transfer,'POST','/api/admin/page-builder',
      {action:'canvas-image',pageId,assetId:asset.id,revision:asset.revision,...changes},origin)
    assert.deepEqual(await verify(),{status:200,body:{url:target}})
    assert.equal((await verify({},false)).status,403)
    assert.equal((await verify({pageId:'home'})).status,403)
    assert.equal((await verify({url:'/files/other.png'})).status,422)
    assert.equal((await verify({assetId:'connected:source'})).status,422)
    assert.equal((await verify({revision:asset.revision+1})).status,409)
    assert.equal((await send([pick],false)).status,403)
    assert.equal((await send([pick],true,'home')).status,403)
    assert.equal((await send([{...pick,url:'/files/other.png'}])).status,422)
    const stale=await send([{...pick,revision:asset.revision+1}])
    assert.equal(stale.status,409)
    assert.equal(stale.body.error,'changed-images')
    const applied=await send([pick])
    assert.equal(applied.status,200)
    const {exportDesignBundle}=load('src/modules/site/server/http/admin/page-builder/design-bundle')
    const {unpackDesign,matchBundleImages}=load('src/modules/site/domain/builder-design-bundle')
    const actor=user=>({id:user.id,authAt:started})
    const pack=user=>exportDesignBundle(actor(user),applied.body.fragment,applied.body.kind)
    assert.deepEqual((await pack(editor)).images,[],'a page editor cannot export another uploader’s originals')
    const bundle=await pack(owner)
    assert.equal(bundle.images.length,1,'repeated local assets travel once and unmanaged addresses stay references')
    assert.equal(bundle.images[0].url,target)
    const unpacked=unpackDesign(JSON.stringify(bundle))
    const imported=await call(transfer,'POST','/api/admin/page-builder',{action:'import',pageId,file:unpacked.raw})
    assert.equal(imported.status,200)
    const included=matchBundleImages(unpacked.images,imported.body.imageSources)
    assert.equal(included.size,1)
    assert.equal(imported.body.imageSources[[...included.keys()][0]].count,4)
    const {portableLibraryImages}=load('src/modules/media/server/library')
    const only=(urls,maxBytes=12000000)=>portableLibraryImages(actor(owner),urls,{maxImages:1,maxBytes})
    assert.deepEqual(await only(['https://invalid.test/x.png','/files/../private.png',target+'?foo=1','/api/admin/media']),[])
    await assert.rejects(only([target],1),error=>error.status===413)
    const slides=applied.body.fragment.sections[0].style.layers[0].slides
    assert.equal(applied.body.fragment.sections[0].columns[0].widgets.at(-1).props.html,
      '<a href="/images/network-earth.webp"><img src="'+target+'" alt="original" /></a>')
    assert.equal(slides[0].src,target)
    assert.equal(slides[1].src,'/images/nova/forum.webp')
    assert.deepEqual(await db.mediaAsset.findUnique({where:{id:asset.id}}),asset)
    await fs.unlink(path.join(root,key))
    assert.deepEqual((await pack(owner)).images,[])
    assert.equal((await send([pick])).status,409,'physical file is gone')
    assert.equal((await verify()).status,409,'canvas image file is gone')
    // A fresh destination has no source bytes. Only the exported payload and
    // the destination's own active catalog identifiers may reconstruct it.
    const destination=path.join(root,'destination')
    const localKey='uploads/general/2026-12/'+stamp+'-destination.webp'
    const url='/files/'+localKey
    const {encodeCoverImage}=load('src/modules/site/server/cover-store')
    const {registerLocalAsset}=load('src/modules/media/server/library')
    const [[index, image]]=included
    const {output}=await encodeCoverImage(Buffer.from(image.data,'base64'),{strict:true})
    let replacement
    try {
      process.env.DOWNLOADS_ROOT=destination
      await fs.mkdir(path.dirname(path.join(destination,localKey)),{recursive:true})
      await fs.writeFile(path.join(destination,localKey),output,{flag:'wx'})
      replacement=await registerLocalAsset(url,editor.id)
      assert.notEqual(replacement.id,asset.id)
      const insert=(assetId,revision)=>call(transfer,'POST','/api/admin/page-builder',{
        action:'import',pageId,file:unpacked.raw,imageMappings:[{source:index,assetId,revision}],
      })
      assert.equal((await insert(asset.id,asset.revision)).status,409)
      const moved=await insert(replacement.id,replacement.revision)
      assert.equal(moved.status,200)
      const section=moved.body.fragment.sections[0]
      assert.equal(section.style.layers[0].slides[0].src,url)
      const [photo,rich]=domain.tabBlocks(JSON.parse(section.columns[0].widgets.at(-2).props.items)[0])
      assert.equal(photo.widget.props.src,url)
      assert.equal(photo.widget.props.href,'/images/network-earth.webp')
      assert.equal(rich.widget.props.html,'<a href="/images/network-earth.webp"><img src="'+url+'" alt="original" /></a>')
      assert.equal(rich.columnId,'panel-2')
      assert.equal(section.columns[0].widgets.at(-1).props.html,
        '<a href="/images/network-earth.webp"><img src="'+url+'" alt="original" /></a>')
      console.log('Studio image bundle passed with source removed, separate storage and destination catalog identity')
    } finally {
      process.env.DOWNLOADS_ROOT=root
      if(replacement)await db.mediaAsset.deleteMany({where:{id:replacement.id,key:localKey,createdById:editor.id}})
    }
    await fs.copyFile('public/images/network-earth.webp',path.join(root,key))
    await db.mediaAsset.update({where:{id:asset.id},data:{archivedAt:new Date()}})
    assert.deepEqual((await pack(owner)).images,[])
    assert.equal((await send([pick])).status,409,'archived choice')
    assert.equal((await verify()).status,409,'archived canvas choice')
    await db.mediaAsset.update({where:{id:asset.id},data:{archivedAt:null,kind:'video'}})
    assert.equal((await send([pick])).status,409,'non-image choice')
    assert.equal((await verify()).status,409,'non-image canvas choice')
  } finally {
    viewer=owner
    if(previous===undefined)delete process.env.DOWNLOADS_ROOT
    else process.env.DOWNLOADS_ROOT=previous
    if(asset)await db.mediaAsset.deleteMany({where:{id:asset.id,key}})
    await fs.rm(root,{recursive:true,force:true})
  }
}

async function verifyStyleUsage(owner,editor,kit,styles,base,leaf) {
  const {styleListVersion}=load('src/modules/site/domain/builder-style-file')
  const path='/api/admin/builder/kit?styleUsage='+base.id
  const usage=(tail='')=>call(kit.GET,'GET',path+tail)
  viewer=editor
  assert.equal((await usage()).status,403)
  viewer=owner
  assert.equal((await usage('&after=../private')).status,400)
  assert.equal((await usage('&styleFile='+base.id)).status,400)
  const design=doc(stamp)
  const section=design.sections[0],column=section.columns[0]
  section.adv={linkedStyle:base.id}
  column.adv={linkedStyle:leaf.id}
  column.widgets[0].adv={linkedStyle:base.id,bg:'#aa1122'}
  const textOnly=doc(base.id)
  textOnly.sections[0].adv={linkedStyle:'preset_title'}
  const ids=Array.from({length:13},(_,i)=>stamp+'-usage-'+String(i).padStart(2,'0'))
  const items=[
    ...ids.map(id=>[builder.builderKey(id),design]),
    [builder.draftKey(stamp,owner.id),design],
    [builder.draftKey(stamp),design],
    [builder.builderKey('post-'+stamp),design],
    [builder.builderKey(stamp+'-text'),textOnly],
    [builder.builderKey(stamp+'-code'),{...design,mode:'code'}],
  ]
  const landing=await themes.createThemeTemplate({type:'page',name:stamp+'-journal',doc:design})
  templateIds.push(landing.id)
  await themes.updateThemeTemplate(landing.id,{status:'published',placement:{kind:'blog'}})
  const role=await db.role.findUniqueOrThrow({where:{id:editor.roleId}})
  await db.setting.createMany({data:items.map(([key,value])=>({key,value:JSON.stringify(value)}))})
  try {
    const res=await kit.GET(request(path))
    assert.equal(res.status,200)
    assert.match(res.headers.get('cache-control'),/private, no-store/)
    const first=(await res.json()).usage
    assert.equal(first.version,styleListVersion(styles))
    assert.equal(first.rows.length,12)
    assert.equal(first.next,first.rows.at(-1).pageId)
    const last=(await usage('&after='+first.next)).body.usage
    assert.equal(last.next,null)
    const all=[...first.rows,...last.rows]
    assert.deepEqual(all.map(row=>row.pageId).sort(),[...ids,'post-'+stamp,landing.id].sort())
    assert.equal(all.find(row=>row.pageId===landing.id).name,landing.name)
    assert.ok(all.every(row=>row.direct===2&&row.inherited===1))
    await db.role.update({where:{id:role.id},data:{permissions:'dashboard.view,cms.pages,settings.manage'}})
    viewer=editor
    const permitted=(await usage()).body.usage
    const tail=(await usage('&after='+permitted.next)).body.usage
    assert.deepEqual([...permitted.rows,...tail.rows].map(row=>row.pageId),ids,
      'section and active placement permissions filter both counts and pagination')
    assert.equal(tail.next,null)
    const childView=(await call(kit.GET,'GET','/api/admin/builder/kit?styleUsage='+leaf.id)).body.usage
    assert.ok(childView.rows.every(row=>row.direct===1&&row.inherited===0))
  } finally {
    viewer=owner
    await db.role.update({where:{id:role.id},data:{permissions:role.permissions}})
    await db.setting.deleteMany({where:{key:{in:items.map(([key])=>key)}}})
    await themes.deleteThemeTemplate(landing.id)
  }
}

async function verifyLinkedStyles(owner,editor) {
  const kit=load('src/modules/site/server/http/builder/kit.ts')
  const key='page.builder.kit.v1',path='/api/admin/builder/kit'
  const original=await db.setting.findUnique({where:{key}})
  const patch=(data,origin=true)=>call(kit.PATCH,'PATCH',path,data,origin)
  let historyType
  let queryHistory
  const extraHistories=[]
  const sample={action:'create',name:stamp,values:{bg:'#112233',customCss:'display:none',hiddenT:true,
    widthVisibility:{mode:'only',ranges:[{min:500,max:620}]}}}
  try {
    viewer=editor
    assert.equal((await call(kit.GET,'GET',path)).body.canManage,false)
    assert.equal((await patch(sample)).status,403)
    viewer=owner
    assert.equal((await patch(sample,false)).status,403)
    disabled=true
    assert.equal((await patch(sample)).status,404)
    disabled=false
    const created=await patch(sample)
    assert.equal(created.status,200)
    const {id,version,values}=created.body.style
    const {kitAppearance}=load('src/modules/site/domain/builder-kit-transfer')
    const originalAppearance=kitAppearance(created.body.kit)
    historyType='builder-style:'+id
    const { readFeedQuery }=load('src/modules/site/domain/builder.ts')
    const feed={kind:'query',action:'create',type:'posts',name:stamp,
      values:{...readFeedQuery('posts',{category:'@section',limit:'8',paging:'server',authors:'@current',authorMode:'exclude',tags:'@current',tagMode:'all',entries:'9,3,1',entryMode:'manual'},true),cardId:'unrelated'}}
    viewer=editor
    assert.equal((await patch(feed)).status,403)
    viewer=owner
    assert.equal((await patch(feed,false)).status,403)
    disabled=true
    assert.equal((await patch(feed)).status,404)
    disabled=false
    const made=await patch(feed)
    assert.equal(made.status,200)
    const query=made.body.query
    queryHistory='builder-query:'+query.id
    assert.equal(query.values.cardId,undefined)
    assert.equal(query.values.category,'@section')
    assert.deepEqual([query.values.entries,query.values.entryMode],['9,3,1','manual'])
    assert.deepEqual([query.values.tags,query.values.tagMode],['@current','all'])
    assert.deepEqual([query.values.authors,query.values.authorMode],['@current','exclude'])
    const {exportDesign}=load('src/modules/site/server/http/admin/page-builder/design-file')
    const journal=domain.createWidget('posts')
    journal.props={...journal.props,...query.values,queryId:query.id}
    const section=domain.createSection(1)
    section.columns[0].widgets=[journal]
    const exported=await exportDesign({...domain.emptyDoc(),sections:[section]},'widget')
    assert.equal(exported.version,3)
    assert.equal(JSON.stringify(exported).includes(query.id),false)
    const transfer=load('src/app/api/admin/page-builder/route.ts').POST
    const importQuery=(queryMappings,origin=true)=>call(transfer,'POST','/api/admin/page-builder',
      {action:'import',pageId:'home',file:JSON.stringify(exported),queryMappings},origin)
    const review=await importQuery()
    assert.equal(review.status,200)
    const choice=review.body.queryTargets.find(q=>q.id===query.id)
    const mappings=[{source:0,target:choice.id,revision:choice.revision}]
    assert.equal((await importQuery(mappings,false)).status,403)
    viewer=editor
    assert.equal((await importQuery(mappings)).status,403)
    viewer=owner
    disabledModules.add('journal')
    try { assert.equal((await importQuery(mappings)).body.error,'unavailable-queries') }
    finally { disabledModules.delete('journal') }
    const beforeMap=await db.setting.findUnique({where:{key}})
    const mapped=await importQuery(mappings)
    assert.equal(mapped.status,200)
    const props=mapped.body.fragment.sections[0].columns[0].widgets[0].props
    assert.equal(props.queryId,query.id)
    assert.deepEqual(readFeedQuery('posts',props,true),query.values)
    assert.deepEqual(await db.setting.findUnique({where:{key}}),beforeMap)
    assert.equal((await patch(feed)).status,409)
    const edit={...feed,action:'update',version:query.version,id:query.id}
    const raced=await Promise.all(['popular','oldest'].map(sort=>patch({...edit,values:{...feed.values,sort}})))
    assert.deepEqual(raced.map(r=>r.status).sort(),[200,409])
    const changed=raced.find(r=>r.status===200).body.query
    assert.equal(changed.version,2)
    const staleChoice=await importQuery(mappings)
    assert.equal(staleChoice.status,409)
    assert.equal(staleChoice.body.error,'changed-queries')
    const revisionsOfQuery=(tail='')=>call(kit.GET,'GET',path+'?queryHistory='+query.id+tail)
    const undoQuery={...edit,action:'revert',version:2,revision:1,values:changed.values}
    viewer=editor
    assert.equal((await revisionsOfQuery()).status,403)
    assert.equal((await revisionsOfQuery('&revision=1')).status,403)
    assert.equal((await patch(undoQuery)).status,403)
    assert.deepEqual((await call(kit.GET,'GET',path)).body.kit.queries.find(q=>q.id===query.id),changed)
    assert.equal((await patch({...edit,version:2})).status,403)
    viewer=owner
    fault=true
    await assert.rejects(patch({...edit,version:2,action:'archive'}),/owned audit outage/)
    fault=false
    assert.equal((await patch({...edit,version:2,action:'archive'})).body.query.archived,true)
    assert.equal((await patch({...undoQuery,version:3})).status,409)
    assert.equal((await patch({...edit,version:3,action:'rename'})).status,409)
    const restoredQuery=(await patch({...edit,version:3,action:'restore'})).body.query
    assert.equal(restoredQuery.version,4)
    assert.equal(await db.contentRevision.count({where:{entityType:queryHistory,entityId:1}}),4)
    const history=(tail='')=>call(kit.GET,'GET',path+'?styleHistory='+id+tail)
    viewer=editor
    assert.equal((await history()).status,403)
    assert.equal((await history('&revision=1')).status,403)
    assert.equal((await patch({action:'revert',id,version,revision:1})).status,403)
    viewer=owner
    assert.deepEqual(values,{bg:'#112233'})
    const update={...sample,id,version,action:'update'}
    const results=await Promise.all(['#445566','#abcdef'].map(bg=>patch({...update,values:{bg}})))
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
    const winner=results.find(r=>r.status===200).body.style
    assert.equal(winner.version,2)
    const base=kitAppearance((await call(kit.GET,'GET',path)).body.kit)
    assert.deepEqual(base,originalAppearance,'linked style and query edits keep the appearance baseline valid')
    const changeKit=(radius,expectedAppearance=JSON.stringify(base),origin=true)=>
      call(kit.PUT,'PUT',path,{kit:{...base,radius},expectedAppearance},origin)
    viewer=editor
    assert.equal((await changeKit('soft')).status,403)
    viewer=owner
    assert.equal((await changeKit('soft',JSON.stringify(base),false)).status,403)
    const radii=['round','soft','pill'].filter(value=>value!==base.radius).slice(0,2)
    assert.equal((await call(kit.PUT,'PUT',path,{kit:{radius:radii[0]}})).status,409)
    fault=true
    try { await assert.rejects(changeKit(radii[0]),/owned audit outage/) } finally { fault=false }
    assert.deepEqual(kitAppearance((await call(kit.GET,'GET',path)).body.kit),base)
    const concurrent=await Promise.all(radii.map(value=>changeKit(value)))
    assert.deepEqual(concurrent.map(item=>item.status).sort(),[200,409])
    const accepted=concurrent.find(item=>item.status===200).body.kit
    assert.equal((await changeKit(base.radius)).status,409)
    assert.deepEqual((await call(kit.GET,'GET',path)).body.kit,accepted)
    assert.deepEqual(accepted.queries.find(q=>q.id===query.id),restoredQuery)
    assert.deepEqual(accepted.styles.find(s=>s.id===id),winner)
    const widths={mobile:512,tablet:922}
    const appearance=kitAppearance(accepted), expectedAppearance=JSON.stringify(appearance)
    const withWidths=styleBreakpoints=>call(kit.PUT,'PUT',path,{expectedAppearance,kit:{...appearance,styleBreakpoints}})
    assert.equal((await withWidths({mobile:800,tablet:700})).status,400)
    viewer=editor
    assert.equal((await withWidths(widths)).status,403)
    viewer=owner
    const resized=await withWidths(widths)
    assert.equal(resized.status,200)
    assert.deepEqual(resized.body.kit.styleBreakpoints,widths)
    assert.equal((await withWidths({mobile:480,tablet:910})).status,409)
    assert.deepEqual((await call(kit.GET,'GET',path)).body.kit.styleBreakpoints,widths)
    const intervalAppearance=kitAppearance(resized.body.kit), intervals=[{name:'Phone compact',min:241,max:480},{name:'Phone wide',min:481,max:700}]
    const withIntervals=value=>call(kit.PUT,'PUT',path,{expectedAppearance:JSON.stringify(intervalAppearance),kit:{...intervalAppearance,intervals:value}})
    assert.equal((await withIntervals([{name:'Phone compact',min:240,max:480}])).status,400)
    viewer=editor
    assert.equal((await withIntervals(intervals)).status,403)
    viewer=owner
    const withSavedIntervals=await withIntervals(intervals)
    assert.equal(withSavedIntervals.status,200)
    assert.deepEqual(withSavedIntervals.body.kit.intervals,intervals)
    assert.deepEqual((await call(kit.GET,'GET',path)).body.kit.intervals,intervals)
    const palette=await call(kit.PUT,'PUT',path,{expectedAppearance:JSON.stringify(kitAppearance(withSavedIntervals.body.kit)),
      kit:{colors:[],styles:[],queries:[{...query,name:'injected'}]}})
    assert.equal(palette.status,200)
    assert.equal((await call(kit.GET,'GET',path)).body.kit.styleBreakpoints,undefined)
    assert.equal((await call(kit.GET,'GET',path)).body.kit.intervals,undefined)
    assert.deepEqual(palette.body.kit.queries.find(q=>q.id===query.id),restoredQuery)
    assert.deepEqual((await revisionsOfQuery()).body.history.map(row=>row.version),[4,3,2,1])
    assert.deepEqual((await revisionsOfQuery('&revision=1')).body.query,query)
    assert.equal((await revisionsOfQuery('&styleHistory='+id)).status,400)
    assert.equal((await patch({...undoQuery,version:4,revision:0})).status,404)
    assert.equal((await patch({...undoQuery,version:4,type:'products'})).status,404)
    const renamedQuery=(await patch({...edit,action:'rename',name:stamp+' new',version:4})).body.query
    assert.equal((await patch({...undoQuery,version:4})).status,409)
    const reverted=(await patch({...undoQuery,version:5})).body.query
    assert.deepEqual(reverted,{...renamedQuery,version:6,values:query.values})
    assert.equal((await revisionsOfQuery()).body.history[0].source,'restore')
    assert.deepEqual((await revisionsOfQuery('&revision=5')).body.query,renamedQuery)
    assert.deepEqual(palette.body.kit.styles.find(s=>s.id===id),winner)
    fault=true
    await assert.rejects(patch({action:'archive',id,version:2}),/owned audit outage/)
    fault=false
    const archived=await patch({action:'archive',id,version:2})
    assert.equal(archived.body.style.archived,true)
    assert.equal((await patch({action:'restore',id,version:3})).body.style.version,4)
    const renamed=await patch({action:'rename',name:'Renamed',id,version:4,values:{shadow:'lg'}})
    assert.equal(renamed.body.style.name,'Renamed')
    assert.deepEqual(renamed.body.style.values,winner.values)
    const versions=(await history()).body.history
    assert.deepEqual(versions.map(v=>v.version),[5,4,3,2,1],'rejected writes never persist a revision')
    assert.deepEqual(Object.keys(versions[0]).sort(),['at','source','version'])
    assert.deepEqual((await history('&revision=1')).body.style,created.body.style)
    const revert={action:'revert',id,version:5,revision:1,values:{shadow:'lg'},name:'ignored'}
    assert.equal((await patch({...revert,revision:55})).status,404)
    assert.equal((await patch({...revert,version:4})).status,409)
    const restored=await patch(revert)
    assert.equal(restored.status,200)
    assert.deepEqual(restored.body.style,{id,version:6,name:'Renamed',values})
    assert.equal((await history()).body.history[0].source,'restore')
    assert.deepEqual((await history('&revision=5')).body.style.values,winner.values)
    assert.deepEqual((await patch({...revert,version:6,revision:5})).body.style.values,winner.values)
    assert.equal((await call(kit.GET,'GET',path)).body.kit.styles.find(s=>s.id===id).archived,undefined)
    const child=await patch({action:'create',name:stamp+'-child',parentId:id,values:{...winner.values,fontSize:34}})
    assert.equal(child.status,200)
    extraHistories.push('builder-style:'+child.body.style.id)
    const filePath=path+'?styleFile='+child.body.style.id
    const {styleListVersion}=load('src/modules/site/domain/builder-style-file')
    const expectedStyles=styleListVersion(child.body.kit.styles)
    const {file}=(await call(kit.GET,'GET',filePath)).body
    assert.deepEqual(file.chain.map(row=>row.values),[winner.values,{fontSize:34}])
    const createFile={action:'import-style',expectedStyles,file}
    viewer=editor
    assert.equal((await call(kit.GET,'GET',filePath)).status,403)
    assert.equal((await patch(createFile)).status,403)
    viewer=owner
    assert.equal((await patch(createFile,false)).status,403)
    assert.equal((await patch(createFile)).status,409,'duplicate names')
    assert.equal((await patch({...createFile,file:{...file,chain:[{...file.chain[0],parentId:id}]}})).status,400)
    file.chain.forEach((row,i)=>{row.name=stamp+'-copy-'+i})
    const count=()=>db.contentRevision.count({where:{entityType:{startsWith:'builder-style:'}}})
    const beforeImport=await count()
    fault=true
    try { await assert.rejects(patch(createFile),/owned audit outage/) } finally { fault=false }
    assert.equal(await count(),beforeImport)
    assert.deepEqual((await call(kit.GET,'GET',path)).body.kit,child.body.kit)
    const copies=await Promise.all([patch(createFile),patch(createFile)])
    assert.deepEqual(copies.map(r=>r.status).sort(),[200,409])
    const copy=copies.find(r=>r.status===200).body
    const [baseCopy,leafCopy]=copy.kit.styles.slice(-2)
    extraHistories.push('builder-style:'+baseCopy.id,'builder-style:'+leafCopy.id)
    assert.deepEqual(copy.kit.styles.slice(0,-2),child.body.kit.styles)
    assert.deepEqual(copy.kit.queries,child.body.kit.queries)
    assert.deepEqual(copy.style,leafCopy)
    assert.equal(leafCopy.parentId,baseCopy.id)
    assert.equal(new Set([baseCopy.id,leafCopy.id,id,child.body.style.id]).size,4)
    assert.equal(await count(),beforeImport+2)
    const parentEdit=await patch({action:'update',id:baseCopy.id,name:baseCopy.name,version:1,values:{bg:'#778899'}})
    assert.deepEqual(parentEdit.body.kit.styles.at(-1).values,{fontSize:34,bg:'#778899'})
    assert.deepEqual(parentEdit.body.kit.styles.find(s=>s.id===child.body.style.id),child.body.style)
    await verifyStyleUsage(owner,editor,kit,parentEdit.body.kit.styles,baseCopy,leafCopy)
    const {restoredAppearance,styleReviewVersion}=load('src/modules/site/domain/builder-style-history')
    const switchParent=await patch({action:'update',id:leafCopy.id,name:leafCopy.name,version:1,
      parentId:id,values:{...winner.values,fontSize:51}})
    assert.equal(switchParent.status,200)
    const earlier=(await call(kit.GET,'GET',path+'?styleHistory='+leafCopy.id+'&revision=1')).body.style
    assert.equal(earlier.parentId,baseCopy.id)
    const reviewKit=switchParent.body.kit
    assert.deepEqual(restoredAppearance(reviewKit.styles,earlier).values,{...winner.values,fontSize:34})
    const restoreChild={action:'revert',id:leafCopy.id,version:2,revision:1,expectedReview:styleReviewVersion(reviewKit,leafCopy.id)}
    const editedParent=await patch({action:'update',id,version:7,name:'Renamed',values:{bg:'#122233',fontSizeM:17}})
    assert.equal(editedParent.status,200)
    const revisionCount=await count()
    assert.equal((await patch(restoreChild)).status,409,'changed parent invalidates a child review even if the child version stays fixed')
    assert.equal(await count(),revisionCount)
    const latest=editedParent.body.kit
    const applied=await patch({...restoreChild,expectedReview:styleReviewVersion(latest,leafCopy.id)})
    assert.equal(applied.status,200)
    assert.deepEqual(applied.body.style.values,restoredAppearance(latest.styles,earlier).values)
    assert.deepEqual(applied.body.style.values,{bg:'#122233',fontSize:34,fontSizeM:17})
    assert.equal(applied.body.style.parentId,id)
  } finally {
    fault=false;disabled=false;viewer=owner
    if(extraHistories.length) await db.contentRevision.deleteMany({where:{entityType:{in:extraHistories},entityId:1}})
    if(historyType) await db.contentRevision.deleteMany({where:{entityType:historyType,entityId:1}})
    if(queryHistory) await db.contentRevision.deleteMany({where:{entityType:queryHistory,entityId:1}})
    if(original) await db.setting.update({where:{key},data:{value:original.value}})
    else await db.setting.deleteMany({where:{key}})
  }
}

async function journalAuthors(owner,editor){
  const templates=load('src/modules/site/server/http/builder/templates.ts')
  const grid=load('src/modules/site/server/builder-data.ts')
  const find=(pageId='blog',selected='',q=stamp)=>call(templates.GET,'GET',
    '/api/admin/builder/templates?'+new URLSearchParams({pageId,options:'journal-authors',q,selected}))
  const choose=(selected='',type='posts')=>call(templates.GET,'GET',
    '/api/admin/builder/templates?'+new URLSearchParams({pageId:'blog',options:'feed-entries',type,q:stamp,selected}))
  const writers=[]
  const category=await db.postCategory.create({data:{name:stamp,slug:stamp+'-byline'}})
  let paid,restricted
  try{
    viewer=editor
    assert.equal((await find()).status,403)
    assert.equal((await choose()).status,403)
    assert.equal((await choose('','media')).status,403)
    viewer=owner
    disabled=true
    assert.equal((await find()).status,404)
    assert.equal((await choose()).status,404)
    assert.equal((await choose('','media')).status,404)
    assert.deepEqual((await load('src/modules/site/server/builder-authors.ts').journalAuthors(new URLSearchParams())).authors,[])
    disabled=false
    for(let i=0;i<8;i++){
      const user=await db.user.create({data:{email:stamp+'-writer-'+i+'@example.invalid',name:stamp+' Writer',passwordHash:'unused'}})
      writers.push(user.id)
      ids.push(user.id)
    }
    const rows=[]
    for(const [i,authorId] of [...writers,null,writers[0]].entries()){
      rows.push(await db.post.create({data:{slug:stamp+'-article-'+i,title:'Story '+i,content:stamp,
        authorId,categoryId:category.id,status:i===2?'DRAFT':'PUBLISHED',access:i===3?'MEMBERS':'PUBLIC',
        audienceGroups:i===4?'["scoped"]':'',publishedAt:new Date(Date.now()+(i===5?3600000:-10000))}}))
    }
    paid=rows[6].id
    restricted=rows[7].id
    await db.paidItem.create({data:{ownerType:'post',ownerId:paid,priceMinor:100n}})
    await db.membershipRule.create({data:{ownerType:'post',ownerId:restricted,minRank:1}})
    const entries=rows.map(row=>row.id).reverse().join(',')
    const directory=await choose(entries)
    assert.equal(directory.status,200)
    const publicChoices=[9,8,1,0].map(i=>({id:rows[i].id,title:rows[i].title}))
    assert.deepEqual(directory.body,{entries:publicChoices,selected:publicChoices,next:null})
    assert.equal((await choose(entries,'unsupported')).status,400)
    const curated=grid.postQueryOf({props:{entries,entryMode:'manual',limit:'12'}},{})
    assert.deepEqual((await grid.getBuilderPosts(curated)).map(row=>row.id),publicChoices.map(row=>row.id))
    const found=await find('blog',[writers[1],writers[2],writers[4],writers[6],writers[7]].join(','))
    assert.equal(found.status,200)
    assert.deepEqual(found.body.authors,writers.slice(0,2).map(id=>({id,name:stamp+' Writer'})))
    assert.deepEqual(found.body.selected,[found.body.authors[1]])
    assert.deepEqual((await find('blog',String(writers[0]),stamp+'%')).body,{authors:[],selected:[found.body.authors[0]],next:null})
    const by=(authors,authorMode='include',context={})=>grid.postQueryOf({props:{authors,authorMode,sort:'title',limit:'12',category:category.slug}},context)
    const active={currentPostId:rows[0].id,currentPostAuthorId:writers[0]}
    const selection=by(writers.slice(0,2).join(','))
    const different=by(String(writers[1]))
    assert.notEqual(grid.postQueryKey(selection),grid.postQueryKey(different))
    assert.notEqual(grid.postQueryKey(selection),grid.postQueryKey({...selection,byline:{...selection.byline,exclude:true}}))
    const local=async q=>(await grid.getBuilderPosts(q)).map(row=>row.id)
    assert.deepEqual(await local(selection),[rows[0].id,rows[1].id,rows[9].id])
    assert.deepEqual(await local(by('@current','include',active)),[rows[9].id])
    assert.deepEqual(await local(by('@current','exclude')),[])
    assert.deepEqual(await local(by('invalid')),[])
    assert.deepEqual(await local(by(writers.slice(2,6).filter(id=>id!==writers[3]).join(','))),[])
    const request={page:1,term:'Story',facets:true,group:category.id}
    const page=await grid.getPostPage({...selection,limit:2,numbered:true},request)
    assert.deepEqual([page.pages,page.rows.length,page.more,page.groups.map(g=>g.id)],[2,2,true,[category.id]])
    assert(!Object.hasOwn(page.rows[0],'authorId'))
    const rest=await grid.getPostPage({...selection,limit:2,append:true},{...request,page:2})
    assert.deepEqual(rest.rows.map(row=>row.id),await local(selection))
    const others=await grid.getPostPage(by('@current','exclude',active),request)
    assert(others.rows.some(r=>r.id===rows[8].id)&&!others.rows.some(r=>r.id===rows[9].id))
    assert.deepEqual((await grid.getPostPage(by('2147483647'),request)).groups,[])
    // Legacy rows with a nullable primary category may have only secondary tags or no tags at all.
    await db.post.updateMany({where:{id:{in:[rows[0].id,rows[1].id]}},data:{categoryId:null}})
    await db.postCategoryAssignment.create({data:{postId:rows[1].id,categoryId:category.id}})
    const filtered=tagMode=>grid.postQueryOf({props:{authors:writers.slice(0,2).join(','),tags:String(category.id),tagMode,sort:'title'}},{})
    assert.deepEqual(await local(filtered('exclude')),[rows[0].id])
    assert.deepEqual(await local(filtered('any')),[rows[1].id,rows[9].id])
  }finally{
    disabled=false
    viewer=owner
    if(paid)await db.paidItem.deleteMany({where:{ownerType:'post',ownerId:paid}})
    if(restricted)await db.membershipRule.deleteMany({where:{ownerType:'post',ownerId:restricted}})
    await db.post.deleteMany({where:{slug:{startsWith:stamp+'-article-'}}})
    await db.postCategory.delete({where:{id:category.id}})
  }
}

async function main(){
  await liveGrid()
  const owner=await db.user.create({data:{email:stamp+'@invalid.test',name:'Owned designer',role:'ADMIN',passwordHash:'unused'}});ids.push(owner.id);viewer=owner
  const role=await db.role.create({data:{name:stamp,nameFa:'pages only',permissions:'dashboard.view,cms.pages'}})
  const editor=await db.user.create({data:{email:stamp+'-editor@invalid.test',role:'ADMIN',roleId:role.id,passwordHash:'unused'}});ids.push(editor.id)
  await journalAuthors(owner,editor)
  await verifyLinkedStyles(owner,editor)
  const path='/api/admin/page-builder',pageId=stamp,d1=doc('first'),d2=doc('second'),d3=doc('newer draft')
  const nested = d1.sections[0].columns[0]
  d1.sections[0].style.edges={top:{shape:'wave',color:'kit:c3',height:80,mobile:22,flip:true,width:177,mobileWidth:218},bottom:{shape:'arch',color:'#ffeeaa',height:64,mobile:0,flip:false}}
  d1.sections[0].style.layers=[
    {id:'film',kind:'video',src:'/images/prompts/orbit.webm',poster:'/images/prompts/orbit.webp',device:'all',opacity:80,blend:'normal',fit:'cover',x:20,y:60,autoplay:false,loop:true,start:1,end:4,stillOnPhone:true},
    {id:'wash',kind:'solid',bg:'kit:c2',device:'wide',opacity:30,hover:50,blend:'screen',
      mask:{shape:'arch',fit:'contain',size:65,x:50,y:50,repeat:'no-repeat',inverse:true,phone:'off'}},
    {id:'pattern',kind:'image',src:'/images/nova/forum.webp',pattern:{repeat:'repeat-x',width:160,phoneWidth:96},x:30,y:80,device:'all',opacity:70,blend:'overlay',fit:'contain'},
    {id:'picture',kind:'image',src:'/images/network-earth.webp',phone:{x:90,y:45,src:'/images/nova/ridge.webp'},x:70,y:50,device:'all',opacity:100,blend:'normal',fit:'cover'},
  ]
  nested.containers = [{id:'outer',name:'Outer',layout:{dir:'grid',tracks:{desktop:4,tablet:2,mobile:1},breakpoints:{basis:'container',mobile:414,tablet:840}}},{id:'inner',parentId:'outer'}]
  nested.widgets[0].containerId='inner'
  nested.widgets[0].props.textSource='director'
  nested.widgets[0].display={entry:{field:'director',test:'present'}}
  nested.widgets[0].span={desktop:2,tablet:1,mobile:1,rows:1}
  nested.adv={styleBreakpoints:{mobile:480,tablet:880},gapT:0,gapM:11,bg:'#112233',bg2:'kit:c2',bgAngle:26,gradient:{kind:'conic',x:75,y:35,stops:[{at:40,color:'kit:c3'},{at:80,color:'#33445588'}]}}
  const { transformMotionPath } = load('src/modules/site/domain/builder-motion-path')
  const { path: motionPath } = transformMotionPath({ trigger:'view', points:[[-120,0],[-100,-80],[-80,-80]],
    segments:[[[-60,0],[-40,80],[-20,80]]],duration:1200,delay:300,range:[10,90] }, 'reverse')
  nested.widgets[0].adv={styleBreakpoints:{mobile:500,tablet:800},widthT:84,fontSizeM:17,motionPath,motion:'up',parallax:15,loop:'float',timing:{timeline:'linked',sourceSection:'other-section',trigger:'load',duration:850,axis:'x',depth:[5,85],iterations:3,breakpoints:{mobile:560,tablet:900},disabled:['mobile']}}
  d1.sections[0].adv={styleRanges:[{min:1250,max:1630,minHeight:460}]}
  nested.adv.styleRanges=[{min:640,max:670,gap:0}]
  nested.widgets[0].adv.styleRanges=[{min:360,max:411,fontSize:19},{min:1190,max:1380,width:72,align:'center'}]
  const map = domain.createWidget('hotspots')
  map.props = {src:'/images/network-earth.webp',alt:'Earth',items:JSON.stringify([{x:'25.5',y:'۷۵',title:'جهان',textEn:'Atlas',href:'/journal',titleSource:'productSpec',titleSpecKey:'screen_size',marker:'icon',icon:'star',detail:'right'}])}
  // Keep the later AI fixture restricted to proposal-safe widgets.
  const withMap=structuredClone(d1)
  const gallery = domain.createWidget('filter-gallery')
  gallery.style.mask={shape:'brush',fit:'contain',size:80,x:20,y:50,repeat:'no-repeat',phone:'off'}
  gallery.style.maskPattern='mirror-x'
  gallery.props = {columns:'4',compact:'3',narrow:'2',galleryGap:'0',swipe:'off',thumbnails:'on',
    shape:'square',items:JSON.stringify([{src:'/images/network-earth.webp',alt:'Earth',maskUse:'off',photoFocus:'right top'}])}
  withMap.sections[0].columns[0].widgets.push(map,gallery)
  const initial=await call(api.GET,'GET',path+'?pageId='+pageId)
  let saved=await call(api.PUT,'PUT',path,{pageId,doc:withMap,expectedRevision:initial.body.revision});assert.equal(saved.status,200)
  assert.equal(saved.body.revision,(await builder.readBuilderState(pageId)).revision)
  const section = (await builder.readBuilderState(pageId)).doc.sections[0]
  assert.deepEqual(section.adv,d1.sections[0].adv)
  const stored = section.columns[0]
  assert.equal(stored.containers[0].layout.tracks.desktop,4)
  assert.deepEqual(stored.containers[0].layout.breakpoints,nested.containers[0].layout.breakpoints)
  assert.equal(stored.widgets[0].containerId,'inner')
  assert.equal(stored.widgets[0].props.textSource,'director')
  assert.deepEqual(stored.widgets[0].display,nested.widgets[0].display)
  assert.deepEqual(stored.adv,nested.adv)
  assert.equal(stored.widgets[0].props.text,'first')
  assert.deepEqual(stored.widgets[0].adv,nested.widgets[0].adv)
  assert.deepEqual(stored.widgets[1].props,map.props)
  assert.deepEqual(stored.widgets[2].props,gallery.props)
  assert.deepEqual(stored.widgets[2].style.mask,gallery.style.mask)
  assert.equal(stored.widgets[2].style.maskPattern,'mirror-x')
  assert.deepEqual(JSON.parse(stored.widgets[2].props.items), JSON.parse(gallery.props.items))
  assert.equal(stored.containers[1].parentId,'outer')
  viewer=editor
  const injected=structuredClone(d1)
  const code=domain.createWidget('html')
  code.containerId='inner'
  code.props={advanced:'1',js:'window.unsafe = true'}
  injected.sections[0].columns[0].widgets.push(code)
  assert.equal((await call(draftApi.PUT,'PUT','/api/admin/builder/draft',{pageId,doc:injected})).status,403)
  assert.equal((await call(api.PUT,'PUT',path,{pageId,doc:injected,expectedRevision:saved.body.revision})).status,403)
  assert.equal((await builder.readBuilderState(pageId)).revision,saved.body.revision)
  viewer=owner
  const stale=await call(api.PUT,'PUT',path,{pageId,doc:d2,expectedRevision:initial.body.revision});assert.equal(stale.status,409)
  const concurrent=await Promise.all([d2,doc('competing')].map(doc=>call(api.PUT,'PUT',path,{pageId,doc,expectedRevision:saved.body.revision})))
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409],'one exact-revision claim wins')
  const before=await builder.readBuilderState(pageId),count=await db.contentRevision.count({where:{entityType:builder.builderHistoryType(pageId)}})
  fault=true;await assert.rejects(()=>call(api.PUT,'PUT',path,{pageId,doc:d3,expectedRevision:before.revision}),/owned audit outage/);fault=false
  assert.equal((await builder.readBuilderState(pageId)).revision,before.revision);assert.equal(await db.contentRevision.count({where:{entityType:builder.builderHistoryType(pageId)}}),count)
  await builder.saveBuilderDraft(pageId,d3);await builder.clearBuilderDraft(pageId,d2);assert.equal((await builder.getBuilderDraft(pageId)).present,true,'a newer draft survives another save')
  await builder.clearBuilderDraft(pageId,d3);assert.equal((await builder.getBuilderDraft(pageId)).present,false)
  const draftPath='/api/admin/builder/draft',read=async()=> (await call(api.GET,'GET',path+'?pageId='+pageId)).body
  const preview=load('src/modules/site/server/builder-preview-admin.ts')
  const historical=(side,v,base=before.revision,draftVersion=undefined)=>
    preview.resolveComparisonDoc(pageId,owner.id,side,base,draftVersion,v)
  assert.deepEqual((await historical('saved','1')).doc,before.doc)
  assert.deepEqual((await historical('draft','1')).doc.sections[0].columns[0],stored)
  for (const v of ['0','01','-1','1.5','1e0','2147483648',['1'],'999999'])
    assert.equal(await historical('draft',v),null)
  assert.equal(await historical('draft','1',saved.body.revision),null)
  assert.equal(await historical('saved','1',before.revision,'mixed'),null)
  assert.throws(()=>builder.builderVersionDoc({configurationDocument:'{}'}),/قابل خواندن نیست/)
  const own=await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:d3,baseRevision:before.revision,draftVersion:'',editorId:editor.id})
  assert.equal(own.status,200)
  const compare=(side,id=owner.id,revision=before.revision,version=own.body.version)=>
    preview.resolveComparisonDoc(pageId,id,side,revision,version)
  assert.deepEqual((await compare('saved')).doc,before.doc)
  assert.deepEqual((await compare('draft')).doc,(await builder.getBuilderDraft(pageId,owner.id)).doc)
  assert.equal(await compare('other'),null)
  assert.equal(await compare('draft',editor.id),null)
  assert.equal(await compare('saved',owner.id,before.revision,'wrong'),null)
  viewer=editor
  assert.equal((await read()).draft,null,'caller cannot select another editor via request body')
  const blank=await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:domain.emptyDoc(),draftVersion:''})
  assert.equal(blank.status,200)
  assert.equal((await read()).draft.doc.sections.length,0,'intentionally empty design is a draft')
  const privatePreview=await preview.resolvePreviewSnapshot(pageId,editor.id)
  assert.equal(privatePreview.doc.sections.length,0)
  assert.equal(privatePreview.version,blank.body.version)
  const publicPreview=await preview.resolvePreviewSnapshot(pageId,editor.id,true)
  assert.equal(publicPreview.revision,before.revision)
  assert.equal(publicPreview.version,'')
  assert.equal((await preview.resolvePreviewDoc(pageId,owner.id)).sections[0].columns[0].widgets[0].props.text,'newer draft')
  const badLayer=structuredClone(d1)
  badLayer.sections[0].style.layers[0].blend='invalid'
  assert.equal((await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:badLayer,draftVersion:blank.body.version})).status,400)
  assert.equal((await call(api.PUT,'PUT',path,{pageId,doc:badLayer,expectedRevision:before.revision})).status,400)
  assert.equal((await read()).revision,before.revision)
  const update=await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:d1,draftVersion:blank.body.version})
  assert.equal(update.status,200)
  assert.equal((await call(draftApi.DELETE,'DELETE',draftPath+'?pageId='+pageId+'&draftVersion='+blank.body.version)).status,409)
  assert.equal((await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:d2,draftVersion:blank.body.version})).status,409)
  assert.equal((await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:d2})).status,409)
  assert.equal((await call(draftApi.DELETE,'DELETE',draftPath+'?pageId='+pageId)).status,409)
  assert.equal((await read()).draft.version,update.body.version)
  const otherTab=await call(api.PUT,'PUT',path,{pageId,doc:d2,expectedRevision:before.revision,draftVersion:blank.body.version})
  assert.equal(otherTab.status,200);assert.equal(otherTab.body.cleared,false)
  if(otherTab.body.revision!==before.revision){
    assert.equal(await compare('saved'),null)
    assert.equal(await compare('draft',owner.id,otherTab.body.revision),null)
  }
  assert.equal((await preview.resolvePreviewDoc(pageId,editor.id,true)).sections[0].columns[0].widgets[0].props.text,'second')
  assert.equal((await read()).draft.version,update.body.version)
  // Fail after the document claim, revision and conditional draft cleanup.
  const retryBody={pageId,doc:d1,expectedRevision:otherTab.body.revision,draftVersion:update.body.version}
  const checkpoint=async()=>({
    state:await read(),
    revisions:await db.contentRevision.count({where:{entityType:builder.builderHistoryType(pageId)}}),
    audits:await db.auditLog.count({where:{actorUserId:editor.id,action:'page.builder.update',targetId:pageId}}),
  })
  const pending=await checkpoint()
  fault='expired'
  const interrupted=await call(api.PUT,'PUT',path,retryBody)
  fault=false
  assert.equal(interrupted.status,503)
  assert.equal(interrupted.body.code,'BUILDER_SAVE_INTERRUPTED')
  assert.doesNotMatch(JSON.stringify(interrupted.body),/private transaction detail|P2028/)
  assert.deepEqual(await checkpoint(),pending,'an expired audit rolls back the claim, history and draft deletion')
  const savedEdit=await call(api.PUT,'PUT',path,retryBody)
  const recovered=await checkpoint()
  assert.equal(recovered.revisions,pending.revisions+1)
  assert.equal(recovered.audits,pending.audits+1)
  assert.equal(recovered.state.revision,savedEdit.body.revision)
  assert.equal(savedEdit.status,200);assert.equal((await read()).draft,null)
  viewer=owner
  const staleDraft=await read()
  assert.equal(staleDraft.draft.baseRevision,before.revision)
  assert.notEqual(staleDraft.draft.baseRevision,staleDraft.revision)
  assert.equal((await call(draftApi.DELETE,'DELETE',draftPath+'?pageId='+pageId+'&draftVersion='+own.body.version)).status,200)
  await builder.saveBuilderDraft(pageId,d2)
  assert.equal((await read()).draft.baseRevision,null,'legacy requires review')
  viewer=editor
  assert.equal((await read()).draft,null,'unattributed drafts require settings permission')
  viewer=owner
  assert.equal((await call(draftApi.DELETE,'DELETE',draftPath+'?pageId='+pageId+'&draftVersion=')).status,200)
  assert.equal((await read()).draft,null)
  assert.equal((await builder.getBuilderDraft(pageId)).present,true,'personal dismissal preserves legacy data')
  const transfer=load('src/app/api/admin/page-builder/route.ts').POST
  const copy=(source,version,selection)=>call(transfer,'POST',path,{action:'copy',pageId:source,version,selection})
  const paste=(target,reference)=>call(transfer,'POST',path,{action:'paste',pageId:target,reference})
  const source=await read(), selection={kind:'section',id:source.doc.sections[0].id}
  const download=(version,selected=selection,origin=true)=>call(transfer,'POST',path,{action:'export',pageId,version,selection:selected},origin)
  const inspect=(file,target=pageId)=>call(transfer,'POST',path,{action:'import',pageId:target,file:JSON.stringify(file)})
  assert.equal((await download(source.revision,selection,false)).status,403)
  assert.equal((await call(transfer,'POST',path,{action:'import',pageId,file:'',padding:'x'.repeat(1201025)})).status,413)
  assert.equal((await download('obsolete')).status,409)
  const exported=await download(source.revision)
  assert.equal(exported.status,200)
  const file=exported.body
  assert.deepEqual(file.sections[0].style.edges,d1.sections[0].style.edges)
  assert.deepEqual(file.sections[0].adv.styleRanges,d1.sections[0].adv.styleRanges)
  assert.deepEqual(file.sections[0].columns[0].widgets[0].adv.styleRanges,nested.widgets[0].adv.styleRanges)
  assert.deepEqual(file.sections[0].style.layers,d1.sections[0].style.layers)
  const badStack=structuredClone(file)
  badStack.sections[0].style.layers[2].src='javascript:alert(1)'
  assert.equal((await inspect(badStack)).status,422)
  const badMask=structuredClone(file)
  Object.assign(badMask.sections[0].style.layers[1].mask,{shape:'custom',src:'/api/media/transfers/private.png'})
  assert.equal((await inspect(badMask)).status,422)
  const badVideo=structuredClone(file)
  badVideo.sections[0].style.layers[0].src='/api/media/transfers/bad.mp4'
  assert.equal((await inspect(badVideo)).status,422)
  const slideshow=structuredClone(file)
  const photos={id:'photos',kind:'slideshow',device:'all',opacity:100,blend:'normal',seconds:3,duration:400,zoom:'out',
    transition:'fade',loop:true,autoplay:true,shuffle:false,slides:[{id:'a',src:'/images/network-earth.webp',x:55,y:20},{id:'b',src:'/images/nova/forum.webp',x:10,y:40}]}
  slideshow.sections[0].style.layers=[photos]
  assert.equal((await inspect(slideshow)).status,200)
  await verifyDesignImagePicks(editor,owner,pageId,slideshow)
  photos.slides[1].src='javascript:alert(1)'
  assert.equal((await inspect(slideshow)).status,422)
  assert.deepEqual(Object.keys(file).sort(),['format','kind','sections','version'])
  const imported=await inspect(file,'home')
  assert.equal(imported.status,200)
  assert.deepEqual(imported.body.fragment.sections,file.sections)
  assert.equal(imported.body.fragment.code.js,'')
  const forged=structuredClone(file)
  forged.sections[0].columns[0].widgets[0].type='unknown'
  const unsafe=structuredClone(file)
  unsafe.sections[0].columns[0].widgets[0]=domain.createWidget('text')
  unsafe.sections[0].columns[0].widgets[0].props.html='<script>void 0</script>'
  const embed=structuredClone(unsafe)
  embed.sections[0].columns[0].widgets[0].props.html='<iframe src="https://example.invalid/"></iframe>'
  assert.equal((await inspect(embed)).status,422)
  for (const invalid of [forged,unsafe,{...file,version:2},{...file,code:{}},{...file,kind:'widget'},{...file,pad:'آ'.repeat(300000)}]) {
    assert.equal((await inspect(invalid)).status,422)
  }
  assert.equal((await read()).revision,source.revision)
  assert.equal((await read()).draft,null)
  const link=await copy(pageId,source.revision,selection)
  assert.equal(link.status,200);assert.deepEqual(Object.keys(link.body),['reference'])
  assert.deepEqual(Object.keys(link.body.reference).sort(),['selection','sourceId','tag'])
  assert.equal((await paste('home',link.body.reference)).status,200)
  viewer=editor
  assert.equal((await paste('home',link.body.reference)).status,403)
  assert.equal((await inspect(file,'home')).status,403)
  assert.equal((await inspect(file)).status,200)
  assert.equal((await paste(pageId,link.body.reference)).status,409,'references are account-specific')
  assert.equal((await paste(pageId,{...link.body.reference,sourceId:'blog'})).status,403)
  const personal=await copy(pageId,source.revision,selection)
  assert.equal(personal.status,200)
  const moved=await paste(pageId,personal.body.reference)
  assert.equal(moved.status,200)
  assert.equal(moved.body.fragment.sections[0].columns[0].containers.length,2)
  assert.equal((await copy(pageId,'stale',selection)).status,409)
  assert.equal((await copy(pageId,source.revision,{kind:'section',id:'invalid.id'})).status,400)
  const draftCopy=await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:d2,draftVersion:'',baseRevision:source.revision})
  const unsaved=await copy(pageId,draftCopy.body.version,{kind:'widget',id:d2.sections[0].columns[0].widgets[0].id})
  assert.equal(unsaved.status,200)
  const personalFile=await download(draftCopy.body.version,{kind:'widget',id:d2.sections[0].columns[0].widgets[0].id})
  assert.equal(personalFile.status,200)
  assert.equal(personalFile.body.sections[0].columns[0].widgets[0].props.text,'second')
  assert.equal((await paste(pageId,unsaved.body.reference)).body.fragment.sections[0].columns[0].widgets[0].props.text,'second')
  assert.equal((await call(draftApi.DELETE,'DELETE',draftPath+'?pageId='+pageId+'&draftVersion='+draftCopy.body.version)).status,200)
  assert.equal((await paste(pageId,unsaved.body.reference)).status,409,'missing draft does not return stale content')
  viewer=owner
  const styledDraft=structuredClone(d2)
  styledDraft.sections[0].adv={linkedStyle:'preset_card',styleOff:['shadow'],fontSize:27}
  const styleVersion=await builder.saveBuilderDraft(pageId,styledDraft,owner.id,source.revision)
  const styleFile=await download(styleVersion,{kind:'section',id:styledDraft.sections[0].id})
  assert.equal(styleFile.status,200)
  assert.equal(styleFile.body.version,2)
  const styleReview=await inspect(styleFile.body,'home')
  assert.equal(styleReview.status,200)
  assert.equal(styleReview.body.fragment.sections[0].adv.linkedStyle,undefined)
  assert.equal(styleReview.body.fragment.sections[0].adv.padding.t,24)
  const frame=styleReview.body.styleTargets.find(style=>style.id==='preset_panel')
  const mapping={source:0,target:frame.id,revision:frame.revision}
  const applyStyles=(choice,origin=true)=>call(transfer,'POST',path,{action:'import',pageId:'home',file:JSON.stringify(styleFile.body),styleMappings:[choice]},origin)
  assert.equal((await applyStyles(mapping,false)).status,403)
  assert.equal((await applyStyles({...mapping,revision:'stale'})).status,409)
  const mapped=await applyStyles(mapping)
  assert.equal(mapped.status,200)
  assert.deepEqual(mapped.body.fragment.sections[0].adv,{linkedStyle:'preset_panel',styleOff:['shadow'],fontSize:27})
  assert.equal((await read()).draft.version,styleVersion)
  viewer=editor
  assert.equal((await applyStyles(mapping)).status,403)
  viewer=owner
  const guarded=structuredClone(d2)
  guarded.sections[0].columns[0].widgets.push(domain.createWidget('surface-content'))
  for (const blocked of [guarded,injected]) {
    const version=await builder.saveBuilderDraft(pageId,blocked,owner.id,source.revision)
    assert.equal((await copy(pageId,version,{kind:'design',id:''})).status,422)
    assert.equal((await download(version,{kind:'design',id:''})).status,422)
  }
  const referenceDoc=structuredClone(d2)
  const panel=domain.createWidget('panel')
  panel.props.templateId=stamp
  referenceDoc.sections[0].columns[0].widgets.push(panel)
  const panelVersion=await builder.saveBuilderDraft(pageId,referenceDoc,owner.id,source.revision)
  const all={kind:'design',id:''}
  assert.equal((await copy(pageId,panelVersion,all)).status,422,'missing linked designs fail closed')
  const templateKey=builder.USER_TEMPLATES_KEY
  const previous=await db.setting.findUnique({where:{key:templateKey}})
  const records=JSON.parse(previous?.value||'[]')
  const withLink=child=>JSON.stringify([...records,{id:stamp,name:stamp,doc:child}])
  try {
    const value=withLink(d2)
    await db.setting.upsert({where:{key:templateKey},create:{key:templateKey,value},update:{value}})
    const safe=await copy(pageId,panelVersion,all)
    assert.equal(safe.status,200)
    await db.setting.update({where:{key:templateKey},data:{value:withLink(guarded)}})
    assert.equal((await paste(pageId,safe.body.reference)).status,422,'recheck linked template after a protected slot was added')
    const mediaDoc=structuredClone(d2)
    const media=domain.createWidget('media')
    Object.assign(media.props,{source:'cinema-movies',presentation:'grid',cardId:'loop-feature',alternateCardId:stamp,alternateEvery:'2'})
    mediaDoc.sections[0].columns[0].widgets.push(media)
    const mediaVersion=await builder.saveBuilderDraft(pageId,mediaDoc,owner.id,source.revision)
    assert.equal((await copy(pageId,mediaVersion,all)).status,422,'a protected slot cannot be an alternate card')
    const card=structuredClone(d2)
    const field=name=>({...domain.createWidget('dynamic-value'),props:{field:name}})
    card.sections[0].columns[0].widgets=[field('title'),field('genre')]
    await db.setting.update({where:{key:templateKey},data:{value:withLink(card)}})
    const mediaCopy=await copy(pageId,mediaVersion,all)
    assert.equal(mediaCopy.status,200)
    assert.equal((await paste(pageId,mediaCopy.body.reference)).status,200)
    const portable=await download(mediaVersion,{kind:'widget',id:media.id})
    assert.equal(portable.status,200)
    const cardFile=portable.body
    const reviewCards=await inspect(cardFile)
    assert.equal(reviewCards.status,200)
    assert.deepEqual(reviewCards.body.cardSources.map(c=>c.firstField),['cardId','alternateCardId'])
    const choices=['loop-screen',stamp].map((target,source)=>{
      const item=reviewCards.body.cardTargets.find(t=>t.id===target)
      assert.ok(item && !item.doc && item.type==='media')
      return {source,target,revision:item.revision}
    })
    const bind=(cardMappings,origin=true,target=pageId)=>call(transfer,'POST',path,
      {action:'import',pageId:target,file:JSON.stringify(cardFile),cardMappings},origin)
    assert.equal((await bind(choices,false)).status,403)
    viewer=editor
    assert.equal((await bind(choices,true,'home')).status,403)
    viewer=owner
    assert.equal((await bind(choices.slice(1))).status,422)
    disabledModules.add('cinema')
    try {
      assert.equal((await bind(choices)).body.error,'unavailable-queries')
      assert.equal((await download(mediaVersion,all)).status,422)
    } finally { disabledModules.delete('cinema') }
    const linked=await bind(choices)
    assert.equal(linked.status,200)
    const result=linked.body.fragment.sections[0].columns[0].widgets[0].props
    assert.deepEqual([result.cardId,result.alternateCardId,result.alternateEvery],['loop-screen',stamp,'2'])
    assert.equal((await builder.getBuilderDraft(pageId,owner.id)).version,mediaVersion)
    await db.setting.update({where:{key:templateKey},data:{value:withLink(guarded)}})
    const staleCard=await bind(choices)
    assert.equal(staleCard.status,409)
    assert.equal(staleCard.body.error,'changed-cards')
    console.log('Studio card mapping passed for two slots, owner scope, Origin, module off, draft isolation and stale card refusal')
    assert.equal((await paste(pageId,mediaCopy.body.reference)).status,422,'paste revalidates the current card')
    media.props.presentation='native'
    const nativeVersion=await builder.saveBuilderDraft(pageId,mediaDoc,owner.id,source.revision)
    const nativeCopy=await copy(pageId,nativeVersion,all)
    assert.equal(nativeCopy.status,200,'dormant card IDs cannot block native media')
    assert.equal((await paste(pageId,nativeCopy.body.reference)).status,200)
    await db.setting.update({where:{key:templateKey},data:{value}})
    const tabDoc=structuredClone(d2)
    const tabs=domain.createWidget('tabs')
    const panelTemplate=structuredClone(d2),picture=domain.createWidget('image')
    picture.props.src='/inherited.png'
    panelTemplate.sections[0].columns[0].widgets.push(picture)
    panelTemplate.sections[0].columns[0].containers=[{id:'panel-group',name:'Panel'}]
    panelTemplate.sections[0].columns[0].widgets[0].containerId='panel-group'
    const parentChoice=panelTemplate.sections[0].columns[0].id+':image:'+picture.id+':panel-group'
    const second=domain.createWidget('heading')
    panelTemplate.sections[0].columns.push({id:'panel-destination',width:50,widgets:[second]})
    const columnChoice='panel-destination:heading:'+second.id+':'+panelTemplate.sections[0].columns[0].id+':panel-group'
    const extraSection=domain.createSection()
    extraSection.columns[0].widgets.push(domain.createWidget('heading'))
    const sharedClock=domain.createWidget('countdown')
    Object.assign(sharedClock.props,{until:'2099-01-01T00:00:00Z',expiry:'button',label:'Shared',done:'Done',href:'/shared'})
    extraSection.columns[0].widgets.push(sharedClock)
    panelTemplate.sections.push(extraSection)
    const clockTarget='countdown:'+sharedClock.id+':'
    const acrossChoice='panel-destination:text:local-panel-text:'+panelTemplate.sections[0].id+':'+extraSection.id+':'+extraSection.columns[0].id+':'
    const panelLibrary=withLink(panelTemplate)
    await db.setting.update({where:{key:templateKey},data:{value:panelLibrary}})
    const nestedTitle='heading:'+d2.sections[0].columns[0].widgets[0].id+':text:Local heading'
    const {withTabBlocks}=load('src/modules/site/domain/builder-tab-blocks.ts')
    const localText=domain.createWidget('text')
    localText.id='local-panel-text'
    localText.props.html='<p>Stored local body</p><script>bad()</script>'
    const panelStyle={fontSize:36,fontSizeM:22,shadow:'md',hover:'lift',borderWidth:2,borderColor:'#335577',borderStyle:'solid',
      motion:'up',loop:'float',timing:{trigger:'load',duration:820,delay:150,iterations:3,loopDuration:4500,
        disabledByEffect:{loop:['mobile']},byDevice:{tablet:{duration:520},mobile:{delay:0,hoverDuration:100}}}}
    localText.adv={...panelStyle,customCss:'display:none',classes:['external'],linkedStyle:'preset_title',hiddenT:true}
    const extra={columnId:'panel-destination',widget:localText}
    const {duplicatePanelSection}=load('src/modules/site/domain/builder-tab-duplicate')
    const duplicated=duplicatePanelSection(withTabBlocks({title:'Duplicate',tabColumns:'1'},
      [{columnId:'panel-1',widget:localText}]),1)
    tabs.props.items=JSON.stringify([withTabBlocks({title:'Template',templateId:stamp,initial:'1',text:'Fallback',tabCopy0:nestedTitle,
      tabCopy1:clockTarget+'until:2098-05-20T16:00:59.123+03:30',tabCopy2:clockTarget+'done:تمام',tabCopy3:clockTarget+'label:ویژه',
      tabLink1:clockTarget+'href',tabHref1:'/campaign',
      tabFlow0:panelTemplate.sections[0].columns[0].id,
      tabParent0:parentChoice,tabParent1:columnChoice,tabParent2:acrossChoice,
      tabLayout0:JSON.stringify({dir:'grid',tracks:{desktop:2,tablet:2,mobile:1},widths:{desktop:[650,350]}}),
      tabImage0:'image:'+picture.id,tabSrc0:'/local.png',tabAlt0:'Only this panel',
      tabLink0:'image:'+picture.id+':href',tabHref0:'/local',tabRank0:picture.id,tabRank1:d2.sections[0].columns[0].widgets[0].id},[extra]),
      {title:'Sibling',templateId:stamp,text:'Other fallback'},
      withTabBlocks({title:'Blank',tabColumns:'2',tabMobile:'reverse',tabGap:'lg',tabWidths:'600,400'},
        [{columnId:'panel-2',widget:localText}]),
      withTabBlocks({title:'Rows',tabSections:'[[2,1,[1000],"md","stack",16,"dark","center","#183455"],[1,2,[600,400],"lg","reverse",0]]'},
        [{columnId:'row-2-1',widget:localText}]),duplicated.next,
      withTabBlocks({title:'Stats',tabColumns:'1'},['counters','progress','countdown'].map(type=>({
        columnId:'panel-1',widget:{...domain.createWidget(type),id:'local-'+type,props:type==='countdown'
          ? {until:'2099-03-20T20:00:59.123+03:30',done:'پایان',expiry:'button',label:'ورود',href:'/blog'}
          : {items:JSON.stringify([{value:'۷۵',label:'اول'},{value:'42.5',label:'دوم'}])}},
      })))])
    tabDoc.sections[0].columns[0].widgets.push(tabs)
    const tabVersion=await builder.saveBuilderDraft(pageId,builder.sanitizeBuilderDoc(domain.validateBuilderDoc(tabDoc)),owner.id,source.revision)
    const panelRows=JSON.parse((await builder.getBuilderDraft(pageId,owner.id)).doc.sections[0].columns[0].widgets.at(-1).props.items)
    assert.equal(panelRows[0].tabCopy0,nestedTitle)
    assert.equal(panelRows[1].tabCopy0,undefined)
    assert.equal(panelRows[0].tabSrc0,'/local.png')
    assert.equal(panelRows[0].tabAlt0,'Only this panel')
    assert.equal(panelRows[1].tabSrc0,undefined)
    assert.equal(panelRows[0].tabHref0,'/local')
    assert.equal(panelRows[0].tabRank0,picture.id)
    assert.equal(panelRows[1].tabRank0,undefined)
    assert.equal(panelRows[1].tabHref0,undefined)
    assert.equal(panelRows[0].tabFlow0,panelTemplate.sections[0].columns[0].id)
    assert.deepEqual(JSON.parse(panelRows[0].tabLayout0).widths.desktop,[650,350])
    assert.equal(panelRows[1].tabFlow0,undefined)
    assert.equal(panelRows[1].tabLayout0,undefined)
    assert.equal(panelRows[0].tabParent0,parentChoice)
    assert.equal(panelRows[1].tabParent0,undefined)
    assert.equal(panelRows[0].tabParent1,columnChoice)
    assert.equal(panelRows[1].tabParent1,undefined)
    assert.equal(panelRows[0].tabParent2,acrossChoice)
    assert.equal(panelRows[1].tabParent2,undefined)
    const {tabRows}=load('src/modules/site/domain/builder-embeds')
    const {projectTab}=load('src/modules/site/domain/builder-tab-copy')
    const cross=projectTab(panelTemplate,tabRows(JSON.stringify(panelRows))[0])
    assert.equal(cross.sections.at(-1).columns[0].widgets.at(-1).id,'local-panel-text')
    const storedClock=design=>design.sections.at(-1).columns[0].widgets.find(widget=>widget.id===sharedClock.id).props
    assert.deepEqual(storedClock(cross),{...sharedClock.props,until:'2098-05-20T16:00:59.123+03:30',done:'تمام',label:'ویژه',href:'/campaign'})
    assert.deepEqual(storedClock(projectTab(panelTemplate,tabRows(JSON.stringify(panelRows))[1])),sharedClock.props)
    const inserted=domain.tabBlocks(panelRows[0])[0]
    assert.equal(inserted.columnId,'panel-destination')
    assert.equal(inserted.widget.id,'local-panel-text')
    assert.match(inserted.widget.props.html,/Stored local body/)
    assert.doesNotMatch(inserted.widget.props.html,/script|bad\(\)/)
    assert.deepEqual(domain.tabBlocks(panelRows[1]),[])
    assert.equal(panelRows[2].templateId,undefined)
    assert.equal(panelRows[2].tabWidths,'600,400')
    assert.equal(panelRows[2].tabMobile,'reverse')
    assert.equal(panelRows[2].tabGap,'lg')
    const standalone=domain.tabBlocks(panelRows[2])[0]
    assert.equal(standalone.columnId,'panel-2')
    assert.equal(standalone.widget.props.html,inserted.widget.props.html)
    const multi=domain.tabBlocks(panelRows[3])[0]
    assert.equal(multi.columnId,'row-2-1')
    assert.equal(multi.widget.props.html,inserted.widget.props.html)
    const copiedBlocks=domain.tabBlocks(panelRows[4])
    assert.equal(copiedBlocks.length,2)
    assert.notEqual(copiedBlocks[0].widget.id,copiedBlocks[1].widget.id)
    assert.equal(copiedBlocks[1].columnId,'row-2-1')
    assert.equal(copiedBlocks[1].widget.props.html,inserted.widget.props.html)
    assert.deepEqual(copiedBlocks.map(block=>block.widget.adv),[panelStyle,panelStyle])
    const stats=domain.tabBlocks(panelRows[5]).map(block=>block.widget)
    assert.deepEqual(stats.map(widget=>widget.type),['counters','progress','countdown'])
    for(const widget of stats.slice(0,2)) assert.deepEqual(JSON.parse(widget.props.items),[{value:'۷۵',label:'اول'},{value:'42.5',label:'دوم'}])
    assert.equal(stats[2].props.until,'2099-03-20T20:00:59.123+03:30')
    assert.equal(stats[2].props.done,'پایان')
    assert.equal(stats[2].props.expiry,'button')
    assert.equal(stats[2].props.href,'/blog')
    assert.deepEqual(JSON.parse(panelRows[3].tabSections),[[2,1,[1000],'md','stack',16,'dark','center','#183455'],[1,2,[600,400],'lg','reverse',0]])
    assert.equal((await db.setting.findUnique({where:{key:templateKey}})).value,panelLibrary)
    const {standaloneTemplate}=load('src/modules/site/domain/builder-tab-library')
    const library=load('src/modules/site/server/http/builder/templates.ts')
    const libraryPath='/api/admin/builder/templates'
    const snapshot=standaloneTemplate(panelRows[3])
    const savePanel=name=>call(library.POST,'POST',libraryPath,{pageId,name,doc:snapshot,kind:'page'})
    const names=[stamp+'-panel-a',stamp+'-panel-b']
    const results=await Promise.all(names.map(savePanel))
    const succeeded=names.filter((_,i)=>results[i].status===200)
    assert.ok(succeeded.length>=1)
    results.forEach(result=>{
      if(result.status!==200)assert.match(result.body.error,/library changed/)
    })
    const afterSave=JSON.parse((await db.setting.findUnique({where:{key:templateKey}})).value)
    assert.deepEqual(afterSave.slice(0,-succeeded.length),JSON.parse(panelLibrary))
    const additions=afterSave.slice(-succeeded.length)
    assert.deepEqual(additions.map(entry=>entry.name).sort(),succeeded)
    for(const entry of additions){
      assert.equal(entry.doc.sections[0].columns[0].widgets[0].props.html,inserted.widget.props.html)
      assert.equal(entry.doc.sections[1].style.reverseM,true)
      assert.notEqual(entry.doc.sections[0].columns[0].widgets[0].id,localText.id)
      const {detachTabTemplate}=load('src/modules/site/domain/builder-tab-library')
      const local=detachTabTemplate({title:'Detached',templateId:entry.id},entry.doc)
      assert.ok(local)
      assert.equal(domain.tabBlocks(local)[0].widget.props.html,inserted.widget.props.html)
      assert.deepEqual(domain.tabBlocks(local)[0].widget.adv,panelStyle)
      assert.equal(standaloneTemplate(local).sections[0].style.bg,'#183455')
      assert.equal((await call(library.DELETE,'DELETE',libraryPath+'?'+new URLSearchParams({pageId,id:entry.id}))).status,200)
    }
    assert.equal((await db.setting.findUnique({where:{key:templateKey}})).value,panelLibrary)
    assert.equal((await builder.getBuilderDraft(pageId,owner.id)).version,tabVersion)
    console.log('Studio sanitized local block, column, group, layout, order, link, image, alternative text and heading persisted without changing sibling or template')
    const tabCopy=await copy(pageId,tabVersion,all)
    assert.equal(tabCopy.status,200)
    const indirect=structuredClone(d2)
    const linkToCode=domain.createWidget('template')
    linkToCode.props.templateId=stamp+'-child'
    indirect.sections[0].columns[0].widgets.push(linkToCode)
    const poisoned=JSON.stringify([...JSON.parse(withLink(indirect)),{id:stamp+'-child',name:stamp+' child',doc:injected}])
    await db.setting.update({where:{key:templateKey},data:{value:poisoned}})
    viewer=editor
    const beforeTabs=await builder.readBuilderState(pageId)
    assert.equal((await call(api.PUT,'PUT',path,{pageId,doc:tabDoc,expectedRevision:beforeTabs.revision})).status,422)
    assert.equal((await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:tabDoc})).status,422)
    assert.equal((await builder.readBuilderState(pageId)).revision,beforeTabs.revision)
    viewer=owner
    assert.equal((await paste(pageId,tabCopy.body.reference)).status,422,'recheck indirect tab links on paste')
    await db.setting.update({where:{key:templateKey},data:{value:withLink(guarded)}})
    assert.equal((await call(api.PUT,'PUT',path,{pageId,doc:tabDoc})).status,422,'an owner slot cannot render in a tab')
    const menuDoc=structuredClone(d2)
    const navigation=domain.createWidget('nav')
    navigation.props.menuPanels=JSON.stringify([{target:'href:/',templateId:stamp,width:'mega',after:true}])
    menuDoc.sections[0].columns[0].widgets.push(navigation)
    await db.setting.update({where:{key:templateKey},data:{value}})
    const menuVersion=await builder.saveBuilderDraft(pageId,menuDoc,owner.id,source.revision)
    const menuCopy=await copy(pageId,menuVersion,all)
    assert.equal(menuCopy.status,200)
    assert.equal((await paste(pageId,menuCopy.body.reference)).status,200)
    const withMenu=structuredClone(d2)
    withMenu.sections[0].columns[0].widgets.push(domain.createWidget('nav'))
    for (const changed of [poisoned,withLink(withMenu),withLink(guarded)]) {
      await db.setting.update({where:{key:templateKey},data:{value:changed}})
      assert.equal((await paste(pageId,menuCopy.body.reference)).status,422,'reject changed panel template on paste')
      viewer=editor
      assert.equal((await call(api.PUT,'PUT',path,{pageId,doc:menuDoc,expectedRevision:source.revision})).status,422)
      assert.equal((await call(draftApi.PUT,'PUT',draftPath,{pageId,doc:menuDoc})).status,422)
      viewer=owner
    }
  } finally {
    if (previous) await db.setting.update({where:{key:templateKey},data:{value:previous.value}})
    else await db.setting.deleteMany({where:{key:templateKey}})
  }
  await builder.clearBuilderDraft(pageId,undefined,owner.id)
  assert.equal((await builder.readBuilderState(pageId)).revision,source.revision,'copy and paste never publish')
  // Change a shared definition while leaving the persisted instance untouched.
  const componentKey='site.components.v1'
  const library=load('src/modules/site/server/components.ts')
  const {componentValues,renderComponentHtml}=load('src/modules/site/domain/components.ts')
  const savedLibrary=await db.setting.findUnique({where:{key:componentKey}})
  const componentId='cc-'+Date.now().toString(36)
  const shared=structuredClone(d2)
  const block=domain.createWidget('component')
  block.props={componentId,values:JSON.stringify({title:'Mine',suffix:''})}
  shared.sections[0].columns[0].widgets.push(block)
  const definition=(title,body)=>JSON.stringify({components:[{id:componentId,name:stamp,
    html:'<h3>{{field.title}}</h3><p>{{field.body}}</p>{{field.suffix}}',
    fields:[{key:'title',type:'text',default:title},{key:'body',type:'text',default:body},{key:'suffix',type:'text',default:'!'}]}]})
  try {
    const value=definition('Mine','Before')
    await db.setting.upsert({where:{key:componentKey},create:{key:componentKey,value},update:{value}})
    await builder.saveBuilderDraft(pageId,shared,owner.id,source.revision)
    const render=async()=>{
      const current=(await builder.getBuilderDraft(pageId,owner.id)).doc.sections[0].columns[0].widgets.at(-1)
      const def=(await library.componentRegistry('fa')).components.get(current.props.componentId)
      assert.ok(def)
      return renderComponentHtml(def,componentValues(def,current.props.values),{brand:'',locale:'fa'})
    }
    assert.equal(await render(),'<h3>Mine</h3><p>Before</p>')
    await db.setting.update({where:{key:componentKey},data:{value:definition('Changed','After')}})
    assert.equal(await render(),'<h3>Mine</h3><p>After</p>')
  } finally {
    await builder.clearBuilderDraft(pageId,undefined,owner.id)
    if(savedLibrary)await db.setting.update({where:{key:componentKey},data:{value:savedLibrary.value}})
    else await db.setting.deleteMany({where:{key:componentKey}})
  }
  const post=await call(themeApi.POST,'POST','/api/admin/theme-templates',{type:'single-post',name:stamp,preset:''});assert.equal(post.status,200);templateIds.push(post.body.template.id);assert.equal(post.body.template.generation,1)
  await builder.saveBuilderDoc(post.body.template.id,d1)
  const pub=await call(themeApi.PATCH,'PATCH','/api/admin/theme-templates',{id:post.body.template.id,status:'published',expectedUpdatedAt:post.body.template.updatedAt});assert.equal(pub.status,200)
  assert.equal((await call(themeApi.PATCH,'PATCH','/api/admin/theme-templates',{id:post.body.template.id,status:'draft',expectedUpdatedAt:'stale'})).status,409)
  assert.ok(await themes.resolveEntryLayout('post',98765,{route:'post',postId:98765}))
  const raw=JSON.parse((await db.setting.findUnique({where:{key:themes.THEME_INDEX_KEY}})).value);delete raw.find(r=>r.id===post.body.template.id).generation
  await db.setting.update({where:{key:themes.THEME_INDEX_KEY},data:{value:JSON.stringify(raw)}})
  assert.equal(await themes.resolveEntryLayout('post',98765,{route:'post',postId:98765}),null,'archived layouts never reactivate')
  const movie=await call(themeApi.POST,'POST','/api/admin/theme-templates',{type:'surface',surface:'movie',name:stamp+' movie'});assert.equal(movie.status,200);templateIds.push(movie.body.template.id)
  await themes.updateThemeTemplate(movie.body.template.id,{status:'published',conditions:[{mode:'include',target:'entry:7'}]})
  assert.ok(await surface.resolveSurfaceTemplate('movie',7));assert.equal(await surface.resolveSurfaceTemplate('movie',8),null);assert.equal(await surface.resolveSurfaceTemplate('series',7),null)
  const duplicate=await themes.duplicateThemeTemplate(movie.body.template.id);templateIds.push(duplicate.id);assert.equal(duplicate.surface,'movie');assert.equal(duplicate.status,'draft')
  const history=load('src/modules/content/server/http/history.ts')
  const movieId=movie.body.template.id
  await builder.saveBuilderDoc(movieId,injected,owner)
  const scripted=await db.contentRevision.findFirstOrThrow({where:{entityType:builder.builderHistoryType(movieId)},orderBy:{version:'desc'}})
  await builder.saveBuilderDoc(movieId,d1,owner)
  const movieRevision=(await builder.readBuilderState(movieId)).revision
  for(const side of ['saved','draft']) assert.equal(await preview.resolveComparisonDoc(
    movieId,owner.id,side,movieRevision,undefined,String(scripted.version)),null,'never render archived scripts')
  // Settings alone can author drafts but cannot alter an active section template.
  await db.role.update({where:{id:role.id},data:{permissions:'dashboard.view,cms.pages,settings.manage'}})
  viewer=editor
  assert.equal((await call(history.POST_history,'POST','/api/admin/history',{type:scripted.entityType,id:1,version:scripted.version})).status,403)
  assert.equal((await builder.readBuilderState(movieId)).revision,movieRevision)
  assert.equal((await call(themeApi.PATCH,'PATCH','/api/admin/theme-templates',{id:duplicate.id,status:'published'})).status,403)
  assert.equal((await call(themeApi.PATCH,'PATCH','/api/admin/theme-templates',{id:movieId,status:'draft'})).status,403)
  assert.equal((await call(themeApi.DELETE,'DELETE','/api/admin/theme-templates?id='+movieId)).status,403)
  assert.equal((await call(api.PUT,'PUT',path,{pageId:movieId,doc:d2})).status,403)
  assert.equal((await surface.resolveSurfaceTemplate('movie',7)).meta.id,movieId)
  viewer=owner
  await db.role.update({where:{id:role.id},data:{permissions:role.permissions}})
  await require('./studio-media-entries.cases.cjs')({db,stamp,call,load})
  await require('./studio-related-media.cases.cjs')({db,stamp,load})
  await require('./studio-celebrity-profile.cases.cjs')({db,stamp,load,call,templateIds,role,owner,editor,disabledModules,setViewer:user=>{viewer=user}})
  await require('./studio-maker-profile.cases.cjs')({disabledModules,db,stamp,load,call,templateIds,role,owner,editor,setViewer:user=>{viewer=user}})
  const sample=await db.cinemaTitle.create({data:{slug:stamp,title:'Owned public sample',status:'PUBLISHED',publishedAt:new Date()}})
  try {
    assert.deepEqual(await surface.exactSurfaceExample('movie',sample.id),{id:sample.id,slug:stamp,title:sample.title})
    const {detailOptions,availableDetails}=load('src/modules/site/server/preview-samples.ts')
    const meta={type:'surface',surface:'movie',conditions:[{mode:'include',target:'all'}]}
    const choice='entry:'+sample.id
    assert.deepEqual(await detailOptions(meta,stamp),[{key:choice,title:sample.title,path:'/cinema/'+stamp}])
    assert.deepEqual(await detailOptions({...meta,surface:'series'},stamp),[])
    const ruleOptions=async scope=>{
      const response=await call(themeApi.GET,'GET','/api/admin/theme-templates?browseScope='+scope+'&q='+stamp+'&selected='+sample.id)
      assert.equal(response.status,200)
      return response.body.options
    }
    assert.deepEqual(await ruleOptions('movie'),[{id:sample.id,title:sample.title,slug:stamp}])
    assert.deepEqual(await ruleOptions('series'),[])
    disabledModules.add('cinema')
    try{assert.deepEqual(await ruleOptions('movie'),[])}finally{disabledModules.delete('cinema')}
    const {getBuilderMedia}=load('src/modules/media/server/queries/page-builder-feed.ts')
    const {mediaLoopValues}=load('src/components/content/builder/media-loop-values.ts')
    const cardRow=async()=>mediaLoopValues(await getBuilderMedia('cinema-movies',16),true).find(row=>row.id===sample.id)
    assert.equal((await cardRow()).values.title,sample.title)
    assert.equal(await surface.exactSurfaceExample('series',sample.id),null)
    assert.deepEqual(await surface.surfaceExamples('movie',[sample.id]),[{id:sample.id,slug:stamp,title:sample.title}])
    assert.deepEqual(await surface.surfaceExamples('movie',[sample.id],[sample.id]),[])
    assert.deepEqual(await surface.surfaceExamples('series',[sample.id]),[])
    assert.deepEqual(await surface.surfaceExamples('account',[sample.id]),[])
    await db.cinemaTitle.update({where:{id:sample.id},data:{audienceGroups:'["private-group"]'}})
    assert.deepEqual(await surface.surfaceExamples('movie',[sample.id]),[])
    assert.deepEqual(await detailOptions(meta,stamp),[])
    assert.deepEqual(await availableDetails(meta,{choice}),[])
    assert.deepEqual(await ruleOptions('movie'),[])
    assert.equal(await surface.exactSurfaceExample('movie',sample.id),null,'private audience cannot become a public sample')
    assert.equal(await cardRow(),undefined,'a private movie cannot enter a loop card')
    await db.cinemaTitle.update({where:{id:sample.id},data:{audienceGroups:'',status:'DRAFT'}})
    assert.equal(await surface.exactSurfaceExample('movie',sample.id),null,'unpublished media cannot become a public sample')
    assert.equal(await cardRow(),undefined,'a draft cannot enter a loop card')
  } finally { await db.cinemaTitle.delete({where:{id:sample.id}}) }
  const landing=await themes.createThemeTemplate({type:'page',name:stamp,doc:d1})
  templateIds.push(landing.id)
  await themes.updateThemeTemplate(landing.id,{status:'published',placement:{kind:'home'}})
  viewer=editor
  assert.equal((await call(themeApi.PATCH,'PATCH','/api/admin/theme-templates',{id:landing.id,status:'draft'})).status,403)
  assert.equal((await call(themeApi.PATCH,'PATCH','/api/admin/theme-templates',{id:landing.id,placement:{kind:'none'}})).status,403)
  assert.equal((await call(themeApi.DELETE,'DELETE','/api/admin/theme-templates?id='+landing.id)).status,403)
  assert.equal((await call(api.PUT,'PUT',path,{pageId:landing.id,doc:d2})).status,403)
  assert.equal((await paste(landing.id,personal.body.reference)).status,403,'destination uses active placement permissions')
  assert.equal((await copy(landing.id,source.revision,selection)).status,403,'copy also requires placement permissions')
  assert.equal((await paste(pageId,{...personal.body.reference,sourceId:landing.id})).status,403)
  assert.equal((await themes.resolvePlacedPage('home')).meta.id,landing.id)
  assert.deepEqual(await builder.getBuilderDoc(landing.id),domain.parseBuilderDoc(d1))
  assert.equal((await call(api.PUT,'PUT',path,{pageId:'post-98765',doc:d1})).status,403)
  const aiPath='/api/admin/builder/design',input={pageId:'post-98765',instruction:'طراحی ساده و خوانا با عنوان'};modelText=JSON.stringify(d1)
  assert.equal((await call(aiApi.POST,'POST',aiPath,input)).status,403);assert.equal(modelCalls,0)
  viewer=owner;assert.equal((await call(aiApi.POST,'POST',aiPath,input,false)).status,403);assert.equal(modelCalls,0)
  const settingCount=await db.setting.count();assert.equal((await call(aiApi.POST,'POST',aiPath,input)).status,200);assert.equal(await db.setting.count(),settingCount,'AI proposes without writing any design')
  d1.code.js='alert(1)';modelText=JSON.stringify(d1);assert.equal((await call(aiApi.POST,'POST',aiPath,input)).status,422)
  assert.equal((await call(aiApi.POST,'POST',aiPath,null)).status,400)
  disabled=true;assert.equal(await surface.resolveSurfaceTemplate('movie',7),null);assert.equal(await themes.resolveEntryLayout('post',98765,{route:'post'}),null)
  assert.equal((await paste(pageId,link.body.reference)).status,404)
  assert.equal((await call(draftApi.PUT,'PUT','/api/admin/builder/draft',{pageId,doc:d2})).status,404);assert.equal((await call(aiApi.POST,'POST',aiPath,input)).status,404)
  console.log('Visual studio PostgreSQL: exact-revision concurrent claims, strict audit rollback, history, conditional draft clearing, new/archived post opt-in, scoped surface conditions/duplicate, module-off preservation, exact permissions/Origin and proposal-only AI passed.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{try{for(const id of templateIds)await themes.deleteThemeTemplate(id);await db.setting.deleteMany({where:{OR:[{key:builder.builderKey(stamp)},...builder.allBuilderDrafts(stamp)]}});await db.contentRevision.deleteMany({where:{OR:[{entityType:builder.builderHistoryType(stamp)},...templateIds.map(id=>({entityType:builder.builderHistoryType(id)}))]}});await db.auditLog.deleteMany({where:{actorEmail:{startsWith:stamp}}});await db.user.deleteMany({where:{id:{in:ids}}});await db.role.deleteMany({where:{name:stamp}})}finally{await db.$disconnect()}})
