const { test } = require('node:test'), assert = require('node:assert/strict'), React = require('react')
const load = require('./connected-source-loader.cjs')()
const builder = load('src/modules/site/domain/builder.ts'), themes = load('src/modules/site/domain/theme-templates.ts'), ai = load('src/modules/site/domain/builder-design.ts')
function doc(type = 'heading') { const d = builder.emptyDoc(), s = builder.createSection(1); s.columns[0].widgets.push(builder.createWidget(type)); d.sections.push(s); return d }
test('linked styles propagate across documents, isolate local overrides and detach without stale references',()=>{
  const {styleResolver,readStyle,linkStyle,detachStyle,readLinkedStyles,patchLinkedStyle,STARTER_STYLES}=load('src/modules/site/domain/builder-linked-styles')
  const {validateAdvancedStyle}=load('src/modules/site/domain/builder-style')
  const id='ls_'+'b'.repeat(24)
  const style=readStyle({id,version:1,name:'Card',values:{bg:'#112233',bg2:'#aabbcc',color:'kit:c3',fontSizeM:30,shadow:'md',hiddenT:true,customCss:'display:none',classes:['bad'],linkedStyle:id,opacity:0}})
  assert.deepEqual(style.values,{bg:'#112233',bg2:'#aabbcc',bgAngle:135,color:'kit:c3',fontSizeM:30,shadow:'md'})
  assert.equal(validateAdvancedStyle({linkedStyle:'x;}'}),undefined)
  assert.equal(readLinkedStyles([style,style,{...style,id:'preset_card'}]).length,1)
  const page=doc(),second=doc(),section=page.sections[0],column=section.columns[0]
  assert.equal(styleResolver([style])(page),page)
  section.adv=linkStyle({bg:'#ff0044',hiddenT:true,shadow:'md'},style)
  column.adv=linkStyle(undefined,style)
  column.widgets[0].adv=linkStyle({fontSizeM:14},style)
  second.sections[0].adv=linkStyle(undefined,style)
  const stored=builder.validateBuilderDoc(page)
  const update={...style,archived:true,values:{...style.values,bg:'#a1b2c3',shadow:'xl',fontSizeM:22}}
  const resolve=styleResolver([update]),resolved=resolve(stored).sections[0]
  assert.equal(resolved.adv.bg,'#ff0044')
  assert.equal(resolved.adv.bg2,undefined)
  assert.equal(resolved.adv.shadow,'xl')
  assert.equal(resolved.columns[0].adv.bg,'#a1b2c3')
  assert.equal(resolved.columns[0].widgets[0].adv.fontSizeM,14)
  assert.equal(resolve(second).sections[0].adv.fontSizeM,22)
  assert.deepEqual(linkStyle(stored.sections[0].adv,update,true),{hiddenT:true,linkedStyle:id})
  assert.deepEqual(detachStyle(stored.sections[0].adv,update),resolved.adv)
  assert.equal(stored.sections[0].adv.linkedStyle,id)
  assert.equal(styleResolver([])(stored).sections[0].adv.bg,'#ff0044')
  const panel=STARTER_STYLES.find(s=>s.id==='preset_panel')
  const borderless=patchLinkedStyle(linkStyle(undefined,panel),panel,{borderWidth:0})
  assert.deepEqual(borderless.styleOff,['borderWidth'])
  assert.equal(detachStyle(borderless,panel).borderWidth,undefined)
  assert.equal(detachStyle(borderless,panel).radius.t,12)
  const restored=linkStyle(borderless,panel,true)
  assert.equal(detachStyle(restored,panel).borderWidth,1)
  assert.equal(patchLinkedStyle(restored,panel,{borderWidth:3}).borderColor,panel.values.borderColor)
  assert.equal(validateAdvancedStyle({styleOff:['bg']}),undefined)
})

test('restore a single linked group without resetting responsive controls or other cleared values', () => {
  const { linkedOverrides, inheritStyleField, detachStyle, patchLinkedStyle, STARTER_STYLES } = load('src/modules/site/domain/builder-linked-styles')
  const panel = STARTER_STYLES.find(style => style.id === 'preset_panel')
  const ranges = [{ min: 500, max: 850, fontSize: 20, order: 1 }]
  const visibility = { mode: 'hide', ranges: [{ min: 250, max: 390 }] }
  const local = { linkedStyle: panel.id, styleOff: ['radius', 'padding'], fontSizeM: 14,
    styleRanges: ranges, widthVisibility: visibility }
  const custom = patchLinkedStyle(local, panel, { borderWidth: 3, borderColor: '#778899' })
  assert.deepEqual(linkedOverrides(custom, panel), ['borderWidth', 'radius', 'padding', 'fontSizeM'])
  assert.deepEqual(linkedOverrides(custom, STARTER_STYLES[0]), [])
  const result = inheritStyleField(custom, 'borderWidth')
  assert.deepEqual(result, local)
  assert.equal(custom.borderWidth, 3)
  const updated = { ...panel, values: { ...panel.values, borderWidth: 5, borderColor: '#abcdef' } }
  assert.equal(detachStyle(result, updated).borderColor, '#abcdef')
  assert.equal(detachStyle(result, updated).borderWidth, 5)
  const restored = inheritStyleField(result, 'radius')
  assert.deepEqual(restored.styleOff, ['padding'])
  assert.deepEqual(linkedOverrides(restored, panel), ['padding', 'fontSizeM'])
  assert.equal(detachStyle(restored, panel).radius.t, 12)
  assert.equal(detachStyle(restored, panel).padding, undefined)
  assert.deepEqual(inheritStyleField(restored, 'padding').styleOff, undefined)
  assert.equal(inheritStyleField(local, 'styleRanges'), local)
})

test('linked styles support bounded multi-level inheritance and reject cycles without masking parent edits',()=>{
  const { readLinkedStyles, styleOverrides } = load('src/modules/site/domain/builder-linked-styles')
  const base='ls_'+'1'.repeat(24), child='ls_'+'2'.repeat(24), grand='ls_'+'3'.repeat(24)
  const styles=readLinkedStyles([
    { id:base, name:'Base', version:1, values:{ bg:'#112233', padding:{t:8,r:8,b:8,l:8} } },
    { id:child, name:'Child', version:1, parentId:base, values:{ color:'#ffffff' } },
    { id:grand, name:'Grand', version:1, parentId:child, values:{ shadow:'lg' } },
  ])
  assert.equal(styles.length,3)
  const childStyle=styles.find(item=>item.id===child), grandStyle=styles.find(item=>item.id===grand)
  assert.equal(childStyle.values.bg,'#112233')
  assert.equal(childStyle.values.color,'#ffffff')
  assert.equal(grandStyle.values.padding.t,8)
  assert.equal(grandStyle.values.shadow,'lg')
  assert.deepEqual(styleOverrides(childStyle.values, styles.find(item=>item.id===base)), { color:'#ffffff' })
  assert.equal(readLinkedStyles([
    { id:base, name:'Base', version:1, parentId:child, values:{ bg:'#112233' } },
    { id:child, name:'Child', version:1, parentId:base, values:{ color:'#ffffff' } },
  ]).length,0)
})
test('detail samples apply exclusions before paging and never broaden a stale selection', () => {
  const {detailSampleRules,selectDetail}=load('src/modules/site/domain/preview-samples')
  const include = target => ({ mode:'include', target })
  const exclude = target => ({ mode:'exclude', target })
  const rules = [include('entry:83'), include('entry:4'), exclude('entry:83'), exclude('entry:2')]
  assert.deepEqual(detailSampleRules(rules),{general:false,exact:[4],excluded:[83,2]})
  assert.deepEqual(detailSampleRules([...rules,include('all')]),{general:true,exact:[4],excluded:[83,2]})
  assert.deepEqual(detailSampleRules([...rules,include('all'),exclude('all')]).exact,[])
  const options = [{ id:4 },{ id:1 }]
  assert.equal(selectDetail(options,'').id,4)
  assert.equal(selectDetail(options,'entry:1').id,1)
  for(const key of ['entry:83','entry:01','entry:-1','movie:4',['entry:4']]) assert.equal(selectDetail(options,key),undefined)
})
test('archive preview obeys section and ancestor rules and never broadens an invalid choice', () => {
  const { archiveSamples, selectArchive } = load('src/modules/site/domain/preview-samples')
  const categories = [
    { id:1, slug:'guides', name:'راهنما', nameEn:'Guides', parentId:null },
    { id:2, slug:'news', name:'خبر', parentId:1 },
    { id:3, slug:'series', name:'سری', parentId:2 },
    { id:4, slug:'other', name:'سایر', parentId:null },
  ]
  const include = target => ({ mode:'include', target })
  const exclude = target => ({ mode:'exclude', target })
  const rules = [include('post-category:1'), exclude('post-category:2')]
  const options = archiveSamples('blog', categories, rules)
  assert.deepEqual(options.map(x=>x.key), ['blog:1'])
  assert.equal(selectArchive(options, undefined).slug, 'guides')
  for (const key of ['blog','blog:3','shop:1','blog:4','/products',['blog:1']]) assert.equal(selectArchive(options,key),undefined)
  assert.deepEqual(archiveSamples('shop', categories, rules), [])
  assert.deepEqual(archiveSamples('blog', categories, [include('all'),exclude('blog')]), [])
  const shop = archiveSamples('shop',categories,[include('shop'),exclude('product-category:4')])
  assert.deepEqual(shop.map(x=>x.key), ['shop','shop:1','shop:2','shop:3'])
  assert.equal(selectArchive(shop,'shop:3').fa,'راهنما / خبر / سری')
  assert.equal(selectArchive(shop,'shop:2').en,'Guides / خبر')
  assert.equal(selectArchive(shop,'').section,'shop')
  for (const [section, owner] of [['blog','post'], ['shop','product']]) {
    const only = owner+'-category-only:2'
    const keys = rules => archiveSamples(section,categories,rules).map(row=>row.key)
    assert.deepEqual(keys([include(only)]), [section+':2'])
    assert.deepEqual(keys([include(owner+'-category:1'),exclude(only)]), [section+':1',section+':3'])
    assert.deepEqual(keys([include(only),exclude(owner+'-category:1')]), [])
    assert.deepEqual(keys([include(only.replace(':2',':999'))]), [])
    assert.deepEqual(themes.validateConditions('page',[include(only)]),[])
    for (const type of ['header','footer','single-'+owner,'surface','search','not-found']) {
      assert.throws(()=>themes.validateConditions(type,[include(only)]), /Invalid display rule/)
    }
    for (const id of ['0','03','-1','1:2','1234567890']) assert.equal(themes.targetAllowed('archive',owner+'-category-only:'+id),false)
  }
})

test('search previews use a bounded single term and preserve the automatic example', () => {
  const { previewQuery, searchPreviewQuery, searchSampleValue, SEARCH_START_SAMPLE } = load('src/modules/site/domain/preview-samples')
  assert.equal(searchPreviewQuery(SEARCH_START_SAMPLE),'')
  const { displayFields } = load('src/modules/site/domain/builder-visibility')
  for (const field of ['searchQuery','searchCount']) {
    assert.throws(() => displayFields({entry:{field,test:'present'}}), /Invalid entry condition/)
  }
  assert.equal(searchPreviewQuery(''),'موبوکام')
  for (const query of ['search:start','search:query:test','آموزش برنامه']) assert.equal(searchPreviewQuery(searchSampleValue(query)),query)
  assert.equal(previewQuery('  راهنمای\nخرید  '),'راهنمای خرید')
  assert.equal(previewQuery('x'.repeat(130)).length,80)
  for (const raw of [undefined, ' ', ['term'], { q:'term' }]) assert.equal(previewQuery(raw),'موبوکام')
})

test('studio dynamic bindings and account parts accept closed values only', () => {
  for (const [type, field, value] of [['dynamic-value', 'field', 'secret'], ['dashboard-part', 'part', 'other-user']]) {
    const d = doc(type); d.sections[0].columns[0].widgets[0].props[field] = value
    assert.notEqual(builder.parseBuilderDoc(d).sections[0].columns[0].widgets[0].props[field], value)
  }
  assert.equal(builder.parseBuilderDoc(doc('surface-content')).sections[0].columns[0].widgets[0].type, 'surface-content')
})
test('specific content rules outrank categories; exclusions win; account rules cannot target another user', () => {
  const rules = [{mode:'include',target:'posts'}, {mode:'include',target:'post-id:7'}]
  assert.equal(themes.conditionsScore(rules, {route:'post',postId:7}),7)
  assert.equal(themes.conditionsScore([...rules,{mode:'exclude',target:'post-category:2'}], {route:'post',postId:7,postCategoryIds:[2]}),0)
  assert.equal(themes.targetScore('product-id:7',{route:'post',postId:7}),0)
  assert.equal(themes.targetScore('entry:7',{route:'surface',surface:'movie',entryId:7}),6)
  assert.throws(()=>themes.validateTemplateMeta({id:themes.newTemplateId('surface'),surface:'account',name:'test',conditions:[{mode:'include',target:'entry:7'}]}))
  const archived=themes.validateTemplateMeta({id:themes.newTemplateId('single-post'),name:'old'})
  assert.equal(themes.validateTemplateMeta({generation:1,name:'edited'},archived).generation,undefined,'editing an archived row cannot silently opt in')
})
test('AI designs stay proposals in canonical visual schema without code or arbitrary widgets', () => {
  const d=doc('dynamic-value'); assert.equal(ai.designResponse('```json\n'+JSON.stringify(d)+'\n```').sections.length,1)
  const code=doc(); code.code.js='alert(1)'; assert.throws(()=>ai.proposedDesign(code))
  const unknown=doc(); unknown.sections[0].columns[0].widgets[0].type='run-shell'; assert.throws(()=>ai.proposedDesign(unknown))
  assert.throws(()=>ai.proposedDesign({...doc(),sections:Array(9).fill(doc().sections[0])}))
  assert.equal(ai.designStillCurrent(JSON.stringify(d),d),true); assert.equal(ai.designStillCurrent(JSON.stringify(d),doc()),false)
})
test('template windows keep a published fallback before start and from the first instant of expiry', () => {
  const {nextTemplateChange}=load('src/modules/site/domain/template-window.ts')
  const startsAt='2027-03-01T06:00:00.000Z', endsAt='2027-03-01T07:00:00.000Z'
  const start=Date.parse(startsAt), end=Date.parse(endsAt)
  const general=themes.validateTemplateMeta({id:themes.newTemplateId('search'),name:'default',status:'published',conditions:[{mode:'include',target:'all'}]})
  const exact=themes.validateTemplateMeta({id:themes.newTemplateId('search'),name:'campaign',status:'published',
    window:{startsAt,endsAt},conditions:[{mode:'include',target:'search-results'}]})
  const list=[general,exact], pick=at=>themes.pickTemplate(list,'search',{route:'search',searchState:'search-results'},at)
  assert.equal(pick(start-1),general)
  assert.equal(pick(start),exact)
  assert.equal(pick(end-1),exact)
  assert.equal(pick(end),general)
  assert.equal(nextTemplateChange(list,start-1),start)
  assert.equal(nextTemplateChange(list,start),end)
  assert.equal(nextTemplateChange(list,end),undefined)
  const updated=themes.validateTemplateMeta({name:'renamed'},exact)
  assert.deepEqual(updated.window,exact.window)
  for(const window of [{startsAt,endsAt:startsAt},{startsAt:'2027-02-30T00:00:00.000Z'},{endsAt:'2027-03-01'},{start:startsAt},{}]){
    assert.throws(()=>themes.validateTemplateMeta({window},exact))
  }
  exact.status='draft'
  assert.equal(pick(start),general)
  assert.equal(nextTemplateChange(list,start-1),undefined)
})
test('weekly template windows respect clipped runs, draft isolation, fallbacks and public deadlines', () => {
  const { readTemplateWindow, inTemplateWindow, nextTemplateChange } = load('src/modules/site/domain/template-window')
  const weekly = { days:[1], offset:210, windows:[{ from:1320, until:120 }, { from:540, until:600 }] }
  const start = Date.parse('2027-03-01T05:30:00Z'), hour = 3600000, day = 24 * hour
  const stamp = delta => new Date(start + delta).toISOString()
  const base = themes.validateTemplateMeta({ id:themes.newTemplateId('search'), name:'base', status:'published',
    conditions:[{mode:'include',target:'all'}] })
  const promo = themes.validateTemplateMeta({ ...base, id:themes.newTemplateId('search'), name:'weekly',
    conditions:[{mode:'include',target:'search-results'}], window:{weekly} })
  const list = [base, promo]
  const winner = time => themes.pickTemplate(list, 'search', {route:'search',searchState:'search-results'}, time)
  const next = time => nextTemplateChange(list, time)
  for (const delta of [0, hour-1, 13*hour, 17*hour-1, 7*day]) assert.equal(winner(start+delta),promo)
  for (const delta of [-1, hour, 13*hour-1, 17*hour]) assert.equal(winner(start+delta),base)
  assert.equal(next(start-1),start)
  assert.equal(next(start),start+hour)
  assert.equal(next(start+hour),start+13*hour)
  assert.equal(next(start+17*hour),start+7*day)
  assert.deepEqual(themes.validateTemplateMeta({ name:'renamed' },promo).window,promo.window)
  assert.equal(themes.validateTemplateMeta({ window:null },promo).window,undefined)
  promo.window = readTemplateWindow({weekly,startsAt:stamp(60000),endsAt:stamp(hour-1)})
  assert.equal(winner(start),base)
  assert.equal(next(start),start+60000)
  assert.equal(next(start+60000),start+hour-1)
  assert.equal(next(start+hour-1),undefined)
  promo.window = readTemplateWindow({weekly,startsAt:stamp(hour),endsAt:stamp(2*hour)})
  assert.equal(next(start),undefined)
  promo.status = 'draft'
  promo.window = readTemplateWindow({weekly})
  assert.equal(inTemplateWindow(promo,start),false)
  assert.equal(next(start),undefined)
  for (const bad of [null, { ...weekly, days:[] }, { ...weekly, timeZone:'Invalid/Zone' },
    { ...weekly, windows:[weekly.windows[0],weekly.windows[0]] }]) assert.throws(()=>readTemplateWindow({weekly:bad}))
})

test('temporary campaigns win only inside their window and never replace the base assignment', () => {
  const base=themes.validateTemplateMeta({id:themes.newTemplateId('page'),name:'base',status:'published',placement:{kind:'home'}})
  const startsAt='2027-03-01T06:00:00.000Z',endsAt='2027-03-01T07:00:00.000Z'
  const promo=themes.validateTemplateMeta({...base,id:themes.newTemplateId('page'),campaign:true,window:{startsAt,endsAt}})
  for(const list of [[base,promo],[promo,base]]){
    const winner=time=>themes.placedDesigns(list,'home','',time).map(t=>t.id)
    assert.deepEqual(winner(Date.parse(startsAt)-1),[base.id])
    assert.deepEqual(winner(Date.parse(startsAt)),[promo.id,base.id])
    assert.deepEqual(winner(Date.parse(endsAt)),[base.id])
    assert.equal(themes.placementConflict(list,promo),null)
    assert.equal(themes.placementConflict(list,base),null)
  }
})
test('dashboard composition only collects owner-marked nodes, never interprets model props as data', () => {
  const {collectDashboardParts}=load('src/app/dashboard/collect-dashboard-parts.ts')
  const mine=React.createElement('div',{'data-dashboard-part':'profile'},'current member')
  const privateNode=React.createElement('div',{'data-dashboard-part':'other-user'},'ignored')
  const nodes=React.createElement('main',null,mine,privateNode),parts=collectDashboardParts(nodes)
  assert.equal(parts.profile,mine); assert.equal(parts['other-user'],undefined); assert.equal(parts.all,nodes)
})
test('a dashboard with no available member panel on either device falls back to one native overview', () => {
  const {renderToStaticMarkup}=require('react-dom/server')
  const {DashboardGuard,DashboardDesignProvider}=load('src/app/dashboard/design-parts.tsx')
  const native=React.createElement('main',{'data-dashboard-part':'profile'},'current member')
  const render=choices=>renderToStaticMarkup(React.createElement(DashboardDesignProvider,{original:native},
    React.createElement(DashboardGuard,{choices},'custom design')))
  assert.equal(render([['profile'],['profile','services']]),'custom design')
  assert.equal(render([['all'],['all']]),'custom design')
  for(const choices of [[['services'],['profile']],[['profile'],['services']],[['services'],['services']]]){
    assert.equal(render(choices),renderToStaticMarkup(native))
  }
})
