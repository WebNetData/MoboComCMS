const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()

const { emptyDoc, validateBuilderDoc } = load('src/modules/site/domain/builder')
const { addSection, addWidget } = load('src/app/admin/builder/state')
const { duplicateLayer, layerShortcut, pasteLayerStyle, readStyleClipboard, selectedLayer, setLayerVisibility } = load('src/app/admin/builder/productivity')

function fixture() {
  const sectionState = addSection(emptyDoc(), 2)
  const section = sectionState.doc.sections[0]
  const [first, second] = section.columns
  const created = addWidget(sectionState.doc, section.id, first.id, 'heading')
  return {
    doc: created.doc,
    section: sectionState.sel,
    first: { kind: 'column', sectionId: section.id, columnId: first.id },
    second: { kind: 'column', sectionId: section.id, columnId: second.id },
    widget: created.sel,
  }
}

test('copying advanced style across layer types leaves the source, layout and visibility intact', () => {
  const { doc, section, first, widget } = fixture()
  const styled = pasteLayerStyle(doc, widget, { shadow: 'md', fontSizeM: 22 })
  const clipboard = readStyleClipboard(JSON.stringify(selectedLayer(styled, widget).advanced))
  const hidden = setLayerVisibility(styled, section, 'desktop')
  const target = pasteLayerStyle(hidden, first, clipboard)
  assert.deepEqual(selectedLayer(target, first).advanced, clipboard)
  assert.deepEqual(selectedLayer(target, widget).advanced, clipboard)
  assert.deepEqual(selectedLayer(target, section), { advanced: undefined, visibility: 'desktop' })
  assert.equal(target.sections[0].columns[0].width, hidden.sections[0].columns[0].width)
  assert.equal(target.sections[0].columns[0].widgets, hidden.sections[0].columns[0].widgets)
  assert.equal(selectedLayer(hidden, first).advanced, undefined)
  assert.equal(pasteLayerStyle(target, first, clipboard), target)
  assert.equal(readStyleClipboard('unusable'), undefined)
  assert.equal(readStyleClipboard(JSON.stringify({ shadow: 'xxx', alien: 1 })), undefined)
  assert.equal(setLayerVisibility(target, first, 'mobile'), target)
})

test('duplicating a column gives its blocks fresh IDs and respects destination limits', () => {
  const { doc, first, second } = fixture()
  const initial = doc.sections[0]
  const copied = duplicateLayer(doc, first)
  const positions = copied.doc.sections[0].columns
  assert.deepEqual(positions.map(column => column.width), [25, 25, 50])
  assert.equal(positions[0].id, first.columnId)
  assert.equal(positions[1].id, copied.sel.columnId)
  assert.equal(positions[2].id, second.columnId)
  assert.notEqual(positions[1].widgets[0].id, positions[0].widgets[0].id)
  assert.deepEqual(positions[1].widgets[0].props, initial.columns[0].widgets[0].props)
  assert.equal(validateBuilderDoc(copied.doc).sections[0].columns.length, 3)
  const fourth = duplicateLayer(copied.doc, copied.sel)
  assert.equal(duplicateLayer(fourth.doc, fourth.sel), null)
})

test('duplicate sections do not reproduce the source anchor, and cannot exceed 40 sections', () => {
  const { doc, section } = fixture()
  const anchored = { ...doc, sections: [{ ...doc.sections[0], anchor: 'original-hero' }] }
  const copied = duplicateLayer(anchored, section)
  assert.equal(copied.doc.sections[0].anchor, 'original-hero')
  assert.equal(copied.doc.sections[1].anchor, '')
  let full = anchored
  for (let i = 1; i < 40; i++) full = addSection(full, 1).doc
  assert.equal(duplicateLayer(full, section), null)
})

test('layer shortcuts require a deliberate modifier chord and ignore repeats/composition', () => {
  const key = { code: 'KeyC', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, isComposing: false, repeat: false }
  assert.equal(layerShortcut(key), 'copy')
  assert.equal(layerShortcut({ ...key, code: 'KeyV' }), 'paste')
  assert.equal(layerShortcut({ ...key, code: 'KeyD' }), 'duplicate')
  for (const modifier of [{ shiftKey: false }, { ctrlKey: true }, { metaKey: true }, { isComposing: true }, { repeat: true }]) {
    assert.equal(layerShortcut({ ...key, ...modifier }), null)
  }
})
