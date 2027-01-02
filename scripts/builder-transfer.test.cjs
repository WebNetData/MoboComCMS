const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()

test('image bundles keep legacy design limits, require canonical raster data and match by reviewed URL', () => {
  const { DESIGN_BUNDLE_FORMAT, MAX_BUNDLE_IMAGES, unpackDesign, matchBundleImages } = load('src/modules/site/domain/builder-design-bundle')
  const design = { format: 'mobocom.builder.design', version: 1, kind: 'design', sections: [] }
  const raw = JSON.stringify(design)
  const item = { url: '/files/example.webp', data: Buffer.from('RIFF0000WEBP').toString('base64') }
  const file = { format: DESIGN_BUNDLE_FORMAT, version: 1, design, images: [item] }
  const parse = patch => unpackDesign(JSON.stringify({ ...file, ...patch }))
  assert.deepEqual(unpackDesign(raw), { raw, images: [] })
  assert.equal(unpackDesign(raw + ' '.repeat(600000)), null)
  const read = parse({})
  assert.equal(read.raw, raw)
  assert.equal(matchBundleImages(read.images, [{ url: 'other' }, { url: item.url }]).get(1).mime, 'image/webp')
  assert.equal(matchBundleImages(read.images, [{ url: 'other' }]), null)
  for (const images of [[item, item], [{ ...item, source: 0 }], [{ ...item, data: 'invalid' }],
    [{ ...item, data: btoa('<svg></svg>') }], [{ ...item, data: item.data + '\n' }],
    Array.from({ length: MAX_BUNDLE_IMAGES + 1 }, (_, i) => ({ ...item, url: String(i) }))])
    assert.equal(parse({ images }), null)
  assert.equal(parse({ version: 2 }), null)
  assert.equal(parse({ design: { ...design, extra: 'x'.repeat(600000) } }), null)
})
const { emptyDoc, createSection, createWidget, validateBuilderDoc, SLOT_WIDGET_TYPES } = load('src/modules/site/domain/builder')
const { transferFragment, readReference } = load('src/modules/site/domain/builder-transfer')
const { pasteTransfer } = load('src/app/admin/builder/transfer-edits')
const { DEFAULT_LAYOUT } = load('src/modules/site/domain/builder-layout')

function fixture() {
  const section = createSection(2)
  section.anchor = 'featured'
  const column = section.columns[0]
  column.layout = { ...DEFAULT_LAYOUT, dir: 'grid', tracks: { desktop: 4, tablet: 2, mobile: 1 } }
  column.containers = [{ id: 'outer', layout: column.layout }, { id: 'inner', parentId: 'outer', layout: DEFAULT_LAYOUT }]
  const blocks = ['heading', 'image', 'button'].map(createWidget)
  blocks[0].span = { desktop: 3, tablet: 1, mobile: 1, rows: 1 }
  blocks[0].containerId = 'outer'
  blocks[1].containerId = blocks[2].containerId = 'inner'
  column.widgets = blocks
  const doc = { ...emptyDoc(), sections: [section] }
  doc.layout.footer = 'none'
  doc.code.js = 'private'
  return { doc, section, column, blocks, target: { kind: 'widget', sectionId: section.id, columnId: column.id, widgetId: blocks[0].id } }
}

test('design files remap visual groups across kits only by explicit current choices', async () => {
  const { styleResolver, readLinkedStyles } = load('src/modules/site/domain/builder-linked-styles')
  const source = 'ls_' + 'a'.repeat(24), parent = 'ls_' + 'b'.repeat(24), target = 'ls_' + 'c'.repeat(24)
  let kit = { styles: readLinkedStyles([
    { id:parent, name:'Source base', version:1, values:{bg:'#445566',bg2:'#667788',fontWeight:800} },
    { id:source, name:'Feature', version:2, parentId:parent, values:{fontSize:38} },
  ]) }
  const read = require('./connected-source-loader.cjs')({
    '@/extensions/server/modules': {}, '@/modules/catalog/server/storefront': {}, '@/modules/site/server/maintenance': {},
    '@/modules/site/server/builder-kit': { getBuilderKit: async fresh => { assert.equal(fresh,true); return kit } },
    '@/modules/site/server/builder': { sanitizeBuilderDoc: x => x, builderRevision: value => require('node:crypto').createHash('sha256').update(value).digest('hex') },
    '@/modules/site/server/components': {},
  })
  const { exportDesign, inspectDesign } = read('src/modules/site/server/http/admin/page-builder/design-file')
  const { doc, section, column, blocks } = fixture()
  section.adv = { linkedStyle:source, fontSize:24, styleOff:['fontWeight'], motion:'up' }
  column.adv = { linkedStyle:source, bg:'#123456' }
  blocks[0].adv = { linkedStyle:'preset_card' }
  const file = await exportDesign(doc, 'design')
  assert.equal(file.version,2)
  assert.equal(file.styles.length,2)
  assert.equal(JSON.stringify(file).includes(source),false)
  assert.equal(JSON.stringify(file).includes(parent),false)
  const destination = (color, archived = false) => ({ styles: readLinkedStyles([
    { id:source, name:'Unrelated', version:1, values:{fontSize:80} },
    { id:parent, name:'New base', version:1, values:{bg:color,fontWeight:700} },
    { id:target, name:'Feature', version:1, parentId:parent, values:{fontSize:24,shadow:'md'}, archived },
  ]) })
  kit = destination('#102030')
  const inspect = (mappings, value=file) => inspectDesign(JSON.stringify(value), mappings)
  const review = await inspect()
  assert.deepEqual(review.styleSources.map(s=>s.count),[2,1])
  assert.equal(review.fragment.sections[0].adv.linkedStyle,undefined)
  assert.equal(review.fragment.sections[0].adv.bg2,'#667788')
  assert.equal(review.fragment.sections[0].adv.fontWeight,undefined)
  const revision = review.styleTargets.find(t=>t.id===target).revision
  const map = { source:0, target, revision }
  const mapped = await inspect([map])
  const pasted = pasteTransfer(emptyDoc(),null,mapped.fragment,'design','home').doc
  const current = pasted.sections[0]
  assert.notEqual(current.id,section.id)
  assert.deepEqual(current.adv,{linkedStyle:target,styleOff:['fontWeight'],fontSize:24,motion:'up'})
  assert.equal(current.columns[0].widgets[0].adv.linkedStyle,undefined,'unselected sources stay detached')
  assert.equal(current.columns[0].widgets[0].adv.shadow,'md')
  const live = styleResolver(kit.styles)(pasted).sections[0]
  assert.equal(live.adv.bg,'#102030')
  assert.equal(live.adv.bg2,undefined)
  assert.equal(live.adv.fontWeight,undefined)
  assert.equal(live.adv.shadow,'md')
  assert.equal(live.columns[0].adv.bg,'#123456')
  assert.equal(live.columns[0].adv.fontWeight,700)
  for (const invalid of [[map,map],[{...map,source:2}],[{...map,source:'0'}],[{...map,values:{}}],null]) {
    assert.equal(await inspect(invalid),null)
  }
  for (const corrupt of [
    refs => refs[1].layers.push(refs[0].layers[0]),
    refs => refs[0].layers[0].id='unknown',
    refs => refs[0].layers[0].off=['customCss'],
    refs => refs[0].layers[0].inherited=['bg','bg'],
    refs => refs[0].layers[0].inherited=['fontWeight'],
    refs => refs[0].layers[0].inherited=['margin'],
    refs => refs[0].layers[0].linkedStyle=source,
    refs => refs[0].name='<invalid>',
  ]) {
    const broken=structuredClone(file)
    corrupt(broken.styles)
    assert.equal(await inspect(undefined,broken),null)
  }
  kit = destination('#203040')
  assert.equal((await inspect([map])).changedStyles,true,'a parent changed without changing the child version')
  kit = destination('#102030',true)
  assert.equal((await inspect([map])).changedStyles,true)
  assert.equal((await inspect()).styleTargets.some(t=>t.id===target),false)
  const flat = await exportDesign(review.fragment,'design')
  assert.equal(flat.version,1)
  assert.equal(await inspect([map],flat),null)
  assert.deepEqual((await inspect(undefined,flat)).fragment,review.fragment)
})

test('named feeds travel as empty slots with strict explicit destination choices and no source selectors', async () => {
  const { readFeedQuery } = load('src/modules/site/domain/builder')
  const { linkQuery } = load('src/modules/site/domain/builder-queries')
  const query = (type, hex, entries) => ({
    type, id:'fq_'+hex.repeat(24), name:'Featured', version:1,
    values:readFeedQuery(type,{entries,category:'local-'+hex,authors:'235689',paging:'server',limit:'6'},true),
  })
  const news=query('posts','a','98973'), shop=query('products','b','98972')
  let kit={queries:[news,shop]}, store=true, journal=true
  const closed=new Set()
  const read=require('./connected-source-loader.cjs')({
    '@/extensions/server/modules':{isModuleEnabled:async id=>journal && id==='journal'},
    '@/modules/catalog/server/storefront':{isStoreEnabled:async()=>store},
    '@/modules/site/server/maintenance':{closedSectionPlugins:async()=>closed},
    '@/modules/site/server/builder-kit':{getBuilderKit:async fresh=>{assert.equal(fresh,true);return kit}},
    '@/modules/site/server/builder':{sanitizeBuilderDoc:x=>x,listUserTemplates:async()=>[],builderRevision:v=>require('node:crypto').createHash('sha256').update(v).digest('hex')},
    '@/modules/site/server/components':{},
  })
  const {exportDesign,inspectDesign}=read('src/modules/site/server/http/admin/page-builder/design-file')
  const {doc,column}=fixture()
  column.widgets=[news,shop,news].map(q=>{
    const widget=createWidget(q.type)
    widget.props={...linkQuery(widget,q),cardGap:'24'}
    return widget
  })
  column.adv={linkedStyle:'preset_card'}
  const original=structuredClone(doc)
  const file=await exportDesign(doc,'design')
  assert.equal(file.version,3)
  assert.deepEqual(doc,original)
  assert.doesNotMatch(JSON.stringify(file),/fq_[a-f0-9]{24}|local-[ab]|9897[23]|235689/)
  assert.equal(file.queries.length,2)
  assert.equal(file.sections[0].columns[0].widgets[0].props.entries,'@missing')
  const inspect=(queries,styles,input=file)=>inspectDesign(JSON.stringify(input),styles,queries)
  const dest=query('posts','c','36,42'), product=query('products','d','71')
  kit={queries:[dest,product,{...news,archived:true}]}
  const review=await inspect()
  assert.deepEqual(review.querySources.map(q=>q.count),[2,1])
  assert.equal(review.queryTargets.length,2)
  assert.equal(review.queryTargets[0].values,undefined)
  const [a,b]=review.queryTargets.map(({id,revision},source)=>({source,target:id,revision}))
  const panel=review.styleTargets.find(s=>s.id==='preset_panel')
  const style=[{source:0,target:panel.id,revision:panel.revision}]
  for (const bad of [[],[a],[a,a],[a,{...b,source:2}],[a,{...b,extra:true}]]) assert.equal(await inspect(bad),null)
  assert.equal(await inspect(undefined,style),null)
  assert.equal((await inspect([a,{...a,source:1}])).changedQueries,true)
  assert.equal((await inspect([a,b],[{...style[0],revision:'old'}])).changedStyles,true)
  const mapped=await inspect([b,a],style)
  assert.equal(mapped.querySources,undefined)
  const output=validateBuilderDoc(mapped.fragment).sections[0].columns[0]
  assert.equal(output.adv.linkedStyle,panel.id)
  assert.deepEqual(output.widgets.map(w=>[w.props.queryId,w.props.entries,w.props.cardGap]),
    [[dest.id,'36,42','24'],[product.id,'71','24'],[dest.id,'36,42','24']])
  for(const corrupt of [
    f=>f.queries[0].widgets.pop(), f=>f.queries[1].widgets.push(f.queries[0].widgets[0]),
    f=>f.queries[1].type='posts', f=>f.queries[1].sourceId=shop.id, f=>delete f.queries,
    f=>f.sections[0].columns[0].widgets[0].props.entries='',
    f=>f.sections[0].columns[0].widgets[1].props.alternateCardId='foreign',
    f=>f.sections[0].columns[0].widgets[0].props.queryId=news.id,
  ]) {
    const forged=structuredClone(file)
    corrupt(forged)
    assert.equal(await inspect(undefined,undefined,forged),null)
  }
  store=false
  assert.equal((await inspect([a,b])).unavailableQueries,true)
  store=true
  closed.add('journal')
  assert.equal((await inspect()).unavailableQueries,true)
  closed.clear()
  dest.values.entries='32'
  assert.equal((await inspect([a,b])).changedQueries,true)
  kit={queries:[news,shop]}
  journal=false
  assert.equal(await exportDesign(doc,'design'),null)
  journal=true
  const safeOverride=structuredClone(doc)
  safeOverride.sections[0].columns[0].widgets[0].props.queryOverrides='limit'
  const safeFile=await exportDesign(safeOverride,'design')
  assert.equal(safeFile.queries[0].overrides[safeOverride.sections[0].columns[0].widgets[0].id].limit,'6')
  dest.values.entries='36,42'
  kit={queries:[dest,product]}
  const mappedSafe=await inspect([{source:0,target:dest.id,revision:a.revision},{source:1,target:product.id,revision:b.revision}],style,safeFile)
  assert.equal(mappedSafe.fragment.sections[0].columns[0].widgets[0].props.queryOverrides,'limit')
  assert.equal(mappedSafe.fragment.sections[0].columns[0].widgets[0].props.limit,'6')
  for(const props of [{queryOverrides:'category'},{queryOverrides:'authors'},{cardId:'foreign'},{queryId:shop.id},{queryId:''}]) {
    const altered=structuredClone(doc)
    Object.assign(altered.sections[0].columns[0].widgets[0].props,props)
    assert.equal(await exportDesign(altered,'design'),null)
  }
})

test('custom loop cards travel as empty slots with explicit compatible destination choices', async () => {
  const { readFeedQuery } = load('src/modules/site/domain/builder')
  const { doc, sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const cardDoc = doc([sec([col([w('dynamic-value', { field: 'title' })])])])
  const query = { type:'posts', id:'fq_'+ 'e'.repeat(24), name:'Stories', version:1,
    values:readFeedQuery('posts',{entries:'49',limit:'6'},true) }
  const sourceCard = { id:'card-source', name:'Source card', kind:'post', doc:cardDoc }
  const destinationCard = { id:'card-destination', name:'Destination card', kind:'post', doc:cardDoc }
  let kit={queries:[query]}, templates=[sourceCard]
  const read=require('./connected-source-loader.cjs')({
    '@/extensions/server/modules':{isModuleEnabled:async()=>true},
    '@/modules/catalog/server/storefront':{isStoreEnabled:async()=>true},
    '@/modules/site/server/maintenance':{closedSectionPlugins:async()=>new Set()},
    '@/modules/site/server/builder-kit':{getBuilderKit:async()=>kit},
    '@/modules/site/server/builder':{sanitizeBuilderDoc:x=>x,listUserTemplates:async()=>templates,builderRevision:v=>require('node:crypto').createHash('sha256').update(v).digest('hex')},
    '@/modules/site/server/components':{},
  })
  const { exportDesign, inspectDesign }=read('src/modules/site/server/http/admin/page-builder/design-file')
  const widget=w('posts',{queryId:query.id,...query.values,cardId:sourceCard.id,alternateCardId:sourceCard.id,
    queryOverrides:'paging,limit,sort',paging:'server',limit:'4',sort:'popular'})
  const source=doc([sec([col([widget])])])
  const file=await exportDesign(source,'design')
  assert.equal(file.version,3)
  assert.equal(file.cards.length,1)
  assert.equal(file.cards[0].refs.length,2)
  assert.equal(file.sections[0].columns[0].widgets[0].props.cardId,'')
  assert.ok(!JSON.stringify(file).includes(sourceCard.id))
  for (const corrupt of [
    f=>f.sections[0].columns[0].widgets[0].props.cardId='foreign-card',
    f=>delete f.queries, f=>f.cards[0].refs[1].field='cardId',
    f=>f.cards[0].refs[1].field='queryId', f=>f.cards[0].type='media',
    f=>f.queries[0].overrides[widget.id].entries='75',
  ]) {
    const forged=structuredClone(file)
    corrupt(forged)
    assert.equal(await inspectDesign(JSON.stringify(forged)),null)
  }
  templates=[destinationCard]
  const review=await inspectDesign(JSON.stringify(file))
  assert.equal(review.cardSources[0].count,2)
  const queryTarget=review.queryTargets[0], cardTarget=review.cardTargets.find(target=>target.id===destinationCard.id)
  assert.equal(cardTarget.id,destinationCard.id)
  assert.equal(review.cardSources[0].alternate,1)
  assert.ok(!review.cardTargets.some(t=>t.id==='loop-screen'))
  const q=[{source:0,target:queryTarget.id,revision:queryTarget.revision}]
  const c=[{source:0,target:cardTarget.id,revision:cardTarget.revision}]
  const apply=(queries,cards)=>inspectDesign(JSON.stringify(file),undefined,queries,cards)
  assert.equal(await apply(q),null)
  assert.equal(await apply(undefined,c),null)
  const mapped=await apply(q,c)
  const output=mapped.fragment.sections[0].columns[0].widgets[0]
  assert.deepEqual([output.props.queryId,output.props.cardId,output.props.alternateCardId],
    [queryTarget.id,destinationCard.id,destinationCard.id])
  assert.deepEqual([output.props.queryOverrides,output.props.limit,output.props.entries],['sort,limit,paging','4','49'])
  assert.deepEqual(validateBuilderDoc(mapped.fragment,'submission'),mapped.fragment)
  templates=[{...destinationCard,name:'Changed'}]
  assert.equal((await apply(q,c)).changedCards,true)
  templates=[{...destinationCard,doc:{...cardDoc,sections:[]}}]
  assert.equal((await apply(q,c)).changedCards,true)
  const media=w('media',{source:'cinema-movies',presentation:'grid',cardId:'loop-screen',entries:'75',entrySource:'cinema-movies'})
  assert.equal(await exportDesign(doc([sec([col([media])])]),'widget'),null)
  media.props.entries=''
  const clean=await exportDesign(doc([sec([col([media])])]),'widget')
  const props=clean.sections[0].columns[0].widgets[0].props
  Object.assign(props,{entries:'75',entrySource:'cinema-movies'})
  assert.equal(await inspectDesign(JSON.stringify(clean)),null)
})

test('blank panel image picks include dormant rows and masks without rewriting links or partially applying a long address', async () => {
  const {designImages}=load('src/modules/site/server/http/admin/page-builder/design-images')
  const {tabBlocks}=load('src/modules/site/domain/builder')
  const {withTabBlocks}=load('src/modules/site/domain/builder-tab-blocks')
  const {doc,column}=fixture()
  const src='/images/source.png', url='/files/local.webp'
  const hero=createWidget('hero')
  hero.id='local-hero'
  Object.assign(hero.props,{src,href:src,alt:src})
  hero.style.mask={shape:'custom',src,fit:'contain',size:65,x:50,y:50,repeat:'no-repeat'}
  const tabs=createWidget('tabs')
  tabs.props.items=JSON.stringify(['','Visible'].map(title=>withTabBlocks({title,tabColumns:'1'},[{columnId:'panel-1',widget:hero}])))
  column.widgets=[tabs]
  const design={kind:'design',fragment:validateBuilderDoc(doc,'submission')}
  const original=structuredClone(design)
  const review=await designImages(design,undefined,()=>assert.fail())
  assert.deepEqual(review.imageSources,[{url:src,count:4,mask:true}])
  const id=require('node:crypto').randomUUID()
  const apply=target=>designImages(design,[{assetId:id,revision:1,source:0}],async()=>new Map([[id,{revision:1,url:target}]]))
  const mapped=await apply(url)
  for(const row of JSON.parse(mapped.fragment.sections[0].columns[0].widgets[0].props.items)){
    const {widget}=tabBlocks(row)[0]
    assert.deepEqual([widget.props.src,widget.style.mask.src,widget.props.href,widget.props.alt],[url,url,src,src])
  }
  assert.deepEqual(await apply('/files/'+'a'.repeat(2050)+'.webp'),{incompatibleImages:true})
  assert.deepEqual(design,original)
})

test('local panel pictures transfer in hidden and visible entries while ordinary links stay unchanged', async () => {
  const {designImages}=load('src/modules/site/server/http/admin/page-builder/design-images')
  const {builderPublicationHtml}=load('src/modules/site/server/builder-publication')
  const {tabBlocks}=load('src/modules/site/domain/builder')
  const {withTabBlocks}=load('src/modules/site/domain/builder-tab-blocks')
  const {doc,column}=fixture()
  const src='/images/source.jpg', dest='/images/new.jpg'
  const blocks=[
    ['before-after',{before:src,after:src,alt:'Compare'}],
    ['testimonials',{items:JSON.stringify([{avatar:src,quote:'Hello',name:'Customer',href:'/hidden'}])}],
    ['team',{items:JSON.stringify([{photo:src,name:'Member',href:src}])}],
    ['logos',{items:JSON.stringify([{src,alt:'Brand',href:'/company'}])}],
    ['gallery',{items:JSON.stringify([{src,alt:'First',href:'/hidden',photoFocus:'left',maskUse:'off'}])}],
    ['filter-gallery',{items:JSON.stringify([{src,title:'عکس',titleEn:'Photo',group:'گل',groupEn:'Flower',href:'/hidden'}])}],
    ['carousel',{items:JSON.stringify([{src,href:'/slide',title:'View',maskUse:'bad',photoFocus:'bad'}])}],
  ].map(([type,props])=>({columnId:'panel-1',widget:{...createWidget(type),id:'local-'+type,props}}))
  const tabs=createWidget('tabs')
  column.widgets=[tabs]
  const build=()=>{
    tabs.props.items=JSON.stringify(['','Visible'].map(title=>withTabBlocks({title,tabColumns:'1'},blocks)))
    return {kind:'design',fragment:validateBuilderDoc(doc,'submission')}
  }
  const design=build()
  const review=await designImages(design,undefined,()=>assert.fail())
  assert.deepEqual(review.imageSources,[{url:src,count:16,mask:false}])
  const id=require('node:crypto').randomUUID()
  const apply=url=>designImages(design,[{assetId:id,revision:1,source:0}],async()=>new Map([[id,{revision:1,url}]]))
  const mapped=await apply(dest)
  for(const row of JSON.parse(mapped.fragment.sections[0].columns[0].widgets[0].props.items)){
    const [pair,quote,team,logos,gallery,filtered,carousel]=tabBlocks(row).map(block=>block.widget.props)
    assert.deepEqual(JSON.parse(gallery.items),[{src:dest,alt:'First',photoFocus:'left',maskUse:'off'}])
    assert.deepEqual(JSON.parse(filtered.items),[{src:dest,title:'عکس',titleEn:'Photo',group:'گل',groupEn:'Flower'}])
    assert.deepEqual(JSON.parse(carousel.items),[{src:dest,href:'/slide',title:'View'}])
    assert.deepEqual([pair.before,pair.after,JSON.parse(quote.items)[0].avatar,JSON.parse(team.items)[0].photo,
      JSON.parse(logos.items)[0].src,JSON.parse(team.items)[0].href],[dest,dest,dest,dest,dest,src])
  }
  const html=builderPublicationHtml(mapped.fragment,{},new Map())
  assert.equal(html.split(dest).length-1,8)
  assert.ok(html.includes('href="/slide"'))
  assert.ok(html.includes('href="/company"'))
  assert.doesNotMatch(html,/hidden/)
  assert.deepEqual(await apply('/images/'+'x'.repeat(650)),{incompatibleImages:true})
  for(const [index,key,value] of [[1,'avatar','http://invalid.test/img'],[2,'href','javascript:void(0)'],
    [4,'src','//invalid.test/a'],[5,'src','data:text/plain,x'],[6,'href','javascript:void(0)'],
    [3,'src','//invalid.test/a'],[3,'href','https://user@invalid.test'],[2,'photo','/'+'x'.repeat(600)]]){
    const props=blocks[index].widget.props, original=props.items
    props.items=JSON.stringify([{[key]:value}])
    assert.throws(build,/Invalid panel address/)
    props.items=original
  }
})

test('explicit image picks replace repeated slots once without rewriting links, text, bindings or masks by accident', async () => {
  const { designImages }=load('src/modules/site/server/http/admin/page-builder/design-images')
  const { doc, section, column }=fixture()
  const a='/images/source.png', b='/images/b.webp', c='https://example.invalid/pic.webp'
  const layer={device:'all',opacity:100,blend:'normal',x:50,y:50,fit:'cover'}
  const mask={shape:'custom',src:a,fit:'contain',size:65,x:50,y:50,repeat:'no-repeat'}
  section.style.bgImage=a
  section.style.layers=[
    {...layer,kind:'image',id:'pic',src:b,phone:{src:c,x:30,y:40},mask},
    {...layer,kind:'video',id:'film',src:'/images/movie.mp4',poster:a,autoplay:true,loop:true},
    {kind:'slideshow',id:'bg',device:'all',opacity:100,blend:'normal',seconds:3,duration:400,zoom:'out',
      transition:'fade',loop:true,autoplay:true,shuffle:false,slides:[{id:'a',src:a,x:55,y:20},{id:'b',src:b,x:10,y:40}]},
  ]
  function block(type,props){const w=createWidget(type);Object.assign(w.props,props);return w}
  const photo=block('image',{src:a,srcSource:'cover',alt:a,href:a})
  photo.style.mask=mask
  column.widgets=[photo,block('hero',{src:b,href:a}),block('before-after',{before:a,after:b}),
    block('video-box',{url:a,cover:c}),block('dynamic-value',{field:'cover',fallback:a}),
    block('dynamic-value',{field:'title',fallback:a}),block('hotspots',{src:a}),
    block('text',{html:'<img src="'+a+'">'}),block('button',{href:a,label:a})]
  const sequences=['gallery','filter-gallery','carousel','slides','logos','testimonials','team']
  const row={src:a,photo:a,avatar:a,href:a,text:a,maskUse:'off',photoFocus:'20% 30%'}
  section.columns[1].widgets=sequences.map(type=>block(type,{items:JSON.stringify([row,row])}))
  const design={kind:'design',fragment:validateBuilderDoc(doc,'submission')}
  const before=structuredClone(design)
  const review=await designImages(design,undefined,()=>assert.fail('review does not read any assets'))
  assert.deepEqual(review.imageSources,[{url:a,count:24,mask:true},{url:b,count:4,mask:false},{url:c,count:2,mask:false}])
  const id=require('node:crypto').randomUUID(),id2=require('node:crypto').randomUUID()
  const pick={source:0,assetId:id,revision:0}, second={source:1,assetId:id2,revision:4}
  const lookup=async()=>new Map([[id,{url:b,revision:0}],[id2,{url:'/images/c.jpg',revision:4}]])
  const mapped=await designImages(design,[second,pick],lookup)
  const output=mapped.fragment.sections[0], [image,hero,pair,video,cover,title,points,html,button]=output.columns[0].widgets
  assert.deepEqual([output.style.bgImage,output.style.layers[0].mask.src,output.style.layers[1].poster,
    output.style.layers[2].slides[0].src,image.props.src,image.style.mask.src,pair.props.before,cover.props.fallback,points.props.src],Array(9).fill(b))
  assert.deepEqual([hero.props.src,pair.props.after,output.style.layers[0].src,output.style.layers[2].slides[1].src],Array(4).fill('/images/c.jpg'))
  assert.deepEqual([image.props.alt,image.props.href,hero.props.href,video.props.url,title.props.fallback,button.props.href],Array(6).fill(a))
  assert.equal(html.props.html,'<img src="'+b+'" />')
  assert.equal(image.props.srcSource,'cover')
  assert.equal(video.props.cover,c)
  assert.equal(output.style.layers[0].phone.src,c)
  assert.equal(output.style.layers[1].src,'/images/movie.mp4')
  for(const widget of output.columns[1].widgets){
    const key=widget.type==='team'?'photo':widget.type==='testimonials'?'avatar':'src'
    const original=JSON.parse(before.fragment.sections[0].columns[1].widgets.find(w=>w.id===widget.id).props.items)
    assert.deepEqual(JSON.parse(widget.props.items),original.map(entry=>({...entry,[key]:b})))
  }
  for(const bad of [[],[pick,pick],[{...pick,assetId:'https://example.invalid'}],[{...pick,source:3}],
    [{...pick,url:b}],[{...pick,revision:-1}],[{...pick,source:'1'}]]){
    assert.equal(await designImages(design,bad,()=>assert.fail('invalid picks must fail before lookup')),null)
  }
  assert.equal((await designImages(design,[{...pick,revision:1}],lookup)).changedImages,true)
  assert.equal((await designImages(design,[pick],async()=>new Map())).changedImages,true)
  for(const url of ['/images/not-a-mask.jpg','https://example.invalid/image.webp','/files/'+'a'.repeat(610)+'.png']){
    assert.equal((await designImages(design,[pick],async()=>new Map([[id,{url,revision:0}]]))).incompatibleImages,true)
  }
  assert.deepEqual(design,before)
})

test('rich text and installed package image fields share choices, without trusting an imported field list', async () => {
  const { cleanRichText }=load('src/shared/content/sanitize')
  const { designImages }=load('src/modules/site/server/http/admin/page-builder/design-images')
  const id='cc-pabcdefg', pkg='demo-images'
  const src='/images/promo.webp?a=1&b=2', dest='/files/uploads/general/2026-12/here.webp'
  const fields=[{key:'art',type:'image'},{key:'action',type:'url'},{key:'caption',type:'text'},
    {key:'empty',type:'image',default:src}]
  const read=require('./connected-source-loader.cjs')({
    '@/extensions/server/modules':{},'@/modules/catalog/server/storefront':{},'@/modules/site/server/maintenance':{},
    '@/modules/site/server/builder-kit':{getBuilderKit:async()=>({})},
    '@/modules/site/server/builder':{sanitizeBuilderDoc:x=>x,builderRevision:v=>require('node:crypto').createHash('sha256').update(v).digest('hex')},
    '@/modules/site/server/components':{componentRegistry:async()=>({components:new Map([[id,{id,package:pkg,fields,js:''}]])})},
  })
  const {exportDesign,inspectDesign}=read('src/modules/site/server/http/admin/page-builder/design-file')
  const {doc,column}=fixture()
  const text=createWidget('text'), component=createWidget('component')
  const escaped=src.replace('&','&amp;')
  text.props.html=cleanRichText('<p><a href="'+escaped+'"><img alt="keep" src="'+escaped+'"></a></p>'+
    '<video src="/videos/trailer.mp4" poster="'+escaped+'"></video>'+
    '<figure data-mc-media="video" data-mc-src="/videos/trailer.mp4" data-mc-poster="'+escaped+'"></figure>')
  text.props.htmlEn=cleanRichText('<img src="'+escaped+'" title="unchanged">')
  component.props={componentId:id,values:JSON.stringify({art:src,action:src,caption:src})}
  column.widgets=[text,component]
  const file=await exportDesign(doc,'design')
  assert.deepEqual(file.components,[{id,package:pkg}])
  const inspect=()=>inspectDesign(JSON.stringify(file))
  const untrusted=structuredClone(file)
  untrusted.components[0].imageFields=['action']
  assert.equal(await inspectDesign(JSON.stringify(untrusted)),null)
  const reviewed=await designImages(await inspect(),undefined,()=>assert.fail())
  assert.deepEqual(reviewed.imageSources,[{url:src,count:5,mask:false}])
  const assetId=require('node:crypto').randomUUID()
  const picks=[{source:0,assetId,revision:0}]
  const result=await designImages(await inspect(),picks,async()=>new Map([[assetId,{url:dest,revision:0}]]),reviewed.imageSchema)
  const [rich,custom]=result.fragment.sections[0].columns[0].widgets
  assert.ok(rich.props.html.includes('href="'+escaped+'"'))
  assert.ok(rich.props.html.includes('src="/videos/trailer.mp4"'))
  assert.ok(rich.props.html.includes('poster="'+dest+'"'))
  assert.ok(rich.props.html.includes('data-mc-poster="'+dest+'"'))
  assert.ok(rich.props.html.includes('alt="keep" src="'+dest+'"'))
  assert.ok(rich.props.htmlEn.includes('src="'+dest+'" title="unchanged"'))
  assert.equal(cleanRichText(rich.props.html),rich.props.html)
  assert.deepEqual(JSON.parse(custom.props.values),{art:dest,action:src,caption:src})
  fields[0].type='text'
  fields[2].type='image'
  assert.equal((await designImages(await inspect(),picks,()=>assert.fail(),reviewed.imageSchema)).changedImageFields,true)
  assert.equal((await designImages(await inspect(),picks,()=>assert.fail())).changedImageFields,true)
})

test('copying an entire design inserts independent nested sections, preserving the destination chrome and unique anchors', () => {
  const { doc, column } = fixture(), dest = fixture()
  dest.doc.layout.footer = 'default'
  const before = structuredClone(dest.doc)
  const fragment = transferFragment(doc, { kind: 'design', id: '' })
  assert.equal(fragment.code.js, '')
  const next = pasteTransfer(dest.doc, dest.target, fragment, 'design', 'home')
  assert.deepEqual(dest.doc, before)
  assert.equal(next.doc.layout.footer, 'default')
  assert.equal(next.doc.sections[1].anchor, '')
  assert.equal(doc.sections[0].anchor, 'featured')
  const col = next.doc.sections[1].columns[0]
  assert.notEqual(col.id, column.id)
  assert.notEqual(col.widgets[0].id, column.widgets[0].id)
  assert.equal(col.layout.tracks.desktop, 4)
  assert.equal(validateBuilderDoc(next.doc).sections[1].columns[0].widgets[1].containerId, 'inner')
})

test('a single block leaves its old container and adopts the destination parent only when selected', () => {
  const { doc, blocks, target, column } = fixture()
  const fragment = transferFragment(doc, { kind: 'widget', id: blocks[1].id })
  const atRoot = pasteTransfer(doc, { ...target, kind: 'column' }, fragment, 'widget', 'home')
  assert.equal(atRoot.doc.sections[0].columns[0].widgets.at(-1).containerId, undefined)
  const inside = pasteTransfer(doc, target, fragment, 'widget', 'home')
  assert.equal(inside.doc.sections[0].columns[0].widgets[1].containerId, 'outer')
  assert.equal(column.widgets[1].containerId, 'inner')
  assert.equal(fragment.sections[0].columns[0].layout, undefined)
  const entire = transferFragment(doc, { kind: 'column', id: column.id })
  assert.deepEqual(pasteTransfer(doc, target, entire, 'column', 'home').doc.sections[0].columns[1].layout, column.layout)
})

test('pasting a nested group next to its original remaps IDs, retains order and refuses excess depth atomically', () => {
  const { doc, blocks, target } = fixture()
  const fragment = transferFragment(doc, { kind: 'group', id: blocks[1].id })
  const copied = pasteTransfer(doc, target, fragment, 'group', 'home')
  const col = validateBuilderDoc(copied.doc).sections[0].columns[0]
  assert.equal(col.containers.length, 3)
  assert.deepEqual(col.widgets.map(w => w.type), ['heading', 'image', 'button', 'image', 'button'])
  assert.notEqual(col.widgets[1].containerId, 'inner')
  assert.equal(col.containers.find(g => g.id === col.widgets[1].containerId).parentId, 'outer')
  const outer = transferFragment(doc, { kind: 'group', id: blocks[0].id })
  assert.equal(pasteTransfer(doc, { ...target, widgetId: blocks[2].id }, outer, 'group', 'home').error, 'limit')
  assert.equal(doc.sections[0].columns[0].widgets.length, 3)
})

test('protected layers, foreign chrome, malformed references and full columns never produce partial changes', () => {
  const { doc, target, column } = fixture()
  const source = fixture()
  for (const type of [...SLOT_WIDGET_TYPES, 'dashboard-part', 'site-header', 'site-footer', 'html']) {
    const widget = createWidget(type)
    if (type === 'html') widget.props.advanced = '1'
    source.column.widgets = [widget]
    assert.equal(pasteTransfer(doc, target, source.doc, 'section', 'home').error, 'protected')
  }
  assert.equal(readReference({ sourceId: '../home', tag: '0'.repeat(64), selection: { kind: 'design', id: '' } }), null)
  const part = transferFragment(doc, { kind: 'widget', id: target.widgetId })
  while (column.widgets.length < 12) column.widgets.push(createWidget('heading'))
  assert.equal(pasteTransfer(doc, target, part, 'widget', 'home').error, 'limit')
  assert.equal(column.widgets.length, 12)
})

test('design files preserve all five selection shapes and reject site references instead of rebinding them', () => {
  const { portableDesign, conflictingAnchor } = load('src/modules/site/domain/builder-design-file')
  const { doc, section, column, blocks } = fixture()
  assert.equal(conflictingAnchor(doc, fixture().doc), 'featured')
  assert.equal(conflictingAnchor(emptyDoc(), doc), undefined)
  assert.equal(conflictingAnchor(emptyDoc(), { ...doc, sections: [section, fixture().section] }), 'featured')
  for (const [kind, id] of Object.entries({ design: '', section: section.id, column: column.id, group: blocks[0].id, widget: blocks[1].id })) {
    const fragment = validateBuilderDoc(transferFragment(doc, { kind, id }))
    assert.equal(portableDesign({ kind, fragment }), true, kind)
    assert.equal(fragment.code.js, '')
    if (kind !== 'widget') assert.equal(portableDesign({ kind: 'widget', fragment }), false)
    const inserted = pasteTransfer(fixture().doc, null, fragment, kind, 'home')
    assert.ok(inserted.doc)
    assert.notEqual(inserted.doc.sections.at(-1).id, section.id)
  }
  for (const type of ['html', 'template', 'posts', 'products', 'form', 'panel', 'content-switch', ...SLOT_WIDGET_TYPES]) {
    column.widgets = [createWidget(type)]
    assert.equal(portableDesign({ kind: 'design', fragment: doc }), false, type)
  }
  column.widgets = [createWidget('component')]
  assert.equal(portableDesign({ kind: 'design', fragment: doc }), false)
  const packageComponent = createWidget('component')
  packageComponent.props.componentId = 'cc-pabcdefg'
  column.widgets = [packageComponent]
  assert.equal(portableDesign({ kind: 'design', fragment: doc }), false)
  const dependency = { id: 'cc-pabcdefg', package: 'demo-theme' }
  column.widgets.push({ ...createWidget('component'), props: { ...packageComponent.props } })
  const accepts = components => portableDesign({ kind: 'design', fragment: doc, components })
  assert.equal(accepts([dependency]), true)
  const packageFragment = transferFragment(doc, { kind: 'design', id: '' })
  assert.equal(pasteTransfer(fixture().doc, null, packageFragment, 'design', 'home').doc.sections[1].columns[0].widgets[0].type, 'component')
  for (const invalid of [[null], {}, [dependency, dependency], [{ ...dependency, id: 'cc-u1234567' }],
    [{ ...dependency, package: 'demo.theme' }], [{ ...dependency, package: 'a'.repeat(51) }]]) {
    assert.equal(accepts(invalid), false)
  }
  const tabs = createWidget('tabs')
  column.widgets = [tabs]
  tabs.props.items = JSON.stringify([{ title: 'Private', templateId: 'saved' }])
  assert.equal(portableDesign({ kind: 'design', fragment: doc }), false)
  tabs.props.items = JSON.stringify([{ title: '', templateId: 'saved', tabImage0: 'image:photo', tabSrc0: '/photo.png', tabAlt0: 'Local' }])
  assert.equal(portableDesign({ kind: 'design', fragment: doc }), false, 'untitled rows cannot leak template identifiers or their local images')
  tabs.props.items = JSON.stringify([{ title: 'Public', text: 'Local text' }])
  assert.equal(portableDesign({ kind: 'design', fragment: doc }), true)
  for (const adv of [{ linkedStyle: 'local' }, { customCss: 'color:red' }, { classes: ['local'] }]) {
    column.adv = adv
    assert.equal(portableDesign({ kind: 'design', fragment: doc }), false)
  }
})
