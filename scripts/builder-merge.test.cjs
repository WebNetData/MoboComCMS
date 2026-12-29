const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
const { draftLayoutOptions, draftMergeOptions, mergeBuilderDraft } = load('src/modules/site/domain/builder-merge')
const section = text => sec([col([w('heading', { text, level: 'h2' })])])
const block = design => design.sections[0].columns[0].widgets[0]
const pick = (design, key) => ({ sectionId: design.sections[0].id, widgetId: block(design).id, key })

test('layout choices are independent of content, code and internal version markers', () => {
  const local = doc([section('mine')]), remote = structuredClone(local)
  local.layout = { header: 'none', footer: 'tpl-footer-abcd', postStyle: 'ps-news', designVersion: 1 }
  remote.layout = { header: 'tpl-header-xy12', footer: 'none' }
  remote.code.css = '.other {}'
  assert.deepEqual(draftLayoutOptions(local, remote), ['header', 'footer', 'postStyle'])
  const header = mergeBuilderDraft(local, remote, [], ['header'])
  assert.deepEqual(header.layout, { ...local.layout, header: 'tpl-header-xy12' })
  assert.deepEqual(header.code, local.code)
  assert.equal(local.layout.header, 'none')
  block(remote).props.text = 'saved'
  const both = mergeBuilderDraft(local, remote, [pick(local, 'text')], ['postStyle', 'footer'])
  assert.deepEqual(both.layout, { header: 'none', footer: 'none', designVersion: 1 })
  assert.equal(block(both).props.text, 'saved')
  delete remote.layout
  assert.equal(mergeBuilderDraft(local, remote, [], ['footer']).layout.footer, 'default')
  assert.equal(mergeBuilderDraft(remote, local, [], ['postStyle']).layout.postStyle, 'ps-news')
  assert.equal(mergeBuilderDraft(remote, local, [], ['postStyle']).layout.designVersion, undefined)
})

test('reject injected layout keys, malformed or stale choices and code mode', () => {
  const local = doc([]), remote = structuredClone(local)
  remote.layout = { header: 'default', footer: 'none' }
  assert.deepEqual(draftLayoutOptions(local, remote), ['footer'])
  for (const keys of [['header'], ['designVersion'], ['__proto__'], ['footer', 'footer']]) {
    assert.equal(mergeBuilderDraft(local, remote, [], keys), null)
  }
  remote.layout.footer = 'tpl-header-abcd'
  assert.equal(mergeBuilderDraft(local, remote, [], ['footer']), null)
  remote.mode = 'code'
  assert.deepEqual(draftLayoutOptions(local, remote), [])
  assert.equal(mergeBuilderDraft(local, remote, [], ['footer']), null)
})

test('merge a localized bound value by identity, keeping local layout, code and sibling fields', () => {
  const local = doc([section('mine')])
  local.code.css = '.mine {}'
  Object.assign(block(local).props, { textSource: 'title', textBefore: '(', textAfter: ')' })
  const remote = structuredClone(local)
  remote.code.css = '.other {}'
  block(remote).props = { text: 'theirs', textEn: 'other', level: 'h4' }
  block(remote).style.radius = 24
  remote.sections[0].columns[0].widgets.unshift(w('heading', { text: 'new' }))
  const options = draftMergeOptions(local, remote)
  assert.deepEqual(options[0].fields.map(f => f.key).sort(), ['level', 'style', 'text'])
  const before = structuredClone(local)
  const merged = mergeBuilderDraft(local, remote, [pick(local, 'text')])
  assert.deepEqual(block(merged).props, { text: 'theirs', textEn: 'other', level: 'h2' })
  assert.equal(merged.code.css, '.mine {}')
  assert.equal(merged.sections[0].columns[0].widgets.length, 1)
  assert.deepEqual(block(merged).style, block(local).style)
  assert.deepEqual(local, before)
  const styled = mergeBuilderDraft(local, remote, [pick(local, 'style')])
  assert.equal(block(styled).style.radius, 24)
  assert.deepEqual(block(styled).props, block(local).props)
})

test('apply explicit replacement, removal and consecutive additions without reordering local sections', () => {
  const local = doc(['first', 'discard', 'last'].map(section))
  const [first, , last] = structuredClone(local.sections)
  first.columns[0].widgets[0].props.text = 'revised'
  const remote = doc([first, section('second'), section('third'), last])
  const options = draftMergeOptions(local, remote)
  assert.deepEqual(options.map(row => row.state), ['changed', 'local', 'remote', 'remote'])
  const choices = options.map(row => ({ sectionId: row.section.id }))
  const merged = mergeBuilderDraft(local, remote, choices.reverse())
  assert.deepEqual(merged, remote)
  assert.equal(local.sections.length, 3)
  const reversed = { ...local, sections: [...local.sections].reverse() }
  assert.equal(mergeBuilderDraft(local, reversed, [{ sectionId: first.id }]), null)
})

test('comparison rows transfer with column labels and highlighting, never in code mode', () => {
  const local = doc([sec([col([w('comparison', { names: 'one', highlight: '1' })])])])
  const remote = structuredClone(local)
  Object.assign(block(remote).props, { names: 'two,three', highlight: '2' })
  const choice = [pick(local, 'items')]
  assert.deepEqual(block(mergeBuilderDraft(local, remote, choice)).props, block(remote).props)
  assert.equal(mergeBuilderDraft(local, { ...remote, mode: 'code' }, choice), null)
})

test('stop on moved element collisions, duplicate anchors and document limits', () => {
  const local = doc([section('first'), section('second')])
  local.sections[0].anchor = 'first'
  const remote = structuredClone(local)
  const [first, second] = remote.sections
  second.columns[0].widgets.push(first.columns[0].widgets.pop())
  const take = [{ sectionId: second.id }]
  assert.equal(mergeBuilderDraft(local, remote, take), null)
  assert.deepEqual(mergeBuilderDraft(local, remote, [...take, { sectionId: first.id }]), remote)
  second.columns[0].widgets.pop()
  first.anchor = ''
  second.anchor = 'first'
  assert.equal(mergeBuilderDraft(local, remote, take), null)
  const full = doc(Array.from({ length: 40 }, () => section('one')))
  const extra = doc([section('extra')])
  assert.equal(mergeBuilderDraft(full, extra, [{ sectionId: extra.sections[0].id }]), null)
})

test('ignore incompatible widget types and reject injected keys, overlapping or stale selections', () => {
  const local = doc([section('mine')])
  const remote = structuredClone(local)
  block(remote).props.text = 'theirs'
  for (const key of ['__proto__', 'js', 'textSource', 'level']) assert.equal(mergeBuilderDraft(local, remote, [pick(local, key)]), null)
  assert.equal(mergeBuilderDraft(local, remote, [{ sectionId: local.sections[0].id }, pick(local, 'text')]), null)
  assert.equal(mergeBuilderDraft(local, local, [pick(local, 'text')]), null)
  block(remote).type = 'hero'
  assert.deepEqual(draftMergeOptions(local, remote)[0].fields, [])
  assert.equal(mergeBuilderDraft(local, remote, [pick(local, 'text')]), null)
})
