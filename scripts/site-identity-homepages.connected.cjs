const assert=require('node:assert/strict'),crypto=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{NextRequest}=require('next/server'),loadSource=require('./connected-source-loader.cjs'),db=new PrismaClient(),stamp='owned-site-homes-'+Date.now(),backups=new Map(),createdKeys=new Set()
async function main(){let user,perms=new Set(['settings.manage','cms.pages']),actor
const req=new NextRequest('https://owned.test/api/admin/homepage',{headers:{Origin:'https://owned.test'}})
try{
 for(const key of ['storeEnabled','site.config.v1','theme.templates.v1','page.builder.home','extension.page-builder.state.v1','extension.hosting.state.v1','extension.businesses.state.v1','extension.music.state.v1','extension.cinema.state.v1']){backups.set(key,await db.setting.findUnique({where:{key}}));await db.setting.deleteMany({where:{key}})}
 user=await db.user.create({data:{email:stamp+'@invalid.test',passwordHash:'owned-unused',name:stamp,role:'ADMIN',status:'ACTIVE'}});actor={...user,roleId:null,permissions:null}
 await require('./public-reads.cases.cjs')(db)
 const mocks={'@/platform/database/prisma':{db},'@/platform/cache/kv':{cached:async(k,t,fn)=>fn(),invalidate:async()=>{}},'@/modules/identity/server/access':{currentAdminHasPermission:(user,p)=>!!user&&perms.has(p),requirePerm:async(r,p)=>perms.has(p)?actor:null},'@/modules/site/server/maintenance':{closedSectionPlugins:async()=>new Set()},'@/modules/account/server/item-audience':{audienceClause:async()=>({audienceGroups:''}),opensAudience:async()=>true}},load=loadSource(mocks),store=load('src/modules/site/config/store.ts'),identity=load('src/modules/site/server/identity-settings.ts'),home=load('src/modules/site/server/homepage-settings.ts'),templates=load('src/modules/site/server/theme-templates.ts'),builder=load('src/modules/site/server/builder.ts'),{SPECIALIST_HOMES}=load('src/modules/site/domain/specialist-homes.ts')
 const before={...await store.getSiteConfigFrom(db,true),brand:'هویت اولیه',ownerMetadata:{keep:stamp}};await db.setting.create({data:{key:'site.config.v1',value:JSON.stringify(before)}})
 const identityReq=revision=>new NextRequest('https://owned.test/api/admin/site',{headers:{Origin:'https://owned.test','If-Match':revision}})
 const changed=await identity.patchSiteIdentity(identityReq(identity.siteRevision(before)),{brand:'برند تخصصی',identity:{favicon:'/uploads/favicon.png',shortName:'برند من',themeColor:'#123456'}});assert.equal(changed.config.brand,'برند تخصصی');assert.deepEqual(changed.config.ownerMetadata,before.ownerMetadata);assert.deepEqual(changed.config.sections,before.sections)
 await assert.rejects(identity.patchSiteIdentity(identityReq(identity.siteRevision(before)),{brand:'ویرایش قدیمی'}));await assert.rejects(identity.patchSiteIdentity(identityReq(changed.revision),{identity:{favicon:'javascript:bad()'}}));assert.equal((await store.getSiteConfigFrom(db,true)).brand,'برند تخصصی')
 const parallel=await Promise.allSettled([identity.patchSiteIdentity(identityReq(changed.revision),{logo:'/uploads/one.png'}),identity.patchSiteIdentity(identityReq(changed.revision),{copyright:{fa:'حق محفوظ',en:''}})]);assert.equal(parallel.filter(r=>r.status==='fulfilled').length,1)
 const fresh=await store.getSiteConfigFrom(db,true),failLoad=loadSource({...mocks,'@/platform/audit/server':{auditAdminStrict:async()=>{throw Error('owned audit failure')}}});await assert.rejects(failLoad('src/modules/site/server/identity-settings.ts').patchSiteIdentity(identityReq(identity.siteRevision(fresh)),{brand:'نباید ذخیره شود'}),/owned audit failure/);assert.deepEqual(await store.getSiteConfigFrom(db,true),fresh)
 const {doc,col,sec,w}=load('src/modules/site/domain/builder-template-kit.ts'),original=doc([sec([col([w('heading',{level:'h1',text:'طرح اصلی محفوظ'})])])]);await builder.saveBuilderDoc('home',original,actor);const originalRaw=(await db.setting.findUniqueOrThrow({where:{key:builder.builderKey('home')}})).value
 const drafts=await Promise.all([home.createHomepageDraft(req,SPECIALIST_HOMES[0].id),home.createHomepageDraft(req,SPECIALIST_HOMES[1].id)]);for(const result of drafts){assert(result.createdId);createdKeys.add(builder.builderKey(result.createdId));assert.equal(result.selectedId,null)}assert.equal((await templates.listThemeTemplates()).length,2,'concurrent first index creation preserves both designs')
 let state=await home.homepageSettings(req);const first=state.templates.find(t=>t.id===drafts[0].createdId),second=state.templates.find(t=>t.id===drafts[1].createdId);await db.setting.create({data:{key:'extension.hosting.state.v1',value:'{"enabled":true,"settings":{}}'}})
 state=await home.selectHomepage(req,{revision:state.revision,templateId:first.id});assert.equal(state.selectedId,first.id);assert.equal((await templates.resolvePlacedPage('home')).meta.id,first.id);assert.equal((await db.setting.findUniqueOrThrow({where:{key:builder.builderKey('home')}})).value,originalRaw)
 await assert.rejects(home.selectHomepage(req,{revision:'old',templateId:second.id}),e=>e.status===409)
 {
  const api=load('src/modules/site/server/http/theme/templates.ts')
  const {templateDeadline}=load('src/modules/site/server/theme-index.ts')
  const update=async(body,status=200)=>{
   const response=await api.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates',{method:'PATCH',
    headers:{Origin:'https://owned.test','Content-Type':'application/json'},body:JSON.stringify({id:first.id,...body})}))
   assert.equal(response.status,status,await response.clone().text())
   return (await response.json()).template
  }
  const startsAt=new Date(Date.now()+3600000).toISOString(),endsAt=new Date(Date.now()-3600000).toISOString()
  const initial=await templates.getThemeTemplate(first.id)
  const weekly={days:[0,1,2,3,4,5,6],offset:0,timeZone:'UTC',from:0,until:0}
  const tomorrow=new Date(Date.now()+86400000).getUTCDay()
  const offDay={...weekly,days:[tomorrow]}
  await update({window:{weekly}},400)
  await update({expectedUpdatedAt:initial.updatedAt,window:{weekly:{...weekly,days:[]}}},400)
  await update({window:{startsAt}},400)
  await update({expectedUpdatedAt:initial.updatedAt,window:{startsAt,endsAt}},400)
  perms.delete('settings.manage')
  await update({expectedUpdatedAt:initial.updatedAt,window:{startsAt}},403)
  await update({expectedUpdatedAt:initial.updatedAt,window:{weekly}},403)
  perms.add('settings.manage')
  const future=await update({expectedUpdatedAt:initial.updatedAt,window:{startsAt}})
  assert.equal(await templates.resolvePlacedPage('home'),null)
  assert.equal(await templateDeadline(),Date.parse(startsAt))
  assert.equal((await home.homepageSettings(req)).selectedId,first.id)
  await update({expectedUpdatedAt:initial.updatedAt,window:null},409)
  const past=await update({expectedUpdatedAt:future.updatedAt,window:{endsAt}})
  assert.equal(await templates.resolvePlacedPage('home'),null)
  assert.equal(await templateDeadline(),undefined)
  const restored=await update({expectedUpdatedAt:past.updatedAt,window:null})
  assert.equal(restored.window,undefined)
  assert.equal((await templates.resolvePlacedPage('home')).meta.id,first.id)
  const recurring=await update({expectedUpdatedAt:restored.updatedAt,window:{weekly:offDay}})
  assert.deepEqual(recurring.window.weekly,offDay)
  assert.equal(await templates.resolvePlacedPage('home'),null)
  const midnight=new Date()
  midnight.setUTCHours(24,0,0,0)
  assert.equal(await templateDeadline(),midnight.getTime())
  await update({expectedUpdatedAt:restored.updatedAt,window:{weekly}},409)
  const cleared=await update({expectedUpdatedAt:recurring.updatedAt,window:null})
  assert.equal(cleared.window,undefined)
  const liveWindow={startsAt:endsAt,endsAt:startsAt}
  const campaign=async(id,action='campaign',destination='home')=>home.selectHomepage(req,{
   destination,templateId:id,action,revision:(await home.homepageSettings(req)).revision})
  const backup=await templates.duplicateThemeTemplate(first.id,actor)
  createdKeys.add(builder.builderKey(backup.id))
  await assert.rejects(campaign(backup.id),e=>e.status===400)
  await templates.updateThemeTemplate(backup.id,{window:{weekly}})
  await assert.rejects(campaign(backup.id),e=>e.status===400)
  await templates.updateThemeTemplate(backup.id,{window:{...liveWindow,weekly:offDay}})
  await assert.rejects(campaign(backup.id,'campaign','blog'),e=>e.status===403)
  await assert.rejects(campaign(backup.id,'campaign','feed'),e=>e.status===400)
  const scheduled=await campaign(backup.id)
  assert.equal(scheduled.selectedId,first.id)
  assert.equal((await templates.resolvePlacedPage('home')).meta.id,first.id)
  await templates.updateThemeTemplate(backup.id,{window:{...liveWindow,weekly}})
  assert.deepEqual((await templates.getThemeTemplate(backup.id)).window.weekly,weekly)
  console.log('Recurring template schedule passed: invalid, unauthorized, stale, deadline, home fallback and bounded campaign')
  assert.equal((await templates.resolvePlacedPage('home')).meta.id,backup.id)
  await assert.rejects(templates.updateThemeTemplate(backup.id,{window:null}))
  await assert.rejects(templates.updateThemeTemplate(backup.id,{placement:{kind:'shop'}}))
  await templates.updateThemeTemplate(second.id,{window:liveWindow})
  await assert.rejects(campaign(second.id),e=>e.status===409)
  assert.equal((await templates.getThemeTemplate(second.id)).status,'draft')
  const between={startsAt,endsAt:new Date(Date.parse(startsAt)+3600000).toISOString()}
  await templates.updateThemeTemplate(second.id,{window:between})
  await campaign(second.id)
  await assert.rejects(templates.updateThemeTemplate(second.id,{window:liveWindow}),e=>e.status===409)
  assert.equal((await templates.resolvePlacedPage('home')).meta.id,backup.id)
  await campaign(backup.id,'cancel-campaign')
  assert.equal((await templates.resolvePlacedPage('home')).meta.id,first.id)
  assert.equal((await templates.getThemeTemplate(backup.id)).status,'draft')
  assert.equal((await templates.getThemeTemplate(backup.id)).placement.kind,'none')
  await templates.updateThemeTemplate(second.id,{status:'draft'})
  assert.equal((await templates.getThemeTemplate(second.id)).campaign,undefined)
  await templates.updateThemeTemplate(second.id,{window:null})
  await templates.deleteThemeTemplate(backup.id)
  state=await home.homepageSettings(req)
 }
 const stale=state;await templates.updateThemeTemplate(second.id,{name:'نام تازه'});await assert.rejects(home.selectHomepage(req,{revision:stale.revision,templateId:second.id}),e=>e.status===409)
 state=await home.homepageSettings(req);await Promise.all([templates.updateThemeTemplate(second.id,{name:'تغییر هم‌زمان محفوظ'}),home.selectHomepage(req,{revision:state.revision,templateId:null}).catch(e=>{assert.equal(e.status,409)})]);assert.equal((await templates.getThemeTemplate(second.id)).name,'تغییر هم‌زمان محفوظ')
 state=await home.homepageSettings(req);state=await home.selectHomepage(req,{revision:state.revision,templateId:second.id});assert.equal(state.selectedId,second.id);assert.equal((await templates.getThemeTemplate(first.id)).placement.kind,'none');assert(await builder.getBuilderDoc(first.id))
 const faultHome=failLoad('src/modules/site/server/homepage-settings.ts');await assert.rejects(faultHome.selectHomepage(req,{revision:state.revision,templateId:first.id}),/owned audit failure/);assert.equal((await home.homepageSettings(req)).selectedId,second.id)
 state=await home.homepageSettings(req);state=await home.selectHomepage(req,{revision:state.revision,templateId:null});assert.equal(state.selectedId,null);assert.equal(await templates.resolvePlacedPage('home'),null);assert.equal((await db.setting.findUniqueOrThrow({where:{key:builder.builderKey('home')}})).value,originalRaw)
 const api=load('src/modules/site/server/http/admin/homepage.ts')
 const exactDraft=async(destination,sample,status=200,origin=true,copyRevision,starter)=>{
  const response=await api.POST(new NextRequest(req.url,{method:'POST',headers:{'Content-Type':'application/json',
   ...(origin?{Origin:'https://owned.test'}:{})},body:JSON.stringify({action:'entry-draft',destination,sample,
   copyRevision,starter,status:'published',conditions:[{mode:'include',target:'all'}]})}))
  assert.equal(response.status,status,await response.clone().text())
  if(status!==200)return
  const state=await response.json(),meta=state.templates.find(t=>t.id===state.createdId)
  assert.ok(meta)
  createdKeys.add(builder.builderKey(meta.id))
  assert.equal(meta.status,'draft')
  assert.equal(meta.placement.kind,'none')
  assert.ok((await builder.getBuilderDoc(meta.id)).sections.length)
  return meta
 }
 await exactDraft('home','entry:1',400)
 await exactDraft('surface-content-page','entry:1',403,false)
 await exactDraft('surface-content-page','all',400)
 await exactDraft('surface-movie','entry:1',403)
 const itemDesigns=async(samples,designsFor,status=200)=>{
  const response=await api.GET(new NextRequest(req.url+'?'+new URLSearchParams({samples,designsFor})))
  assert.equal(response.status,status,await response.clone().text())
  if(status!==200)return
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const {options}=await response.json()
  assert.equal(options.length,1)
  const result=options[0]
  for(const item of [result.active,...result.specific].filter(Boolean)){
   assert.deepEqual(Object.keys(item).sort(),['id','name','status'])
  }
  return result
 }
 await itemDesigns('surface-movie','entry:1',403)
 await itemDesigns('surface-content-page','entry:0',400)
 const publicSamples=async(samples,q='',status=200)=>{
  const response=await api.GET(new NextRequest(req.url+'?'+new URLSearchParams({samples,q})))
  assert.equal(response.status,status,await response.clone().text())
  if(status!==200)return
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  return (await response.json()).options
 }
 await publicSamples('home','',400)
 await publicSamples('surface-movie','',403)
 await publicSamples('surface-content-page','x'.repeat(81),400)
 perms.delete('settings.manage')
 await publicSamples('surface-content-page','',403)
 perms.add('settings.manage')
 const choose=(destination,id,revision,origin=true)=>api.PUT(new NextRequest(req.url,{method:'PUT',headers:{'Content-Type':'application/json',...(origin?{Origin:'https://owned.test'}:{})},body:JSON.stringify({destination,templateId:id,revision})}))
 assert.equal((await choose('music',second.id,state.revision,false)).status,403)
 assert.equal((await choose('music',second.id,state.revision)).status,403)
 assert.equal((await choose('invalid',second.id,state.revision)).status,400)
 perms.add('music.manage')
 let result=await choose('music',second.id,state.revision)
 assert.equal(result.status,200,await result.clone().text())
 assert.equal((await templates.resolvePlacedPage('section','music')).meta.id,second.id)
 assert.equal(await templates.resolvePlacedPage('home'),null)
 state=await result.json()
 assert.equal((await choose('home',second.id,state.revision)).status,409,'cannot steal another destination')
 result=await choose('feed',first.id,state.revision)
 assert.equal(result.status,200)
 assert.equal((await templates.resolvePlacedPage('section','feed')).meta.placement.frame,true)
 const frame=loadSource({...mocks,'@/i18n/server':{getServerLocale:async()=>'fa'},'@/components/content/builder/BuilderRenderer':()=>null})('src/modules/site/server/pages/section/SectionFrame.tsx').default
 const props={slug:'feed',enabled:true,children:'native-tool'}
 assert.equal(await frame({...props,enabled:false}),'native-tool')
 const beforeFrame=await frame(props)
 assert.equal(beforeFrame.props.children[1],'native-tool','no slot retains the native tool below the design')
 const slotDoc=doc([sec([col([w('surface-content',{})])])])
 await builder.saveBuilderDoc(first.id,slotDoc,actor)
 const embedded=await frame(props)
 assert.equal(embedded.props.children[0].props.slots['surface-content'],'native-tool')
 assert.equal(embedded.props.children[0].props.preserveListing,true,'the renderer must recheck the slot after linked styles resolve')
 assert.equal(embedded.props.children[1],false)
 const hiddenSlot=structuredClone(slotDoc)
 hiddenSlot.sections[0].columns[0].widgets[0].style.hideOn='mobile'
 await builder.saveBuilderDoc(first.id,hiddenSlot,actor)
 const renderer=(await frame(props)).props.children[0].props
 const {ownerSurfaceDoc}=load('src/modules/site/domain/builder-surfaces')
 assert.equal(renderer.slots['surface-content'],'native-tool')
 assert.equal(load('src/modules/site/domain/builder').docHasSlotWidget(ownerSurfaceDoc(renderer.doc,renderer.preserveListing?'listing':false),'surface-content'),false)
 assert.equal(renderer.doc.sections[0].columns[0].widgets[0].style.hideOn,'mobile')
 await builder.saveBuilderDoc(first.id,slotDoc,actor)
 await db.setting.create({data:{key:'extension.page-builder.state.v1',value:'{"enabled":false,"settings":{}}'}})
 assert.equal(await frame(props),'native-tool')
 await db.setting.delete({where:{key:'extension.page-builder.state.v1'}})
 assert.equal((await frame(props)).props.children[0].props.slots['surface-content'],'native-tool')
 assert.equal((await choose('music',null,state.revision)).status,409)
 state=await result.json()
 result=await choose('music',null,state.revision)
 assert.equal(result.status,200)
 assert.equal(await templates.resolvePlacedPage('section','music'),null)
 assert.equal((await templates.resolvePlacedPage('section','feed')).meta.id,first.id)
 assert(await builder.getBuilderDoc(second.id))
 state=await (await choose('feed',null,(await result.json()).revision)).json()
 assert.equal(await templates.resolvePlacedPage('section','feed'),null)
 assert(await builder.getBuilderDoc(first.id))
 const {resolveSurfaceTemplate}=load('src/modules/site/server/builder-surfaces.ts')
 const {BUILDER_SURFACES,surfacePreset}=load('src/modules/site/domain/builder-surfaces.ts')
 const {SURFACE_PRESETS}=load('src/modules/site/domain/builder-surface-presets.ts')
 const surfaceDraft=async(surface,design= SURFACE_PRESETS.find(p=>p.id===surfacePreset(surface)).doc)=>{
  const meta=await templates.createThemeTemplate({type:'surface',surface,name:stamp+' '+surface,doc:design},actor)
  createdKeys.add(builder.builderKey(meta.id))
  return meta.id
 }
 const select=async(surface,id,status=200)=>{
  const latest=await home.homepageSettings(req)
  const response=await choose('surface-'+surface,id,latest.revision)
  assert.equal(response.status,status,await response.clone().text())
  return response.json()
 }
 const entry=await surfaceDraft('movie'),target=await surfaceDraft('movie'),other=await surfaceDraft('movie')
 await templates.updateThemeTemplate(entry,{status:'published',conditions:[{mode:'include',target:'entry:7'}]})
 assert(!(await home.homepageSettings(req)).templates.some(t=>t.id===entry))
 await select('movie',target,403)
 for(const p of ['cinema.manage','games.manage','software.manage'])perms.add(p)
 await select('movie',entry,409)
 await select('series',target,404)
 await select('movie',first.id,404)
 await select('dashboard',await surfaceDraft('dashboard',original),409)
 const active=await select('movie',target)
 const movieState=active.destinations.find(d=>d.id==='surface-movie')
 assert.equal(movieState.selectedId,target);assert.equal(movieState.exceptions,1)
 assert.equal((await resolveSurfaceTemplate('movie',7)).meta.id,entry)
 assert.equal((await resolveSurfaceTemplate('movie',8)).meta.id,target)
 assert.deepEqual(await builder.activePagePermissions(target),['cinema.manage'])
 await assert.rejects(templates.updateThemeTemplate(other,{status:'published'}),/جایگاه/)
 await assert.rejects(faultHome.selectHomepage(req,{destination:'surface-movie',revision:active.revision,templateId:other}),/owned audit failure/)
 assert.equal((await resolveSurfaceTemplate('movie',8)).meta.id,target)
 await select('movie',other)
 assert.equal((await choose('surface-movie',null,active.revision)).status,409)
 assert.equal((await templates.getThemeTemplate(target)).status,'draft')
 assert(await builder.getBuilderDoc(target))
 assert.equal((await resolveSurfaceTemplate('movie',7)).meta.id,entry)
 assert.equal((await resolveSurfaceTemplate('movie',8)).meta.id,other)
 await builder.saveBuilderDoc(entry,load('src/modules/site/domain/builder.ts').emptyDoc(),actor)
 assert.equal((await resolveSurfaceTemplate('movie',7)).meta.id,other,'missing exact body falls back to default')
 await builder.saveBuilderDoc(entry,slotDoc,actor)
 await templates.updateThemeTemplate(target,{status:'published',conditions:[{mode:'include',target:'all'},{mode:'exclude',target:'entry:9'}]})
 assert((await home.homepageSettings(req)).destinations.find(d=>d.id==='surface-movie').conflict)
 await select('movie',null,409)
 await templates.updateThemeTemplate(target,{status:'draft'})
 await select('movie',null)
 assert.equal((await resolveSurfaceTemplate('movie',7)).meta.id,entry)
 assert.equal(await resolveSurfaceTemplate('movie',8),null)
 const themeApi=load('src/modules/site/server/http/theme/templates.ts')
 const pageFrame=await surfaceDraft('content-page'),specificFrame=await surfaceDraft('content-page')
 const pageSlug=stamp+'-frame',draftSlug=pageSlug+'-draft'
 try{
  const page=await db.page.create({data:{title:stamp,slug:pageSlug,status:'PUBLISHED',content:'original page'}})
  const hidden=await db.page.create({data:{title:stamp,slug:draftSlug,status:'DRAFT'}})
  const {resolvePreviewTarget}=load('src/modules/site/server/builder-preview-admin.ts')
  const {detailOptions}=load('src/modules/site/server/preview-samples.ts')
  const key='entry:'+page.id
  const exact=await templates.updateThemeTemplate(specificFrame,{status:'published',conditions:[{mode:'include',target:key}]})
  await select('content-page',pageFrame)
  assert.deepEqual(await builder.activePagePermissions(pageFrame),['cms.pages'])
  assert.equal((await resolveSurfaceTemplate('content-page',page.id)).meta.id,specificFrame)
  assert.equal((await resolveSurfaceTemplate('content-page',hidden.id)).meta.id,pageFrame)
  // Removing the exact rule must reveal the shared page design without
  // rewriting either design or the native page. Removing both restores native.
  await templates.updateThemeTemplate(specificFrame,{status:'draft'})
  assert.equal((await resolveSurfaceTemplate('content-page',page.id)).meta.id,pageFrame)
  await select('content-page',null)
  assert.equal(await resolveSurfaceTemplate('content-page',page.id),null)
  assert.equal((await db.page.findUniqueOrThrow({where:{id:page.id}})).content,'original page')
  await select('content-page',pageFrame)
  await templates.updateThemeTemplate(specificFrame,{status:'published'})
  assert.equal((await resolveSurfaceTemplate('content-page',page.id)).meta.id,specificFrame)
  const preview=await resolvePreviewTarget(pageFrame,key)
  assert.equal(preview.sample,pageSlug)
  assert.equal(preview.contentPageId,page.id)
  const publicOption={key,title:stamp,path:'/p/'+encodeURIComponent(pageSlug)}
  assert.deepEqual(await detailOptions(exact),[publicOption])
  await db.page.createMany({data:Array.from({length:40},(_,i)=>({
   title:stamp+' recent',slug:stamp+'-recent-'+i,status:'PUBLISHED',updatedAt:new Date(Date.now()+10000),
  }))})
  assert(!(await publicSamples('surface-content-page')).some(item=>item.key===key))
  assert.deepEqual(await publicSamples('surface-content-page',pageSlug),[publicOption])
  const editorSamples=async(pageId,sample)=>{
   const api=load('src/modules/site/server/http/admin/page-builder/route.ts')
   const params=new URLSearchParams({pageId,sample})
   const response=await api.GET(new NextRequest('https://owned.test/api/admin/page-builder?'+params))
   assert.equal(response.status,200)
   return (await response.json()).meta.detailOptions
  }
  const automatic=await editorSamples(pageFrame,'')
  assert.equal(automatic.length,40)
  assert.deepEqual(await editorSamples(pageFrame,key),[...automatic,publicOption])
  assert.deepEqual(await editorSamples(pageFrame,automatic[0].key),automatic)
  assert.deepEqual(await editorSamples(specificFrame,automatic[0].key),[publicOption])
  assert.deepEqual(await editorSamples(pageFrame,'entry:'+hidden.id),automatic)
  const beforeDraft=await templates.listThemeTemplates()
  await exactDraft('surface-content-page','entry:'+hidden.id,409)
  await assert.rejects(faultHome.createEntryDraft(req,{destination:'surface-content-page',sample:key}),/owned audit failure/)
  assert.deepEqual(await templates.listThemeTemplates(),beforeDraft)
  const scoped=await exactDraft('surface-content-page',key)
  assert.deepEqual(scoped.conditions,[{mode:'include',target:key}])
  assert.equal(scoped.surface,'content-page')
  assert.equal((await resolvePreviewTarget(scoped.id)).sample,pageSlug)
  const found=await itemDesigns('surface-content-page',key)
  assert.equal(found.active.id,specificFrame)
  assert.deepEqual(found.specific.map(t=>t.id),[scoped.id])
  await itemDesigns('surface-content-page','entry:'+hidden.id,409)
  await templates.updateThemeTemplate(specificFrame,{status:'draft'})
  const inherited=await itemDesigns('surface-content-page',key)
  assert.equal(inherited.active.id,pageFrame)
  assert.deepEqual(new Set(inherited.specific.map(t=>t.id)),new Set([scoped.id,specificFrame]))
  const copyPage=(revision,status=200)=>exactDraft('surface-content-page',key,status,true,revision)
  assert.match(inherited.copyRevision,/^[0-9a-f]{64}$/)
  const beforeCopies=await templates.listThemeTemplates()
  await copyPage(found.copyRevision,409)
  await copyPage(null,409)
  await builder.saveBuilderDoc(pageFrame,slotDoc,actor)
  await copyPage(inherited.copyRevision,409)
  assert.deepEqual(await templates.listThemeTemplates(),beforeCopies)
  const current=await itemDesigns('surface-content-page',key)
  const source=await builder.readBuilderState(pageFrame)
  const copy=await copyPage(current.copyRevision)
  assert.deepEqual(copy.conditions,[{mode:'include',target:key}])
  assert.deepEqual(await builder.getBuilderDoc(copy.id),source.doc)
  assert.deepEqual(await builder.readBuilderState(pageFrame),source)
  assert.deepEqual((await templates.listThemeTemplates()).filter(t=>t.id!==copy.id),beforeCopies)
  assert.equal((await resolveSurfaceTemplate('content-page',page.id)).meta.id,pageFrame)
  await templates.updateThemeTemplate(specificFrame,{status:'published'})
  assert.equal((await resolveSurfaceTemplate('content-page',page.id)).meta.id,specificFrame)
  assert.equal((await resolveSurfaceTemplate('content-page',hidden.id)).meta.id,pageFrame)
  assert.deepEqual(await publicSamples('surface-content-page',draftSlug),[])
  const ruleLookup=async(params,status=200)=>{
   const res=await themeApi.GET(new NextRequest('https://owned.test/api/admin/theme-templates?'+new URLSearchParams(params)))
   assert.equal(res.status,status)
   if(status===200){assert.equal(res.headers.get('cache-control'),'private, no-store');return res.json()}
  }
  const selected={browseScope:'content-page',selected:String(page.id)}
  perms.delete('settings.manage')
  await ruleLookup(selected,403)
  perms.add('settings.manage')
  await ruleLookup({forumScope:'content-page'},400)
  await ruleLookup({...selected,selected:'1.2'},400)
  await ruleLookup({browseScope:'account'},400)
  const pinned=(await ruleLookup(selected)).options
  assert.equal(pinned.length,41)
  assert.deepEqual(pinned[0],{id:page.id,title:stamp,slug:pageSlug})
  assert.deepEqual((await ruleLookup({...selected,q:draftSlug})).options,[pinned[0]])
  const labels=async()=> (await ruleLookup({browseLabels:'1'})).ruleLabels['content-page:'+key]
  assert.equal(await labels(),stamp)
  const {recordSamples}=load('src/modules/site/server/preview-samples.ts')
  assert.equal((await recordSamples('content-page',{ids:pinned.map(item=>item.id)})).length,41)
  assert.equal((await resolvePreviewTarget(pageFrame,key)).sample,pageSlug)
  const excluded={...exact,conditions:[{mode:'include',target:'all'},{mode:'exclude',target:key}]}
  const {availableDetails}=load('src/modules/site/server/preview-samples.ts')
  assert.deepEqual(await availableDetails(excluded,{choice:key}),[])
  assert.deepEqual(await availableDetails(excluded,{query:pageSlug}),[])
  assert.deepEqual(await detailOptions({...exact,conditions:[{mode:'include',target:'all'},{mode:'exclude',target:key}]}).then(opts=>opts.filter(o=>o.key===key)),[])
  assert.equal((await resolvePreviewTarget(pageFrame,'entry:'+hidden.id)).sample,null)
  assert.equal((await resolvePreviewTarget(String(hidden.id))).slug,draftSlug)
  await db.page.update({where:{id:page.id},data:{status:'DRAFT'}})
  assert.deepEqual((await ruleLookup({...selected,q:pageSlug})).options,[])
  assert.equal(await labels(),undefined)
  assert.deepEqual(await publicSamples('surface-content-page',pageSlug),[])
  assert.deepEqual(await editorSamples(pageFrame,key),automatic)
  assert.equal((await resolvePreviewTarget(pageFrame,key)).sample,null)
  assert.equal((await resolvePreviewTarget(specificFrame,key)).sample,null)
  assert.deepEqual(await detailOptions(exact),[])
  await select('content-page',null)
  assert.equal((await resolveSurfaceTemplate('content-page',page.id)).meta.id,specificFrame)
  assert.equal((await db.page.findUniqueOrThrow({where:{id:page.id}})).content,'original page')
 }finally{
  await db.page.deleteMany({where:{slug:{startsWith:stamp+'-recent-'},title:stamp+' recent'}})
  await db.page.deleteMany({where:{slug:{in:[pageSlug,draftSlug]},title:stamp}})
 }
 const {resolvePreviewTarget}=load('src/modules/site/server/builder-preview-admin.ts')
 const {detailOptions}=load('src/modules/site/server/preview-samples.ts')
 const builderApi=load('src/modules/site/server/http/admin/page-builder/route.ts')
 const lookupSample=async(pageId,sampleQuery,status=200)=>{
  const params=new URLSearchParams({pageId,sampleQuery})
  const response=await builderApi.GET(new NextRequest('https://owned.test/api/admin/page-builder?'+params))
  assert.equal(response.status,status,await response.clone().text())
  if(status===200)return (await response.json()).options
 }
 // Resolve category designs by owner and exact term ID. Preview needs the full nested URL.
 const categoryIds=[]
 try{
  const terms=[]
  for(const taxonomy of ['cinema','music','games','software','music-language']){
   const parent=await db.taxonomyTerm.create({data:{taxonomy,name:stamp,slug:stamp}})
   categoryIds.push(parent.id)
   const child=await db.taxonomyTerm.create({data:{taxonomy,name:'زیردسته',slug:'هنر',parentId:parent.id}})
   categoryIds.push(child.id)
   terms.push({taxonomy,parent,child})
  }
  for(const {taxonomy,parent,child} of terms){
   const language=taxonomy==='music-language'
   const scope=language?'browse-music-language':'browse-'+taxonomy+'-category'
   const permission=language?'music.manage':taxonomy+'.manage'
   const base=language?'/music/language/':'/'+taxonomy+'/category/'
   const id=await surfaceDraft(scope),custom=await surfaceDraft(scope)
   const foreignTerm=terms.find(item=>language?item.taxonomy==='music':item.taxonomy==='music-language')
   const key='entry:'+child.id,foreign='entry:'+foreignTerm.child.id
   const slug=stamp+'/'+encodeURIComponent(child.slug)
   const change=async(body,status=200)=>{
    const res=await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates',{method:'PATCH',
     headers:{Origin:'https://owned.test','Content-Type':'application/json'},body:JSON.stringify({id:custom,...body})}))
    assert.equal(res.status,status,await res.clone().text())
   }
   const conditions=[{mode:'include',target:key}]
   await change({conditions:[{mode:'include',target:foreign}]},400)
   await change({conditions})
   const meta=await templates.getThemeTemplate(custom)
   assert.deepEqual(await detailOptions(meta),[{key,title:stamp+' / زیردسته',path:base+slug}])
   assert.equal((await resolvePreviewTarget(custom,key)).sample,slug)
   assert.equal((await resolvePreviewTarget(id,foreign)).sample,null)
   const params=new URLSearchParams({browseScope:scope,q:'nomatch'+stamp,selected:String(child.id)})
   const lookup=await themeApi.GET(new NextRequest('https://owned.test/api/admin/theme-templates?'+params))
   assert.equal(lookup.status,200)
   assert.deepEqual((await lookup.json()).options.map(row=>row.id),[child.id])
   perms.delete(permission)
   await select(scope,id,403)
   await change({status:'published'},403)
   perms.add(permission)
   await select(scope,id)
   await change({status:'published'})
   assert.equal((await resolveSurfaceTemplate(scope,child.id)).meta.id,custom)
   assert.equal((await resolveSurfaceTemplate(scope,parent.id)).meta.id,id)
   assert.equal(await resolveSurfaceTemplate(language?'browse-music-languages':'browse-'+taxonomy,child.id),null)
   if(language){
    assert.equal(await resolveSurfaceTemplate('browse-music-category',child.id),null)
    const directory=await surfaceDraft('browse-music-languages')
    const filler=Array.from({length:41},(_,i)=>({taxonomy,name:stamp+'-'+i,slug:stamp+'-'+i,sortOrder:-100}))
    const rows=await db.taxonomyTerm.createManyAndReturn({data:filler,select:{id:true}})
    categoryIds.push(...rows.map(row=>row.id))
    assert(!(await detailOptions(await templates.getThemeTemplate(id))).some(item=>item.key===key))
    assert.deepEqual(await lookupSample(id,child.slug),[{key,title:stamp+' / زیردسته',path:base+slug}])
    assert.equal((await resolvePreviewTarget(id,key)).sample,slug)
    assert.deepEqual(await lookupSample(custom,stamp),[])
    await lookupSample(directory,child.slug,404)
    perms.delete('settings.manage')
    await lookupSample(id,child.slug,403)
    perms.add('settings.manage')
    await lookupSample(id,'x'.repeat(81),400)
    perms.delete('music.manage')
    await select('browse-music-languages',directory,403)
    perms.add('music.manage')
    await select('browse-music-languages',directory)
    assert.equal((await resolveSurfaceTemplate('browse-music-languages',0)).meta.id,directory)
    assert.equal((await resolveSurfaceTemplate(scope,child.id)).meta.id,custom)
    assert.equal((await resolveSurfaceTemplate(scope,parent.id)).meta.id,id)
    await select('browse-music-languages',null)
   }
   await change({status:'draft'})
   assert.equal((await resolveSurfaceTemplate(scope,child.id)).meta.id,id)
   await change({conditions:[{mode:'include',target:'all'},{mode:'exclude',target:key}]})
   assert.equal((await resolvePreviewTarget(custom,key)).sample,null)
   if(language)assert.deepEqual(await lookupSample(custom,child.slug),[])
   await select(scope,null)
   assert.equal(await resolveSurfaceTemplate(scope,child.id),null)
  }
 }finally{
  await db.taxonomyTerm.deleteMany({where:{id:{in:categoryIds}}})
 }
 await require('./site-collections.cases.cjs')({
  db,stamp,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,
 })
 await require('./site-software-releases.cases.cjs')({
  db,stamp,load,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,
 })
 await require('./site-forum-archives.cases.cjs')({
  db,stamp,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,
 })
 await require('./site-public-members.cases.cjs')({
  db,stamp,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,
 })
 await require('./site-business-designs.cases.cjs')({
  db,stamp,actor,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,
 })
 await require('./site-post-prompt-designs.cases.cjs')({
  db,stamp,load,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,
 })
 const scopedDrafts=new Map()
 for(const scope of ['browse-forum-category','browse-forum-tag']){
  const id=await surfaceDraft(scope)
  scopedDrafts.set(scope,id)
  await select(scope,id,403)
 }
 const forumCategory=await db.forumCategory.create({data:{slug:stamp,title:stamp}})
 const vip=await db.forumCategory.create({data:{slug:stamp+'-vip',title:stamp+'-vip',access:'MEMBERS'}})
 const tags=[]
 try{
  for(const [index,cat,listed] of [[0,forumCategory,true],[1,vip,true],[2,forumCategory,false]]){
   const name='s'+stamp.slice(-12)+'-'+index
   const tag=await db.forumTag.create({data:{name}})
   tags.push(tag)
   await db.forumThread.create({data:{categoryId:cat.id,userId:user.id,title:stamp,listed,tags:{create:{tagId:tag.id}}}})
  }
  await require('./site-forum-topics.cases.cjs')({
   db,stamp,user,load,perms,surfaceDraft,select,themeApi,lookupSample,resolvePreviewTarget,resolveSurfaceTemplate,forumCategory,vip,
  })
  for(const [scope,id] of scopedDrafts){
   const byTag=scope==='browse-forum-tag'
   const meta=await templates.getThemeTemplate(id)
   const options=await detailOptions(meta)
   const key='entry:'+(byTag?tags[0].id:forumCategory.id)
   const optionId=Number(key.slice(6))
   const lookup=async(query,selected='')=>{
    const params=new URLSearchParams({forumScope:scope,q:query,selected})
    const res=await themeApi.GET(new NextRequest('https://owned.test/api/admin/theme-templates?'+params))
    assert.equal(res.status,200)
    return (await res.json()).options
   }
   const ruleLabels=async()=> (await (await themeApi.GET(new NextRequest('https://owned.test/api/admin/theme-templates?forumLabels=1'))).json()).ruleLabels
   assert.deepEqual((await lookup(byTag?'#'+tags[0].name:stamp)).map(row=>row.id),[optionId])
   assert.deepEqual((await lookup('nomatch'+stamp,String(optionId))).map(row=>row.id),[optionId])
   const custom=await surfaceDraft(scope)
   const change=async(body,status=200)=>{
    const res=await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates',{method:'PATCH',
     headers:{Origin:'https://owned.test','Content-Type':'application/json'},body:JSON.stringify({id:custom,...body})}))
    assert.equal(res.status,status,await res.clone().text())
   }
   const conditions=[{mode:'include',target:key}]
   await change({status:'published',conditions},403)
   perms.add('forum.moderate')
   await select(scope,id)
   await change({status:'published',conditions,priority:-50})
   assert.equal((await ruleLabels())[scope+':'+key],byTag?'#'+tags[0].name:stamp)
   assert.equal((await resolveSurfaceTemplate(scope,optionId)).meta.id,custom)
   assert.equal((await resolveSurfaceTemplate(scope,0)).meta.id,id)
   assert.equal((await resolveSurfaceTemplate(scope,optionId+1000)).meta.id,id)
   assert.deepEqual((await detailOptions(await templates.getThemeTemplate(custom))).map(row=>row.key),[key])
   await select(scope,null)
   assert.equal((await resolveSurfaceTemplate(scope,optionId)).meta.id,custom)
   assert.equal(await resolveSurfaceTemplate(scope,0),null)
   await select(scope,id)
   await change({status:'draft'})
   assert.equal((await resolveSurfaceTemplate(scope,optionId)).meta.id,id)
   await change({conditions:[{mode:'include',target:'all'},{mode:'exclude',target:key}]})
   assert.equal((await resolvePreviewTarget(custom,key)).sample,null)
   await change({conditions})
   await select(scope,null)
   perms.delete('forum.moderate')
   assert(options.some(item=>item.key===key&&item.title===(byTag?'#'+tags[0].name:stamp)))
   assert.equal(options.find(item=>item.key===key).path,byTag?'/forum/tag/'+tags[0].name:'/forum/c/'+forumCategory.slug)
   assert.equal((await resolvePreviewTarget(id,key)).sample,byTag?tags[0].name:forumCategory.slug)
   for(const hidden of byTag?tags.slice(1):[vip]){
    assert.deepEqual(await lookup('nomatch'+stamp,String(hidden.id)),[])
    await change({conditions:[{mode:'include',target:'entry:'+hidden.id}]},400)
    assert(!options.some(item=>item.key==='entry:'+hidden.id))
    assert.equal((await resolvePreviewTarget(id,'entry:'+hidden.id)).sample,null)
   }
   await db.forumCategory.update({where:{id:forumCategory.id},data:{access:'MEMBERS'}})
   assert.deepEqual(await detailOptions(await templates.getThemeTemplate(custom)),[])
   assert.equal((await ruleLabels())[scope+':'+key],undefined)
   perms.add('forum.moderate')
   await change({status:'published'},400)
   perms.delete('forum.moderate')
   assert.equal((await resolvePreviewTarget(id,key)).sample,null)
   assert.deepEqual(await lookupSample(id,byTag?tags[0].name:stamp),[])
   await db.forumCategory.update({where:{id:forumCategory.id},data:{access:'PUBLIC'}})
  }
 }finally{
  await db.forumThread.deleteMany({where:{userId:user.id,title:stamp}})
  await db.forumTag.deleteMany({where:{id:{in:tags.map(tag=>tag.id)}}})
  await db.forumCategory.deleteMany({where:{id:{in:[forumCategory.id,vip.id]}}})
 }
 // A scoped design must not make a hidden badge or restricted group discoverable.
 for(const [scope,table,path,hidden] of [
  ['browse-forum-badge',db.forumBadge,'/forum/badges/',{enabled:false}],
  ['browse-forum-group',db.forumGroup,'/forum/g/',{visibility:'MEMBERS'}],
 ]){
  const general=await surfaceDraft(scope),specific=await surfaceDraft(scope)
  scopedDrafts.set(scope,general)
  await select(scope,general,403)
  const row=await table.create({data:{slug:stamp,name:stamp+' title'}})
  const key='entry:'+row.id
  const publish=async(status,expected)=>{
   const res=await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates',{method:'PATCH',
    headers:{Origin:'https://owned.test','Content-Type':'application/json'},body:JSON.stringify({
     id:specific,status,conditions:[{mode:'include',target:key}],
    })}))
   assert.equal(res.status,expected,await res.clone().text())
  }
  try{
   await publish('published',403)
   perms.add('forum.moderate')
   await select(scope,general)
   await publish('published',200)
   assert.deepEqual(await lookupSample(general,stamp.toUpperCase()),[{key,title:row.name,path:path+stamp}])
   assert.equal((await resolvePreviewTarget(specific,key)).sample,stamp)
   assert.equal((await resolveSurfaceTemplate(scope,row.id)).meta.id,specific)
   assert.equal((await resolveSurfaceTemplate(scope,row.id+1000)).meta.id,general)
   await publish('draft',200)
   assert.equal((await resolveSurfaceTemplate(scope,row.id)).meta.id,general)
   await table.update({where:{id:row.id},data:hidden})
   assert.deepEqual(await lookupSample(general,stamp),[])
   assert.equal((await resolvePreviewTarget(specific,key)).sample,null)
   await publish('published',400)
   await select(scope,null)
  }finally{
   perms.delete('forum.moderate')
   await table.deleteMany({where:{id:row.id,slug:stamp}})
  }
 }
 const forumDraft=await surfaceDraft('browse-forum-users')
 assert(!(await home.homepageSettings(req)).destinations.some(d=>d.id==='surface-browse-forum-users'))
 await select('browse-forum-users',forumDraft,403)
 perms.add('forum.moderate')
 await select('browse-forum-search',forumDraft,404)
 await require('./studio-browse-copy.cases.cjs')({
  db,req,api,faultHome,actor,perms,templates,builder,load,surfaceDraft,select,createdKeys,resolveSurfaceTemplate,
  closedDuringCopy: id => loadSource({ ...mocks, './maintenance': {
   closedSectionPlugins: async tx => new Set(tx ? [id] : []),
  } })('src/modules/site/server/homepage-settings.ts'),
 })
 for(const surface of BUILDER_SURFACES){
  const id=surface==='browse-forum-users'?forumDraft:scopedDrafts.get(surface)??await surfaceDraft(surface)
  if(surface==='music-history'||surface==='cinema-history'){
   const section=surface.split('-')[0]
   const key='extension.'+section+'.state.v1'
   const publish=target=>themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates',{
    method:'PATCH',headers:{Origin:'https://owned.test','Content-Type':'application/json'},
    body:JSON.stringify({id,status:'published',conditions:[{mode:'include',target}]}),
   }))
   assert.equal((await publish('entry:'+user.id)).status,400)
   assert.equal((await resolvePreviewTarget(id,'entry:'+user.id)).sample,null)
   await db.setting.create({data:{key,value:JSON.stringify({enabled:false,settings:{}})}})
   try{
    await select(surface,id,409)
    assert.equal((await publish('all')).status,409)
   }finally{await db.setting.delete({where:{key}})}
  }
  if(surface==='browse-movie'){
   perms.delete('cinema.manage')
   await select(surface,id,403)
   perms.add('cinema.manage')
   await select('browse-series',id,404)
   assert.equal(await resolveSurfaceTemplate(surface,0),null)
  }
  const sharedPermissions = surface==='celebrity' ? ['cinema.manage','music.manage']
    : surface==='member-profile'||surface==='community-post' ? ['community.moderate']
    : surface==='music-history' ? ['music.manage']
    : surface==='cinema-history' ? ['cinema.manage']
    : surface==='prompt-template' ? ['prompts.manage']
    : surface==='business-profile'||surface==='business-activity' ? ['businesses.manage']
    : surface==='studio' ? ['games.manage','software.manage']
    : surface==='studio-reviews' ? ['games.manage','software.manage','reviews.moderate'] : null
  if(sharedPermissions){
   for(const permission of sharedPermissions){
    perms.delete(permission)
    await select(surface,id,403)
    perms.add(permission)
   }
  }
  await select(surface,id)
  assert.equal((await resolveSurfaceTemplate(surface,0)).meta.id,id)
  if(sharedPermissions)assert.deepEqual(await builder.activePagePermissions(id),sharedPermissions)
  if(surface==='browse-movie'){
   assert.equal(await resolveSurfaceTemplate('browse-series',0),null)
   assert.equal(await resolveSurfaceTemplate('browse-cinema',0),null)
  }
  if(scopedDrafts.has(surface)){
   const otherScope=surface==='browse-forum-category'?'browse-forum-tag':'browse-forum-category'
   assert.equal(await resolveSurfaceTemplate(otherScope,0),null)
   assert.deepEqual(await builder.activePagePermissions(id),['forum.moderate'])
   await select(otherScope,id,404)
  }
  if(surface==='browse-forum-users'){
   assert.equal(await resolveSurfaceTemplate('browse-forum-search',0),null)
   perms.delete('forum.moderate')
   await select(surface,null,403)
   assert.equal((await resolveSurfaceTemplate(surface,0)).meta.id,id)
   perms.add('forum.moderate')
  }
  await select(surface,null)
  assert.equal(await resolveSurfaceTemplate(surface,0),null)
  assert(await builder.getBuilderDoc(id))
 }
 const frameDraft=async type=>{
  const meta=await templates.createThemeTemplate({type,name:stamp+' '+type,doc:slotDoc},actor)
  createdKeys.add(builder.builderKey(meta.id))
  return meta.id
 }
 const setFrame=async(type,id,status=200)=>{
  const response=await choose('frame-'+type,id,(await home.homepageSettings(req)).revision)
  assert.equal(response.status,status,await response.clone().text())
  return response.json()
 }
 const {POST_TEMPLATES,PRODUCT_TEMPLATES}=load('src/modules/site/domain/builder-templates.ts')
 for(const [entity,permission,presets] of [['post','cms.posts',POST_TEMPLATES],['product','cms.products',PRODUCT_TEMPLATES]]){
  const type='single-'+entity,destination='frame-'+type
  const draft=async (index,conditions)=>{
   const template=await templates.createThemeTemplate({type,name:stamp+' '+type+' '+index,doc:presets[index].doc,conditions},actor)
   createdKeys.add(builder.builderKey(template.id))
   return template.id
  }
  const main=await draft(0),alternate=await draft(1,[{mode:'include',target:'all'}])
  const specific=await draft(0,[{mode:'include',target:entity+'-id:71'}])
  await templates.updateThemeTemplate(specific,{status:'published'})
  const hidden=await home.homepageSettings(req)
  assert(!hidden.templates.some(t=>t.id===main))
  assert(!hidden.destinations.some(d=>d.id===destination))
  await setFrame(type,main,403)
  const lookup=async(params,status=200)=>{
   const response=await themeApi.GET(new NextRequest('https://owned.test/api/admin/theme-templates?'+new URLSearchParams(params)))
   assert.equal(response.status,status)
   if(params.entryProbe && status===200)assert.equal(response.headers.get('cache-control'),'private, no-store')
   return response.json()
  }
  await lookup({browseScope:type},403)
  perms.add(permission)
  const otherType=entity==='post'?'single-product':'single-post'
  await lookup({browseScope:otherType},403)
  await lookup({entryProbe:otherType,selected:'1'},403)
  await lookup({forumScope:type},400)
  if(entity==='product'){
   await db.setting.upsert({where:{key:'storeEnabled'},create:{key:'storeEnabled',value:'false'},update:{value:'false'}})
   assert(!(await home.homepageSettings(req)).destinations.find(d=>d.id===destination).enabled)
   await setFrame(type,main,409)
   await db.setting.update({where:{key:'storeEnabled'},data:{value:'true'}})
  }
  await setFrame(type,specific,409)
  const slug=stamp+'-rule-'+entity
  const sample=entity==='post'
   ? await db.post.create({data:{slug,title:stamp,content:stamp,status:'PUBLISHED',publishedAt:new Date()}})
   : await db.product.create({data:{slug,name:stamp,active:true,approval:'APPROVED',price:1,priceMinor:100n,currency:'USD'}})
  try{
   const target=entity+'-id:'+sample.id
   const starterState=await home.homepageSettings(req)
   const starter=starterState.destinations.find(d=>d.id===destination)?.starters?.[1]
   assert(starter)
   const starterDraft=await exactDraft(destination,'entry:'+sample.id,200,true,undefined,starter.id)
   const starterPreset=(entity==='post'?load('src/modules/site/domain/builder-templates.ts').POST_TEMPLATES:load('src/modules/site/domain/builder-templates.ts').PRODUCT_TEMPLATES).find(p=>p.id===starter.id)
   assert.deepEqual(await builder.getBuilderDoc(starterDraft.id),starterPreset.doc)
   const forItem=await exactDraft(destination,'entry:'+sample.id)
   assert.equal(forItem.type,type)
   assert.deepEqual(forItem.conditions,[{mode:'include',target}])
   await templates.updateThemeTemplate(alternate,{conditions:[{mode:'include',target}]})
   const params={browseScope:type,q:'missing'+stamp,selected:String(sample.id)}
   const expected=[{id:sample.id,title:stamp,slug}]
   assert.deepEqual((await lookup(params)).options,expected)
   assert.deepEqual((await lookup({browseScope:type,q:slug})).options,expected)
   const label=async()=> (await lookup({browseLabels:'1'})).ruleLabels?.[target]
   assert.equal(await label(),stamp)
   const probe={entryProbe:type,selected:String(sample.id)}
   await require('./studio-entry-probe.cases.cjs')({db,stamp,entity,type,lookup,templates,builder,sample,alternate,main,itemDesigns,forItem})
   if(entity==='post'){
    const header=await templates.createThemeTemplate({
     type:'header',name:stamp+' probe header',doc:original,conditions:[{mode:'include',target}],
    },actor)
    createdKeys.add(builder.builderKey(header.id))
    try{
     await templates.updateThemeTemplate(header.id,{status:'published'})
     const {options}=await lookup(probe)
     assert.deepEqual(options[0].header,{source:'rule',id:header.id})
    }finally{
     await templates.deleteThemeTemplate(header.id)
    }
   }
   perms.delete(permission)
   await exactDraft(destination,'entry:'+sample.id,403)
   await itemDesigns(destination,'entry:'+sample.id,403)
   await lookup(probe,403)
   assert.equal(await label(),undefined)
   perms.add(permission)
   await db[entity].update({where:{id:sample.id},data:{audienceGroups:'["restricted"]'}})
   await exactDraft(destination,'entry:'+sample.id,409)
   await itemDesigns(destination,'entry:'+sample.id,409)
   assert.deepEqual(await lookup(probe),{options:[]})
   assert.deepEqual((await lookup(params)).options,[])
   assert.equal(await label(),undefined)
  }finally{
   await db[entity].deleteMany({where:{id:sample.id,slug}})
   await templates.updateThemeTemplate(alternate,{conditions:[{mode:'include',target:'all'}]})
  }
  const active=await setFrame(type,main)
  const state=active.destinations.find(d=>d.id===destination)
  assert.equal(state.selectedId,main)
  assert.equal(state.exceptions,1)
  const resolve=id=>templates.resolveEntryLayout(entity,id,{route:entity,[entity+'Id']:id})
  assert.deepEqual(await resolve(71),await builder.getBuilderDoc(specific))
  assert.deepEqual(await resolve(72),await builder.getBuilderDoc(main))
  const manualId=91000000+user.id
  const manualKey=entity+'.template.'+manualId
  assert.equal(await db.setting.findUnique({where:{key:manualKey}}),null)
  createdKeys.add(manualKey)
  await builder.setEntityTemplateId(entity,manualId,main)
  await setFrame(type,alternate)
  assert.equal((await choose(destination,main,active.revision)).status,409)
  assert.deepEqual(await resolve(72),await builder.getBuilderDoc(alternate))
  assert.deepEqual(await resolve(manualId),await builder.getBuilderDoc(main))
  await setFrame(type,null)
  assert.equal(await resolve(72),null)
  assert.deepEqual(await resolve(manualId),await builder.getBuilderDoc(main))
  assert.deepEqual(await resolve(71),await builder.getBuilderDoc(specific))
  await templates.updateThemeTemplate(main,{status:'published',conditions:[{mode:'include',target:entity+'s'},{mode:'exclude',target:entity+'-id:11'}]})
  assert((await home.homepageSettings(req)).destinations.find(d=>d.id===destination).conflict)
  await setFrame(type,alternate,409)
  await setFrame(type,null,409)
  await templates.updateThemeTemplate(main,{status:'draft'})
  perms.delete(permission)
 }
 const archive=await frameDraft('archive'),search=await frameDraft('search'),missing=await frameDraft('not-found')
 const category=await frameDraft('archive')
 await templates.updateThemeTemplate(category,{status:'published',conditions:[{mode:'include',target:'post-category:17'}]})
 perms.add('cms.posts')
 await setFrame('archive',archive,403)
 assert(!(await home.homepageSettings(req)).templates.some(t=>t.id===category))
 perms.add('cms.products')
 const starterState=await home.homepageSettings(req)
 assert.equal(starterState.destinations.find(d=>d.id==='frame-archive')?.starters?.length,1)
 assert.equal(starterState.destinations.find(d=>d.id==='frame-search')?.starters?.length,1)
 assert.equal(starterState.destinations.find(d=>d.id==='frame-not-found')?.starters?.length,1)
 assert.equal(starterState.destinations.find(d=>d.id==='surface-content-page')?.starters?.length,1)
 await setFrame('archive',category,409)
 await setFrame('archive',search,404)
 const chosenArchive=await setFrame('archive',archive)
 assert.equal(chosenArchive.destinations.find(d=>d.id==='frame-archive').exceptions,1)
 assert.deepEqual(await builder.activePagePermissions(archive),['cms.posts','cms.products'])
 assert.deepEqual(await builder.activePagePermissions(category),['cms.posts'])
 await setFrame('search',search)
 await setFrame('not-found',missing)
 const match=async(type,extra={})=>(await templates.resolveThemeTemplate(type,{route:type,...extra}))?.meta.id
 const emptySearch=await frameDraft('search')
 await templates.updateThemeTemplate(emptySearch,{status:'published',conditions:[{mode:'include',target:'search-empty'}]})
 assert.equal(await match('search',{searchState:'search-empty'}),emptySearch)
 assert.equal(await match('search',{searchState:'search-start'}),search)
 assert.equal(await match('search',{searchState:'search-results'}),search)
 await setFrame('search',emptySearch,409)
 const emptySearchKey=builder.builderKey(emptySearch)
 const previousEmpty=await db.setting.findUniqueOrThrow({where:{key:emptySearchKey}})
 await db.setting.update({where:{key:emptySearchKey},data:{value:'{}'}})
 assert.equal(await match('search',{searchState:'search-empty'}),search)
 await db.setting.update({where:{key:emptySearchKey},data:{value:previousEmpty.value}})
 await templates.updateThemeTemplate(emptySearch,{status:'draft'})
 assert.equal(await match('search',{searchState:'search-empty'}),search)
 assert.equal(await match('archive',{archiveOf:'posts',archiveCategoryIds:[17]}),category)
 assert.equal(await match('archive',{archiveOf:'products'}),archive)
 const scopedDraft=async(archiveTarget,status=200)=>{
  const response=await themeApi.POST(new NextRequest('https://owned.test/api/admin/theme-templates',{method:'POST',
   headers:{Origin:'https://owned.test','Content-Type':'application/json'},
   body:JSON.stringify({name:stamp+' '+archiveTarget,type:'archive',preset:'archive-newsletter',archiveTarget})}))
  assert.equal(response.status,status,await response.clone().text())
  if(status!==200)return
  const {template}=await response.json()
  createdKeys.add(builder.builderKey(template.id))
  assert.deepEqual(template.conditions,[{mode:'include',target:archiveTarget}])
  return template.id
 }
 await scopedDraft('all',400)
 const shop=await scopedDraft('shop')
 perms.delete('cms.products')
 await scopedDraft('shop',403)
 const blog=await scopedDraft('blog')
 const journalOnly=await setFrame('archive-blog',blog)
 assert(!journalOnly.templates.some(t=>[archive,category,shop].includes(t.id)))
 assert.equal(journalOnly.destinations.find(d=>d.id==='frame-archive-blog').selectedId,blog)
 assert(!journalOnly.destinations.some(d=>d.id==='frame-archive-shop'))
 await setFrame('archive-shop',shop,403)
 await setFrame('archive-blog',shop,404)
 await setFrame('archive-blog',archive,404)
 perms.add('cms.products')
 await db.setting.update({where:{key:'storeEnabled'},data:{value:'false'}})
 assert(!(await home.homepageSettings(req)).destinations.find(d=>d.id==='frame-archive-shop').enabled)
 await setFrame('archive-shop',shop,409)
 await db.setting.update({where:{key:'storeEnabled'},data:{value:'true'}})
 await setFrame('archive-shop',shop)
 assert.deepEqual(await builder.activePagePermissions(shop),['cms.products'])
 assert.deepEqual(await builder.activePagePermissions(blog),['cms.posts'])
 assert.equal(await match('archive',{archiveOf:'posts'}),blog)
 assert.equal(await match('archive',{archiveOf:'products'}),shop)
 assert.equal(await match('archive',{archiveOf:'posts',archiveCategoryIds:[17]}),category)
 for(const [owner,permission,base] of [['post','cms.posts',blog],['product','cms.products',shop]]){
  const id=await frameDraft('archive')
  const conditions=[{mode:'include',target:owner+'-category-only:17'}]
  const publish=()=>themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates',{method:'PATCH',
    headers:{Origin:'https://owned.test','Content-Type':'application/json'},
    body:JSON.stringify({id,status:'published',priority:-100,conditions})}))
  perms.delete(permission)
  assert.equal((await publish()).status,403)
  perms.add(permission)
  const applied=await publish()
  assert.equal(applied.status,200,await applied.clone().text())
  assert.deepEqual(await builder.activePagePermissions(id),[permission])
  const resolve=archiveCategoryIds=>match('archive',{archiveOf:owner+'s',archiveCategoryIds})
  assert.equal(await resolve([17,5]),id)
  assert.equal(await resolve([18,17,5]),owner==='post'?category:base)
  assert.equal(await resolve([]),base)
  assert.notEqual(await match('archive',{archiveOf:owner==='post'?'products':'posts',archiveCategoryIds:[17]}),id)
  await templates.updateThemeTemplate(id,{status:'draft'})
  assert.equal(await resolve([17,5]),owner==='post'?category:base)
 }
 const blogKey=builder.builderKey(blog)
 const blogDoc=await db.setting.findUniqueOrThrow({where:{key:blogKey}})
 await db.setting.update({where:{key:blogKey},data:{value:'{}'}})
 assert.equal(await match('archive',{archiveOf:'posts'}),archive)
 assert.equal(await match('archive',{archiveOf:'products'}),shop)
 await db.setting.update({where:{key:blogKey},data:{value:blogDoc.value}})
 await setFrame('archive-blog',null)
 assert.equal(await match('archive',{archiveOf:'posts'}),archive)
 assert.equal(await match('archive',{archiveOf:'products'}),shop)
 await setFrame('archive',null)
 assert.equal(await match('archive',{archiveOf:'products'}),shop)
 await setFrame('archive-shop',null)
 assert(await builder.getBuilderDoc(shop))
 await templates.updateThemeTemplate(blog,{status:'published',conditions:[{mode:'include',target:'blog'},{mode:'exclude',target:'post-category:17'}]})
 assert((await home.homepageSettings(req)).destinations.find(d=>d.id==='frame-archive-blog').conflict)
 await setFrame('archive-blog',null,409)
 await setFrame('archive',archive)
 assert.equal(await match('search'),search)
 assert.equal(await match('not-found'),missing)
 await setFrame('archive',null)
 assert.equal(await match('archive',{archiveOf:'posts',archiveCategoryIds:[17]}),category)
 assert.equal(await match('archive',{archiveOf:'products'}),undefined)
 assert(await builder.getBuilderDoc(archive))
 await setFrame('search',null)
 await setFrame('not-found',null)
 state=await home.homepageSettings(req)
 perms.delete('cms.pages');await assert.rejects(home.createHomepageDraft(req,SPECIALIST_HOMES[2].id),e=>e.status===403);perms.add('cms.pages');perms.delete('settings.manage');await assert.rejects(home.selectHomepage(req,{revision:state.revision,templateId:first.id}),e=>e.status===403);perms.add('settings.manage')
 await db.setting.update({where:{key:'extension.hosting.state.v1'},data:{value:'{"enabled":false,"settings":{}}'}});await assert.rejects(home.selectHomepage(req,{revision:state.revision,templateId:first.id}),e=>e.status===409)
 const normalValue=(await db.setting.findUniqueOrThrow({where:{key:'theme.templates.v1'}})).value;await db.setting.update({where:{key:'theme.templates.v1'},data:{value:'{broken'}});await assert.rejects(home.createHomepageDraft(req,SPECIALIST_HOMES[0].id),e=>e.status===503);assert.equal((await db.setting.findUniqueOrThrow({where:{key:'theme.templates.v1'}})).value,'{broken');await db.setting.update({where:{key:'theme.templates.v1'},data:{value:normalValue}})
 const navigation=load('src/modules/navigation/server/megamenu.ts');await db.setting.upsert({where:{key:'storeEnabled'},create:{key:'storeEnabled',value:'true'},update:{value:'true'}});const warm=await navigation.getSectionBar('home');assert(warm.items.some(item=>item.href==='/products'));await db.setting.update({where:{key:'storeEnabled'},data:{value:'false'}});const closed=await navigation.getSectionBar('home');assert(!closed.items.some(item=>item.href==='/products'),'cached home bar must not retain a disabled storefront');assert(!closed.items.flatMap(item=>item.columns.flatMap(c=>c.links)).some(link=>link.href==='/products'));
 const software=await db.softwareTitle.create({data:{slug:stamp,title:'منتشرشدهٔ نرم‌افزار',status:'PUBLISHED',publishedAt:new Date(Date.now()-1000),audienceGroups:''}});try{const feed=await load('src/modules/media/server/queries/page-builder-feed.ts').getBuilderMedia('software-new',4);assert.equal(feed.kind,'software');assert(feed.items.some(i=>i.id===software.id))}finally{await db.softwareTitle.delete({where:{id:software.id}})}
 console.log('Site identity/homepages native PostgreSQL passed: sparse/stale/CAS/strict audit, concurrent first template creation, default preservation, atomic selection/reversal, current permissions, module-off, corrupt-index denial and canonical public software feed')
}finally{try{if(user)for(const row of await db.contentRevision.findMany({where:{actorId:user.id,entityType:{startsWith:'builder:tpl-page-'}},select:{entityType:true}}))createdKeys.add('page.builder.'+row.entityType.slice('builder:'.length));await db.setting.deleteMany({where:{key:{in:[...createdKeys]}}});for(const[key,value]of backups){await db.setting.deleteMany({where:{key}});if(value)await db.setting.create({data:value})}if(user){await db.contentRevision.deleteMany({where:{actorId:user.id}});await db.auditLog.deleteMany({where:{actorUserId:user.id}});await db.user.delete({where:{id:user.id}})}}finally{await db.$disconnect()}}
}
main().catch(e=>{console.error(e);process.exitCode=1})
