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

test('scroll sequences can share one section, keep existing clocks, or reset individually in one edit', () => {
  const { defaultSequence } = load('src/app/admin/builder/motion-sequence')
  const { doc, heading, note } = fixture()
  const other = createSection(1)
  const remote = createWidget('heading')
  other.columns[0].widgets = [remote]
  doc.sections.push(other)
  const ids = new Set([heading.id,remote.id])
  heading.adv = { parallax:12, timing:{ axis:'x' } }
  const apply = (doc, source) => applyBulkAction(doc, ids, { kind:'sequence', options:{ ...defaultSequence('view'), source } }).doc
  const linked = apply(doc, 'linked:' + other.id)
  const first = d => d.sections[0].columns[0].widgets[0]
  const last = d => d.sections[1].columns[0].widgets[0]
  assert.deepEqual(first(linked).adv.timing,{ axis:'x', timeline:'linked', sourceSection:other.id })
  assert.deepEqual(last(linked).adv.timing,{ timeline:'section',entry:[12,57] })
  assert.equal(linked.sections[0].columns[0].widgets[2],note)
  assert.equal(apply(linked, 'keep'), linked)
  assert.equal(apply(linked, 'linked:gone'),linked)
  assert.equal(first(apply(linked,'section')).adv.timing.timeline,'section')
  const reset = apply(linked, 'layer')
  assert.deepEqual(first(reset).adv.timing,{ axis:'x' })
  assert.deepEqual(last(reset).adv.timing,{ entry:[12,57] })
})

test('motion sequences keep layer order across nested groups and columns, or respect checkbox order', () => {
  const { defaultSequence } = load('src/app/admin/builder/motion-sequence')
  const { doc, first, second, heading, note, space, slot } = fixture()
  first.containers = [{ id: 'group', name: 'Group' }, { id: 'inside', parentId: 'group' }]
  heading.containerId = 'inside'
  note.containerId = 'inside'
  const last = createWidget('heading')
  second.widgets = [last]
  heading.adv = { motion: 'zoom', linkedStyle: 'preset_card', loop: 'pulse', timing: { iterations: 3, disabled: ['mobile'], entry: [8, 61] } }
  const picked = new Set([space.id, last.id, note.id, heading.id])
  const action = { kind: 'sequence', options: { ...defaultSequence('load'), effect: 'keep' } }
  const apply = (input, a) => applyBulkAction(input, picked, a).doc
  const widgets = d => d.sections[0].columns.flatMap(c => c.widgets).filter(w => picked.has(w.id))
  const delays = d => widgets(d).map(w => w.adv.timing.delay ?? 0)
  const timed = apply(doc, action)
  assert.deepEqual(delays(timed), [0, 240, 120, 360])
  assert.equal(timed.sections[0].columns[0].widgets[3], slot)
  assert.equal(widgets(timed)[0].adv.motion, 'zoom')
  assert.equal(widgets(timed)[1].adv.motion, 'up')
  assert.equal(widgets(timed)[0].adv.timing.entry, undefined)
  assert.equal(apply(timed, action), timed)
  assert.deepEqual(delays(apply(timed, { ...action, options: { ...action.options, order: 'selection' } })), [360, 0, 240, 120])
  const view = apply(timed, { kind: 'sequence', options: { ...defaultSequence('view'), order: 'reverse' } })
  assert.deepEqual(widgets(view).map(w => w.adv.timing?.entry), [[36, 81], [12, 57], [24, 69], undefined])
  assert.equal(widgets(view)[1].adv.timing.delay, undefined)
  const cleared = apply(view, { kind: 'remove-entry' })
  assert.deepEqual(widgets(cleared)[0].adv, { linkedStyle: 'preset_card', loop: 'pulse', timing: { iterations: 3, disabled: ['mobile'] } })
  assert.equal(widgets(cleared)[1].adv, undefined)
  assert.equal(apply(cleared, { kind: 'remove-entry' }), cleared)
  assert.deepEqual(heading.adv.timing.entry, [8, 61])
  assert.deepEqual(applyBulkAction(doc, new Set([heading.id, slot.id]), action), { error: 'stale' })
})

test('stagger plans fit delay and scroll bounds, with symmetric starts for even and odd counts', () => {
  const { sequencePlan, defaultSequence } = load('src/app/admin/builder/motion-sequence')
  const starts = (count, order) => sequencePlan(count, { ...defaultSequence('load'), order }).tracks.map(t => t.start)
  assert.deepEqual(starts(4, 'center'), [120, 0, 0, 120])
  assert.deepEqual(starts(5, 'edges'), [0, 120, 240, 120, 0])
  const timed = sequencePlan(4, { ...defaultSequence('load'), step: 2000 })
  assert.equal(timed.compressed, true)
  assert.deepEqual(timed.tracks.map(t => t.start), [0, 1000, 2000, 3000])
  for (const count of [1, 8, 120]) {
    const view = sequencePlan(count, { ...defaultSequence('view'), start: 99, step: 90, duration: 80 })
    assert(view.compressed && view.tracks.every(t => t.start >= 0 && t.start < t.end && t.end <= 100))
    assert.equal(view.tracks.at(-1).end, 100)
  }
})

test('batch breakpoints change only selected style limits and reset without breaking links or effects', () => {
  const { doc, heading, note, space, slot } = fixture()
  const timing = { disabled: ['mobile'], breakpoints: { mobile: 550, tablet: 920 } }
  heading.adv = { linkedStyle: 'brand', fontSizeT: 24, loop: 'pulse', timing, hiddenT: true }
  note.adv = { styleBreakpoints: { mobile: 560, tablet: 880 } }
  const selected = new Set([heading.id, space.id])
  const limits = { mobile: 510, tablet: 905 }
  const apply = (source, limits) => applyBulkAction(source, selected, { kind: 'style-breakpoints', limits })
  const next = apply(doc, limits)
  const [a, b, c, d] = next.doc.sections[0].columns[0].widgets
  assert.deepEqual(a.adv, { ...heading.adv, styleBreakpoints: limits })
  assert.deepEqual(b.adv, { styleBreakpoints: limits })
  assert.equal(c, note)
  assert.equal(d, slot)
  assert.equal(next.selection, selected)
  assert.equal(apply(next.doc, limits).doc, next.doc)
  const follow = (source, enabled) => applyBulkAction(source, selected, { kind: 'kit-breakpoints', follow: enabled }).doc
  const linked = follow(next.doc, true)
  assert.equal(linked.sections[0].columns[0].widgets[0].adv.kitBreakpoints, true)
  assert.equal(linked.sections[0].columns[0].widgets[2], note)
  assert.equal(follow(linked, true), linked)
  assert.deepEqual(follow(linked, false), next.doc)
  assert.deepEqual(apply(linked, limits).doc, next.doc)
  assert.deepEqual(apply(next.doc, { mobile: 820, tablet: 720 }), { error: 'limits' })
  assert.deepEqual(applyBulkAction(doc, new Set([slot.id, space.id]), { kind: 'style-breakpoints', limits }), { error: 'stale' })
  for (const reset of [undefined, { mobile: 767, tablet: 1024 }]) {
    const [first, second] = apply(next.doc, reset).doc.sections[0].columns[0].widgets
    assert.deepEqual(first.adv, heading.adv)
    assert.equal(second.adv, undefined)
  }
})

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
