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
