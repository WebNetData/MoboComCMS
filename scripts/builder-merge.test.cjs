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

test('recover matching section and column settings together without replacing local children or order', () => {
  const local = doc([sec([col([w('heading', { text: 'mine' })]), col([])])])
  const first = local.sections[0]
  first.style.widthPct = 82
  first.style.reverseM = true
  first.columns[0].width = 36
  first.columns[1].width = 64
  const remote = structuredClone(local)
  const saved = remote.sections[0]
  saved.style.bg = '#ddbb55'
  saved.style.tone = 'accent'
  saved.style.paddingY = 72
  saved.style.width = 'narrow'
  delete saved.style.widthPct
  delete saved.style.reverseM
  saved.columns[0].width = 50
  saved.columns[0].layout = { dir: 'grid', gap: 'md', justify: 'start', align: 'stretch', wrap: false,
    tracks: { desktop: 2, tablet: 2, mobile: 1 } }
  block(remote).props.text = 'theirs'
  saved.columns.reverse()
  const { settings } = draftMergeOptions(local, remote)[0]
  const choices = settings.filter(s => s.key !== 'spacing').map(s => ({ ...s, sectionId: first.id }))
  assert.equal(choices.filter(s => s.scope === 'column' && s.position === 1).length, 2)
  const result = mergeBuilderDraft(local, remote, choices)
  assert.deepEqual(result.sections[0].style, { ...saved.style, paddingY: first.style.paddingY })
  assert.equal(block(result).props.text, 'mine')
  const [a, b] = result.sections[0].columns
  assert.equal(a.id, first.columns[0].id)
  assert.equal(a.width, 50)
  assert.deepEqual(a.layout, saved.columns[1].layout)
  assert.deepEqual(b, first.columns[1])
  a.layout.tracks.desktop = 3
  assert.equal(saved.columns[1].layout.tracks.desktop, 2)
  assert.equal(first.style.widthPct, 82)
  const reset = mergeBuilderDraft(result, local, choices.filter(s => s.key === 'layout'))
  assert.equal(Object.hasOwn(reset.sections[0].columns[0], 'layout'), false)
})

test('settings cannot select children, cross columns, duplicate anchors or overlap replacements', () => {
  const local = doc([section('one'), section('two')])
  local.sections[1].anchor = 'here'
  const remote = structuredClone(local)
  const target = remote.sections[0]
  target.anchor = 'here'
  target.columns[0].width = 66
  const sectionId = target.id
  const choice = { sectionId, scope: 'column', columnId: target.columns[0].id, key: 'width' }
  for (const changes of [[choice, choice], [choice, { sectionId }], [{ ...choice, key: 'widgets' }],
    [{ ...choice, columnId: remote.sections[1].columns[0].id }], [{ ...choice, widgetId: block(local).id }],
    [{ sectionId, scope: 'section', key: 'anchor' }]]) {
    assert.equal(mergeBuilderDraft(local, remote, changes), null)
  }
  target.columns[0].width = 350
  assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
})
