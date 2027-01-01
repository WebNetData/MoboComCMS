const {test}=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')()
const identity=load('src/modules/site/domain/site-identity.ts'),builder=load('src/modules/site/domain/builder.ts')
test('shared, journal and shop defaults coexist while duplicate simple archive scopes conflict',()=>{
 const {DESIGN_DESTINATIONS,atDestination,destinationPermissions}=load('src/modules/site/domain/page-destinations.ts')
 const {placementConflict}=load('src/modules/site/domain/theme-templates.ts')
 const entries=['all','blog','shop'].map(target=>({type:'archive',id:target,status:'published',conditions:[{mode:'include',target}]}))
 for(const item of entries){
  const destination=DESIGN_DESTINATIONS.find(d=>d.ownerFrame==='archive'&&(d.archiveTarget??'all')===item.id)
  assert.deepEqual(entries.filter(t=>atDestination(t,destination)),[item])
  assert.deepEqual(destinationPermissions(destination),item.id==='all'?['cms.posts','cms.products']:[item.id==='blog'?'cms.posts':'cms.products'])
  assert.equal(placementConflict(entries.filter(t=>t!==item),item),null)
  assert.equal(placementConflict(entries,{...item,id:'another'}),item)
  assert.equal(placementConflict(entries,{...item,id:'exact',conditions:[{mode:'include',target:'post-category:17'}]}),null)
 }
 assert.equal(placementConflict(entries,{...entries[2],conditions:entries[1].conditions}),entries[1])
})
test('media and forum listings inherit their own section and reject item conditions and hidden placements',()=>{
 const {DESIGN_DESTINATIONS,destinationPermissions}=load('src/modules/site/domain/page-destinations.ts')
 const {BROWSE_SURFACES,cinemaBrowseSurface,ownerSurfaceDoc}=load('src/modules/site/domain/builder-surfaces.ts')
 const {validateTemplateMeta}=load('src/modules/site/domain/theme-templates.ts')
 const {SURFACE_PRESETS}=load('src/modules/site/domain/builder-surface-presets.ts')
 assert.deepEqual(['MOVIE','SERIES','movie',undefined].map(cinemaBrowseSurface),['browse-movie','browse-series','browse-cinema','browse-cinema'])
 const directories={
  'browse-cinema-category':'/cinema/browse',
  'browse-music-category':'/music/browse',
  'browse-music-languages':'/music/language',
  'browse-music-language':'/music/language',
  'browse-games-category':'/games/browse',
  'browse-software-category':'/software/browse',
  'browse-music-albums':'/music/albums',
  'browse-music-playlists':'/music/playlists',
  'browse-music-playlist':'/music/playlists',
  'browse-software-releases':'/software/releases',
  'browse-software-release':'/software/releases',
  'browse-games-calendar':'/games/calendar',
  'browse-games-top':'/games/top',
  'browse-games-franchises':'/games/franchises',
  'browse-games-franchise':'/games/franchises',
  'browse-episodes-calendar':'/cinema/calendar',
  'browse-films-calendar':'/cinema/calendar?kind=films',
  'browse-forum-users':'/forum/users',
  'browse-forum-categories':'/forum/categories',
  'browse-forum-leaderboard':'/forum/leaderboard',
  'browse-forum-badges':'/forum/badges',
  'browse-forum-clubs':'/forum/clubs',
  'browse-forum-search':'/forum/search',
  'browse-forum-activity':'/forum/activity',
  'browse-forum-groups':'/forum/g',
  'browse-forum-staff':'/forum/staff',
  'browse-forum-category':'/forum/categories',
  'browse-forum-tag':'/forum/latest',
  'browse-forum-badge':'/forum/badges',
  'browse-forum-group':'/forum/g',
  'browse-forum-topic':'/forum/latest',
  'browse-forum-game':'/forum/latest',
  'browse-forum-software':'/forum/latest',
  'browse-forum-studio':'/forum/latest',
  'browse-forum-latest':'/forum/latest',
  'browse-forum-top':'/forum/top',
  'browse-forum-unanswered':'/forum/unanswered',
  'browse-forum-solved':'/forum/solved',
 }
 assert.equal(BROWSE_SURFACES.length,6+Object.keys(directories).length)
 for(const surface of BROWSE_SURFACES){
  const item=surface.slice(7),kind=['movie','series'].includes(item)?item.toUpperCase():null
  const section=directories[surface]?.split('/')[1]??(kind?'cinema':item),target=DESIGN_DESTINATIONS.find(d=>d.surface===surface)
  assert.deepEqual(destinationPermissions(target),[section==='forum'?'forum.moderate':section+'.manage'])
  assert.deepEqual(target.modules,[section])
  assert.equal(target.href,directories[surface]??'/'+section+'/browse'+(kind?'?kind='+kind:''))
  const exact=()=>validateTemplateMeta({id:'tpl-surface-listing',surface,name:'test',conditions:[{mode:'include',target:'entry:7'}]})
  if(['browse-music-playlist','browse-games-franchise','browse-software-release'].includes(surface)||surface==='browse-music-language'||surface.endsWith('-category')||['browse-forum-tag','browse-forum-badge','browse-forum-group','browse-forum-topic','browse-forum-game','browse-forum-software','browse-forum-studio'].includes(surface))assert.equal(exact().conditions[0].target,'entry:7')
  else assert.throws(exact,/قالب فهرست/)
 }
 const design=structuredClone(SURFACE_PRESETS.find(p=>p.id==='surface-browse').doc)
 const widgets=design.sections[0].columns[0].widgets
 widgets[0].adv={opacity:0}
 assert(!builder.docHasSlotWidget(ownerSurfaceDoc(design,'listing'),'surface-content'))
 widgets.push(builder.createWidget('surface-content'),builder.createWidget('surface-content'))
 assert.equal(ownerSurfaceDoc(design,'listing').sections[0].columns[0].widgets.length,1)
 assert.equal(widgets.length,3)
})
test('media detail content uses the first nontransparent slot, retaining visible effects and the source design',()=>{
 const {ownerSurfaceDoc}=load('src/modules/site/domain/builder-surfaces.ts')
 for(const layer of ['section','column','widget']){
  const design=builder.emptyDoc()
  const section=builder.createSection(1),column=section.columns[0],widget=builder.createWidget('surface-content')
  const decoration=builder.createWidget('heading')
  column.widgets.push(decoration,widget)
  design.sections.push(section)
  const parent={section,column,widget}[layer]
  parent.adv={opacity:0}
  const original=structuredClone(design)
  const without=ownerSurfaceDoc(design,'detail')
  assert.equal(builder.docHasSlotWidget(without,'surface-content'),false)
  assert.deepEqual(without.sections[0].columns[0].widgets,[decoration])
  assert.deepEqual(design,original)
  const second=builder.createSection(1),usable=builder.createWidget('surface-content')
  usable.adv={opacity:85,scrollFx:'fade'}
  second.columns[0].widgets.push(usable,builder.createWidget('surface-content'))
  design.sections.push(second)
  const placed=ownerSurfaceDoc(design,'detail')
  assert.deepEqual(placed.sections[1].columns[0].widgets,[usable])
  assert.deepEqual(placed.sections[0].columns[0].widgets,[decoration])
 }
})
test('surface defaults are isolated from landing slugs and keep one usable owner slot',()=>{
 const {DESIGN_DESTINATIONS,PAGE_DESTINATIONS,atDestination,destinationPlacement}=load('src/modules/site/domain/page-destinations.ts')
 const {BUILDER_SURFACES,surfacePreset,ownerSurfaceDoc,hasDashboardContent}=load('src/modules/site/domain/builder-surfaces.ts')
 const {SURFACE_PRESETS}=load('src/modules/site/domain/builder-surface-presets.ts')
 const {BUILTIN_SECTIONS}=load('src/modules/site/domain/theme-templates.ts')
 assert.equal(new Set(DESIGN_DESTINATIONS.map(d=>d.id)).size,PAGE_DESTINATIONS.length+BUILDER_SURFACES.length+7)
 for(const type of ['single-post','single-product']){
  const target=DESIGN_DESTINATIONS.find(d=>d.ownerFrame===type)
  const base={type,generation:1,conditions:[{mode:'include',target:type==='single-post'?'posts':'products'}]}
  assert.throws(()=>destinationPlacement(target))
  assert(atDestination(base,target))
  assert(atDestination({...base,conditions:[{mode:'include',target:'all'}]},target))
  assert(!atDestination({...base,conditions:[...base.conditions,{mode:'exclude',target:'all'}]},target))
  if(type==='single-post')assert(!atDestination({...base,generation:undefined},target))
 }
 for(const type of ['archive','search','not-found']){
  const target=DESIGN_DESTINATIONS.find(d=>d.ownerFrame===type)
  assert.throws(()=>destinationPlacement(target))
  assert(atDestination({type,conditions:[{mode:'include',target:'all'}]},target))
  assert(!atDestination({type,conditions:[{mode:'include',target:'blog'}]},target))
 }
 for(const surface of BUILDER_SURFACES){
  const target=DESIGN_DESTINATIONS.find(d=>d.surface===surface)
  const base={type:'surface',surface,conditions:[{mode:'include',target:'all'}]}
  assert.ok(atDestination(base,target))
  assert(!atDestination({...base,conditions:[...base.conditions,{mode:'exclude',target:'entry:7'}]},target))
  assert(!BUILTIN_SECTIONS.has(target.id))
  assert.throws(()=>destinationPlacement(target))
  const design=builder.validateBuilderDoc(SURFACE_PRESETS.find(p=>p.id===surfacePreset(surface)).doc)
  if(surface==='dashboard')assert(hasDashboardContent(design))
  else assert(builder.docHasSlotWidget(design,'surface-content'))
 }
 const account=structuredClone(SURFACE_PRESETS.find(p=>p.id==='surface-account').doc)
 const body=account.sections[0].columns[0]
 body.widgets.push(builder.createWidget('surface-content'))
 const slots=doc=>doc.sections[0].columns[0].widgets.filter(w=>w.type==='surface-content')
 assert.equal(slots(ownerSurfaceDoc(account)).length,1)
 assert.equal(slots(account).length,2)
 body.adv={opacity:0}
 assert.equal(slots(ownerSurfaceDoc(account,true)).length,0,'account tools escape an invisible wrapper')
 body.adv={customCss:'display:none'}
 assert.equal(slots(ownerSurfaceDoc(account,true)).length,0)
 body.adv={motionPath:{trigger:'view',points:[[120,0],[90,30],[60,0]],range:[0,100],duration:800,delay:0}}
 assert.equal(slots(ownerSurfaceDoc(account,true)).length,0,'account actions stay outside moving paths')
 assert.equal(slots(ownerSurfaceDoc(account)).length,1)
 delete body.adv
 body.widgets[0].style.hideOn='mobile'
 assert.equal(slots(ownerSurfaceDoc(account))[0].id,body.widgets[1].id)
 account.sections[0].style.hideOn='desktop'
 assert.equal(slots(ownerSurfaceDoc(account)).length,0,'hidden placements defer to the normal body')
 const {dashboardSurfaceDoc}=load('src/modules/site/domain/builder-surfaces.ts')
 assert(!hasDashboardContent(account))
 account.sections[0].style.hideOn='none'
 body.widgets.push(builder.createWidget('dashboard-part'))
 assert.equal(dashboardSurfaceDoc(account).sections[0].columns[0].widgets.length,1)
 body.widgets=body.widgets.filter(w=>w.type==='dashboard-part')
 body.widgets[0].style.hideOn='mobile'
 assert(!hasDashboardContent(account))
 body.widgets.push(builder.createWidget('dashboard-part'))
 body.widgets[1].style.hideOn='desktop'
 assert(hasDashboardContent(account))
})
test('dashboard owner blocks require safe wrappers without displacing usable parts',()=>{
 const {dashboardSurfaceDoc,hasDashboardContent,dashboardPartChoices}=load('src/modules/site/domain/builder-surfaces.ts')
 const single=type=>{
  const section=builder.createSection(1),column=section.columns[0],widget=builder.createWidget(type)
  column.widgets.push(widget)
  return {section,column,widget}
 }
 const unsafe=[
  {opacity:0},{hiddenT:true},{widthVisibility:{mode:'only',ranges:[{min:400,max:620}]}},
  {customCss:'display:none'},{scrollFx:'fade'},{motionPath:{trigger:'view',points:[[0,0],[120,0]],range:[0,100],duration:800,delay:0}},
 ]
 for(const adv of unsafe)for(const layer of ['section','column','widget']){
  const slot=single('surface-content'),part=single('dashboard-part')
  slot[layer].adv=adv
  const design=builder.emptyDoc()
  design.sections.push(slot.section)
  assert(!hasDashboardContent(design))
  assert(!builder.docHasSlotWidget(dashboardSurfaceDoc(design),'surface-content'))
  design.sections.push(part.section)
  const original=structuredClone(design)
  const projected=dashboardSurfaceDoc(design)
  assert(hasDashboardContent(design))
  assert.deepEqual(dashboardPartChoices(design),[['profile'],['profile']])
  assert.deepEqual(projected.sections[0].columns[0].widgets,[])
  assert.deepEqual(projected.sections[1].columns[0].widgets,[part.widget])
  assert.deepEqual(design,original)
  part[layer].adv=adv
  assert(!hasDashboardContent(design))
 }
 const doc=builder.emptyDoc(),slot=single('surface-content'),part=single('dashboard-part')
 doc.sections.push(slot.section,part.section)
 slot.widget.containerId='nested'
 part.widget.containerId='nested'
 assert(!hasDashboardContent(doc))
 assert(!builder.docHasSlotWidget(dashboardSurfaceDoc(doc),'surface-content'))
 delete part.widget.containerId
 part.widget.props={part:'favorites'}
 assert(hasDashboardContent(doc))
 const mobile=single('dashboard-part')
 mobile.widget.props={part:'orders'}
 part.section.style.hideOn='mobile'
 mobile.widget.style.hideOn='desktop'
 doc.sections.push(mobile.section)
 const original=structuredClone(doc)
 assert(hasDashboardContent(doc))
 assert.deepEqual(dashboardPartChoices(doc),[['orders'],['favorites']])
 assert.deepEqual(dashboardSurfaceDoc(doc).sections.slice(1),doc.sections.slice(1))
 assert.deepEqual(doc,original)
 mobile.column.adv={hiddenT:true}
 assert(!hasDashboardContent(doc))
 assert.deepEqual(dashboardPartChoices(doc),[[],['favorites']])
 delete slot.widget.containerId
 assert.deepEqual(dashboardPartChoices(doc),[['all'],['all']])
 assert.deepEqual(dashboardSurfaceDoc(doc).sections[1].columns[0].widgets,[])
})
test('site identity keeps legacy icons and rejects executable, credentialed or malformed icon settings',()=>{
 assert.deepEqual(identity.siteIcons().icon,'/favicon.svg');assert.equal(identity.appIcons().length,3)
 for(const value of ['javascript:alert(1)','data:image/svg+xml,abc','//evil.test/a.png','https://u:p@evil.test/a.png','#icon','/a\\b.png','https://evil.test/\nicon'])assert.equal(identity.validSiteIdentity({favicon:value}),false)
 assert(identity.validSiteIdentity({favicon:'/uploads/icon.ico?v=2',appleIcon:'https://example.test/apple.png',shortName:'سایت من',themeColor:'#123abc'}))
 for(const raw of [{themeColor:'red'},{shortName:'x'.repeat(31)},{script:'alert(1)'},{favicon:42}])assert.equal(identity.validSiteIdentity(raw),false)
 assert.equal(identity.appIcons({appIcon:'/uploads/app.png'})[0].src,'/uploads/app.png');assert(!identity.appIcons({appIcon:'/uploads/app.png'}).some(i=>i.src.includes('/pwa-icon/')))
})
test('seven specialist home presets stay editable documents with real owned feeds and no invented prices or testimonials',()=>{
 const {SPECIALIST_HOMES}=load('src/modules/site/domain/specialist-homes.ts'),{THEME_PRESETS}=load('src/modules/site/domain/builder-templates.ts'),{builderWidgetModule}=load('src/modules/site/domain/builder-content.ts')
 assert.equal(SPECIALIST_HOMES.length,7);assert.equal(new Set(SPECIALIST_HOMES.map(p=>p.module)).size,7)
 for(const p of SPECIALIST_HOMES){assert(THEME_PRESETS.page.some(t=>t.id===p.id));const doc=builder.validateBuilderDoc(p.doc);assert.equal(doc.sections.length,p.doc.sections.length);assert.equal(doc.mode,'builder');assert.equal(doc.code.js,'');const widgets=doc.sections.flatMap(s=>s.columns.flatMap(c=>c.widgets));assert(widgets.some(w=>['posts','products','media','hosting'].includes(w.type)),p.id);assert(!widgets.some(w=>['pricing','testimonials','stats','counters','html'].includes(w.type)),p.id);assert(widgets.some(w=>builderWidgetModule(w)===p.module),p.id);assert(doc.sections.some(s=>s.anchor==='latest'),p.id)}
 assert.equal(builderWidgetModule(builder.createWidget('hosting')),'hosting');assert(builder.MEDIA_SOURCES.includes('software-new'));assert.equal(builderWidgetModule({...builder.createWidget('media'),props:{source:'software-top'}}),'software')
})
