const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()

const { emptyDoc, createSection, createWidget, validateBuilderDoc, SLOT_WIDGET_TYPES } = load('src/modules/site/domain/builder')
const { DEFAULT_LAYOUT } = load('src/modules/site/domain/builder-layout')
const { moveLayer, moveParentGroup, moveSelectedLayers } = load('src/app/admin/builder/layer-moves')

function fixture() {
  const section = createSection(2)
  const [first, second] = section.columns
  const heading = createWidget('heading'), text = createWidget('text'), button = createWidget('button')
  first.widgets = [heading, text, button]
  const target = { kind: 'widget', sectionId: section.id, columnId: first.id, widgetId: text.id }
  const doc = { ...emptyDoc(), sections: [section, createSection(1)] }
  return { doc, section, first, second, heading, text, button, target }
}

test('reordering sections and columns is immutable and keeps identities, names and widths', () => {
  const { doc, section, first, second } = fixture()
  section.layerName = 'صفحهٔ معرفی'
  first.layerName = 'Copy'
  second.layerName = 'Artwork'
  first.width = 35
  second.width = 65
  const moved = moveLayer(doc, { kind: 'section', sectionId: section.id }, 1)
  assert.equal(moved.position, 2)
  assert.equal(moved.total, 2)
  assert.equal(moved.doc.sections[1], section)
  const shifted = moveLayer(moved.doc, { kind: 'column', sectionId: section.id, columnId: second.id }, -1)
  assert.deepEqual(shifted.doc.sections[1].columns.map(column => column.width), [65, 35])
  assert.equal(shifted.doc.sections[1].columns[0], second)
  assert.equal(shifted.doc.sections[1].columns[1], first)
  assert.equal(shifted.doc.sections[1].layerName, 'صفحهٔ معرفی')
  assert.deepEqual(shifted.doc.sections[1].columns.map(column => column.layerName), ['Artwork', 'Copy'])
  assert.equal(doc.sections[0], section)
  assert.deepEqual(section.columns, [first, second])
  assert.doesNotThrow(() => validateBuilderDoc(shifted.doc))
})

test('grid members only cross siblings in the same container and move by rendered order', () => {
  const { doc, section, first, heading, text, target, button } = fixture()
  const layout = { ...DEFAULT_LAYOUT, dir: 'grid', tracks: { desktop: 3, tablet: 2, mobile: 1 } }
  first.layout = layout
  const group = { id: 'group-one', name: 'Cards', layout, tone: 'none', inset: 0, radius: 0 }
  first.containers = [group, { ...group, id: 'child', parentId: group.id }]
  const tail = createWidget('image')
  heading.containerId = text.containerId = 'child'
  heading.layerName = 'Collection title'
  text.layerName = 'یادداشت سردبیر'
  heading.span = { desktop: 2, tablet: 1, mobile: 1, rows: 2 }
  // Old drafts can store an unrelated item between members of the same group.
  first.widgets = [heading, button, text, tail]
  const snapshot = JSON.stringify(doc)
  const moved = moveLayer(doc, target, -1)
  assert.equal(moved.position, 1)
  assert.equal(moved.total, 2)
  const result = moved.doc.sections[0].columns[0]
  assert.deepEqual(result.widgets, [text, heading, button, tail])
  assert.equal(result.widgets[1], heading)
  assert.deepEqual(result.widgets.slice(0, 2).map(widget => widget.layerName), ['یادداشت سردبیر', 'Collection title'])
  assert.deepEqual(result.containers, first.containers)
  assert.equal(JSON.stringify(doc), snapshot, 'prior state remains available to Undo')
  assert.deepEqual(moveLayer(moved.doc, target, -1), { error: 'first' })
  const acrossGroup = moveLayer(doc, { ...target, widgetId: button.id }, -1)
  assert.deepEqual(acrossGroup.doc.sections[0].columns[0].widgets, [button, heading, text, tail])
  assert.equal(acrossGroup.doc.sections[0].id, section.id)
  assert.doesNotThrow(() => validateBuilderDoc(acrossGroup.doc))
})

test('protected slots and their enclosing layers stay pinned', () => {
  for (const kind of [...SLOT_WIDGET_TYPES, 'dashboard-part']) {
    const { doc, section, first, target, heading, button } = fixture()
    const slot = createWidget(kind)
    first.widgets = [slot, heading, button]
    for (const layer of [
      { kind: 'section', sectionId: section.id },
      { kind: 'column', sectionId: section.id, columnId: first.id },
      { ...target, widgetId: slot.id },
    ]) assert.deepEqual(moveLayer(doc, layer, 1), { error: 'protected' }, kind)
    assert.deepEqual(moveLayer(doc, { ...target, widgetId: heading.id }, -1), { error: 'protected' })
    assert.deepEqual(moveLayer(doc, { ...target, widgetId: button.id }, -1).doc.sections[0].columns[0].widgets, [slot, button, heading])
  }
})

test('boundaries, stale selections and code mode cannot create an edit', () => {
  const { doc, target, heading, button } = fixture()
  assert.deepEqual(moveLayer(doc, { ...target, widgetId: heading.id }, -1), { error: 'first' })
  assert.deepEqual(moveLayer(doc, { ...target, widgetId: button.id }, 1), { error: 'last' })
  assert.deepEqual(moveLayer(doc, { ...target, widgetId: 'absent' }, 1), { error: 'missing' })
  assert.deepEqual(moveLayer({ ...doc, mode: 'code' }, target, 1), { error: 'missing' })
})

function group(id, parentId, span) {
  return { id, parentId, name: id, layout: { ...DEFAULT_LAYOUT, dir: 'grid' }, tone: 'none', inset: 0, radius: 0, span }
}

test('selected runs move one position while preserving their members and the gaps between runs', () => {
  const { doc, first, heading, text, button } = fixture()
  const left = createWidget('heading'), middle = createWidget('image'), right = createWidget('text')
  first.widgets = [left, heading, text, middle, button, right]
  const selected = new Set([button.id, text.id, heading.id])
  const up = moveSelectedLayers(doc, selected, -1)
  assert.deepEqual(up.doc.sections[0].columns[0].widgets, [heading, text, left, button, middle, right])
  const down = moveSelectedLayers(doc, selected, 1)
  assert.deepEqual(down.doc.sections[0].columns[0].widgets, [left, middle, heading, text, right, button])
  assert.equal(up.doc.sections[1], doc.sections[1])
  assert.equal(up.doc.sections[0].columns[1], doc.sections[0].columns[1])
  assert.deepEqual(first.widgets, [left, heading, text, middle, button, right])
})

test('complete nested groups move as the outermost selected group, including single-member groups', () => {
  const { doc, first, heading, text, button } = fixture()
  const span = { desktop: 2, tablet: 1, mobile: 1, rows: 2 }
  first.containers = [group('outer', undefined, span), group('inner', 'outer'), group('one')]
  heading.containerId = 'inner'
  heading.span = span
  text.containerId = 'outer'
  button.containerId = 'one'
  const lead = createWidget('image'), middle = createWidget('heading'), tail = createWidget('text')
  first.widgets = [lead, heading, middle, text, button, tail]
  const snapshot = JSON.stringify(doc)
  const moved = moveSelectedLayers(doc, new Set([button.id, heading.id, text.id]), -1)
  const result = moved.doc.sections[0].columns[0]
  assert.deepEqual(result.widgets, [heading, text, lead, button, middle, tail])
  assert.equal(result.widgets[0], heading)
  assert.equal(result.widgets[0].span, span)
  assert.equal(result.containers, first.containers)
  assert.equal(JSON.stringify(doc), snapshot)
  assert.doesNotThrow(() => validateBuilderDoc(moved.doc))
})

test('partial groups move only inside their own parents alongside selected siblings in other columns', () => {
  const { doc, first, second, heading, text, button } = fixture()
  first.containers = [group('outer'), group('inner', 'outer')]
  heading.containerId = text.containerId = 'inner'
  first.widgets = [heading, text, button]
  const start = createWidget('image'), end = createWidget('text')
  second.widgets = [start, end]
  const result = moveSelectedLayers(doc, new Set([text.id, end.id]), -1)
  assert.deepEqual(result.doc.sections[0].columns[0].widgets, [text, heading, button])
  assert.deepEqual(result.doc.sections[0].columns[1].widgets, [end, start])
  assert.equal(result.doc.sections[0].columns[0].widgets[0].containerId, 'inner')
})

test('one blocked parent or stale widget prevents the entire selection from moving', () => {
  const { doc, first, second, heading, text, button } = fixture()
  const lead = createWidget('heading')
  second.widgets = [lead, createWidget('image')]
  const snapshot = JSON.stringify(doc)
  assert.deepEqual(moveSelectedLayers(doc, new Set([text.id, lead.id]), -1), { error: 'first' })
  assert.deepEqual(moveSelectedLayers(doc, new Set([heading.id, button.id]), 1), { error: 'last' })
  assert.deepEqual(moveSelectedLayers(doc, new Set([heading.id, 'stale']), -1), { error: 'missing' })
  assert.deepEqual(moveSelectedLayers(doc, new Set(), 1), { error: 'missing' })
  assert.deepEqual(moveSelectedLayers({ ...doc, mode: 'code' }, new Set([text.id]), 1), { error: 'missing' })
  assert.equal(JSON.stringify(doc), snapshot)
  assert.deepEqual(first.widgets, [heading, text, button])
})

test('a protected descendant pins its group for both single and bulk moves', () => {
  const { doc, first, heading, text, button, target } = fixture()
  const slot = createWidget('dashboard-part')
  first.containers = [group('outer'), group('inner', 'outer')]
  slot.containerId = 'inner'
  first.widgets = [heading, slot, text, button]
  assert.deepEqual(moveLayer(doc, target, -1), { error: 'protected' })
  assert.deepEqual(moveSelectedLayers(doc, new Set([text.id, button.id]), -1), { error: 'protected' })
  assert.deepEqual(moveSelectedLayers(doc, new Set([slot.id, text.id]), 1), { error: 'protected' })
  assert.deepEqual(moveParentGroup(doc, { ...target, widgetId: slot.id }, 1), { error: 'protected' })
})

test('an explicit group move acts at the immediate parent level and retains the selection', () => {
  const { doc, first, heading, text, button, target } = fixture()
  first.containers = [
    { ...group('outer'), name: 'Featured content' },
    { ...group('inner', 'outer'), name: 'گروه دکمه‌ها' },
  ]
  heading.containerId = 'outer'
  text.containerId = button.containerId = 'inner'
  const outside = createWidget('image')
  first.widgets = [heading, text, button, outside]
  const result = moveParentGroup(doc, target, -1)
  assert.equal(result.position, 1)
  assert.equal(result.total, 2)
  const movedColumn = result.doc.sections[0].columns[0]
  assert.deepEqual(movedColumn.widgets, [text, button, heading, outside])
  assert.equal(movedColumn.containers.find(container => container.id === 'inner').name, 'گروه دکمه‌ها')
  assert.equal(movedColumn.containers.find(container => container.id === 'outer').name, 'Featured content')
  assert.deepEqual(moveParentGroup(result.doc, target, -1), { error: 'first' })
  assert.deepEqual(moveParentGroup(doc, { ...target, widgetId: outside.id }, 1), { error: 'missing' })
  assert.deepEqual(moveParentGroup(doc, { ...target, widgetId: 'stale' }, 1), { error: 'missing' })
})
