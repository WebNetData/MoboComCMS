const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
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
    '@/modules/site/server/builder':{sanitizeBuilderDoc:x=>x,builderRevision:v=>require('node:crypto').createHash('sha256').update(v).digest('hex')},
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
  for(const props of [{queryOverrides:'limit'},{cardId:'foreign'},{queryId:shop.id},{queryId:''}]) {
    const altered=structuredClone(doc)
    Object.assign(altered.sections[0].columns[0].widgets[0].props,props)
    assert.equal(await exportDesign(altered,'design'),null)
  }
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
  tabs.props.items = JSON.stringify([{ title: 'Public', text: 'Local text' }])
  assert.equal(portableDesign({ kind: 'design', fragment: doc }), true)
  for (const adv of [{ linkedStyle: 'local' }, { customCss: 'color:red' }, { classes: ['local'] }]) {
    column.adv = adv
    assert.equal(portableDesign({ kind: 'design', fragment: doc }), false)
  }
})
