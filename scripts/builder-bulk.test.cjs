const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()

const { emptyDoc, createSection, createWidget } = load('src/modules/site/domain/builder')
const { applyBulkAction, bulkWidgetIds } = load('src/app/admin/builder/bulk-operations')

function fixture() {
  const section = createSection(2)
  const [first, second] = section.columns
  const heading = createWidget('heading')
  const space = createWidget('spacer')
  const note = createWidget('text')
  const slot = createWidget('surface-content')
  first.widgets = [heading, space, note, slot]
  return { doc: { ...emptyDoc(), sections: [section] }, section, first, second, heading, space, note, slot }
}

test('align and paste act on the batch while preserving visibility and protected widgets', () => {
  const { doc, heading, space, slot } = fixture()
  heading.adv = { customCss: 'selector { color: red }', fontSize: 24, hiddenT: true }
  const picked = new Set([space.id, heading.id])
  const aligned = applyBulkAction(doc, picked, { kind: 'align', align: 'center' })
  const styled = applyBulkAction(aligned.doc, picked, { kind: 'style', style: { color: '#123456', customCss: 'selector { color: blue }' } })
  const [first, second] = styled.doc.sections[0].columns
  assert.deepEqual(first.widgets.slice(0, 2).map(widget => widget.style.align), ['center', 'center'])
  assert.equal(first.widgets[0].adv.color, '#123456')
  assert.match(first.widgets[0].adv.customCss, /color: blue/)
  assert.equal(first.widgets[0].adv.hiddenT, true)
  assert.equal(first.widgets[1].adv.hiddenT, undefined)
  assert.equal(first.widgets[3], slot)
  assert.equal(second, doc.sections[0].columns[1])
  assert.equal(applyBulkAction(styled.doc, picked, { kind: 'align', align: 'center' }).doc, styled.doc)
  assert.equal(bulkWidgetIds(doc).has(slot.id), false)
  const post = createWidget('content')
  const product = createWidget('product-purchase')
  doc.sections[0].columns[0].widgets.push(post, product)
  for (const id of [slot.id, post.id, product.id]) {
    assert.equal(bulkWidgetIds(doc).has(id), false)
    assert.deepEqual(applyBulkAction(doc, new Set([id]), { kind: 'duplicate' }), { error: 'stale' })
  }
})

test('duplicating uses fresh IDs, original ordering, and no new container references', () => {
  const { doc, first, heading, note } = fixture()
  first.containers = [{ id: 'group-one', name: 'Group' }]
  heading.containerId = 'group-one'
  const result = applyBulkAction(doc, new Set([note.id, heading.id]), { kind: 'duplicate' })
  const widgets = result.doc.sections[0].columns[0].widgets
  const [firstCopy, secondCopy] = [...result.selection]
  assert.deepEqual(widgets.map(widget => widget.id), [heading.id, firstCopy, first.widgets[1].id, note.id, secondCopy, first.widgets[3].id])
  assert.notEqual(firstCopy, heading.id)
  assert.equal(widgets[1].containerId, 'group-one')
  assert.equal(first.widgets.length, 4)
})

test('moving out of a column retains widget IDs and source order and compacts departed groups', () => {
  const { doc, section, first, second, heading, space, note, slot } = fixture()
  first.containers = [{ id: 'group-one', name: 'Group' }]
  heading.containerId = 'group-one'
  const top = createWidget('heading')
  second.widgets = [top]
  const picked = new Set([note.id, heading.id])
  const result = applyBulkAction(doc, picked, { kind: 'move', target: { sectionId: section.id, columnId: second.id } })
  const [from, to] = result.doc.sections[0].columns
  assert.deepEqual(from.widgets.map(widget => widget.id), [space.id, slot.id])
  assert.deepEqual(to.widgets.map(widget => widget.id), [top.id, heading.id, note.id])
  assert.equal(from.containers, undefined)
  assert.equal(to.widgets[1].containerId, undefined)
  assert.equal(first.widgets[0].containerId, 'group-one')
})

test('invalid or oversized moves and duplicates leave the original document unchanged', () => {
  const { doc, section, first, second, heading, note } = fixture()
  second.widgets = Array.from({ length: 11 }, () => createWidget('heading'))
  const pick = new Set([heading.id, note.id])
  assert.deepEqual(applyBulkAction(doc, pick, { kind: 'move', target: { sectionId: section.id, columnId: second.id } }), { error: 'limits' })
  assert.deepEqual(applyBulkAction(doc, pick, { kind: 'move', target: { sectionId: section.id, columnId: 'missing' } }), { error: 'target' })
  first.widgets.push(...Array.from({ length: 7 }, () => createWidget('heading')))
  assert.deepEqual(applyBulkAction(doc, pick, { kind: 'duplicate' }), { error: 'limits' })
  assert.equal(first.widgets.length, 11)
  assert.equal(second.widgets.length, 11)
})

const { validateBuilderDoc, cloneSections } = load('src/modules/site/domain/builder')
const { layoutItems, containerChain } = load('src/modules/site/domain/builder-layout')
const { wrapWidget, unwrapContainer, editContainer } = load('src/app/admin/builder/container-edits')
const { moveWidget } = load('src/app/admin/builder/state')

test('container membership remains in the same document, bounded, ordered and editable after reload', () => {
  const {doc, first, second, section, heading, note, slot} = fixture()
  first.widgets.push(createWidget('dashboard-part'))
  assert(!bulkWidgetIds(doc).has(first.widgets.at(-1).id))
  first.layout = {dir:'grid',tracks:{desktop:15,tablet:5,mobile:0}}
  heading.span = {desktop:8,tablet:4,mobile:2,rows:100}
  const picked = new Set([note.id,heading.id])
  const grouped = applyBulkAction(doc,picked,{kind:'group', name:'Intro'})
  const saved = validateBuilderDoc(grouped.doc)
  const column = saved.sections[0].columns[0]
  assert.deepEqual(column.layout.tracks,{desktop:12,tablet:5,mobile:1})
  assert.deepEqual(column.containers[0].span,{desktop:8,tablet:4,mobile:2,rows:6})
  assert.deepEqual(layoutItems(column)[0].children.map(it=>it.widget.id),[heading.id,note.id])
  const deep = wrapWidget(column,column.widgets[0],'Details')
  const deepest = wrapWidget(deep,deep.widgets[0],'Text')
  assert.equal(containerChain(deepest.containers,deepest.widgets[0].containerId).length,3)
  assert.equal(wrapWidget(deepest,deepest.widgets[0],'Fourth'),deepest)
  assert.equal(editContainer(deepest,deepest.containers[0].id,{parentId:deepest.containers[2].id}),deepest)
  const promoted=unwrapContainer(deepest,deepest.containers[0].id)
  assert.equal(promoted.containers.length,2)
  assert.deepEqual(promoted.containers[0].span,deepest.containers[0].span)
  saved.sections[0].columns[0]=deepest
  const cloned = validateBuilderDoc({...saved,sections:[...saved.sections,...cloneSections(saved.sections)]})
  const copy = cloned.sections[1].columns[0]
  assert.notEqual(copy.widgets[0].id,heading.id)
  assert.equal(layoutItems(copy)[0].children.length,2)
  const moved=moveWidget(saved,{sectionId:section.id,columnId:first.id,widgetId:heading.id},{sectionId:section.id,columnId:second.id})
  const [origin,target]=validateBuilderDoc(moved.doc).sections[0].columns
  assert.equal(origin.containers.length,1)
  assert.equal(target.widgets[0].containerId,undefined)
  assert.equal(target.widgets[0].id,heading.id)
  assert.equal(origin.widgets.find(w=>w.id===slot.id).type,'surface-content')
})

test('cycles, unknown group references and owner-slot nesting cannot enter the document', () => {
  const {doc, first, slot} = fixture()
  first.containers = [{id:'a',parentId:'b'},{id:'b',parentId:'a'}]
  assert.throws(()=>validateBuilderDoc(doc),/container/)
  first.containers = [{id:'a'}]
  first.widgets[0].containerId='missing'
  assert.throws(()=>validateBuilderDoc(doc),/container/)
  first.widgets[0].containerId='a'
  slot.containerId='a'
  assert.throws(()=>validateBuilderDoc(doc),/container/)
  delete slot.containerId
  first.containers[0].widgets=[{type:'html',props:{js:'should-be-ignored'}}]
  assert.equal(validateBuilderDoc(doc).sections[0].columns[0].containers[0].widgets,undefined)
})

test('a no-op drag keeps the only member of a styled container and preserves its wrapper', () => {
  const {doc,section,first,heading}=fixture()
  const wrapped=wrapWidget(first,heading,'Protected layout')
  section.columns[0]=wrapped
  const ref={sectionId:section.id,columnId:first.id,widgetId:heading.id}
  const moved=moveWidget(doc,ref,{...ref,index:0})
  assert.equal(moved.doc,doc)
  const additional=load('src/app/admin/builder/state').addWidget(doc,section.id,first.id,'text',1,wrapped.containers[0].id)
  assert.equal(additional.doc.sections[0].columns[0].widgets[1].containerId,wrapped.containers[0].id)
})
