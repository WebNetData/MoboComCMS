const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { feedPresets, applyFeedPreset, sameFeedQuery } = load('src/app/admin/builder/feed-presets')
const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
const { parseBuilderDoc } = load('src/modules/site/domain/builder')
const page = (...widgets) => doc([sec([col(widgets)])])

test('discover compatible direct feeds only, including a saved copy with the target ID', () => {
  const design = page(w('posts', { title:'Target' }), w('products', {}), w('template', { templateId:'a' }), w('posts', { title:'Source', category:'@section' }))
  const target = design.sections[0].columns[0].widgets[0]
  const [source] = feedPresets(design, target)
  assert.deepEqual(feedPresets(design, target).map(p => p.title), ['Source'])
  assert.equal(applyFeedPreset(target, source).category, '@section')
  assert.deepEqual(feedPresets(structuredClone(design), target).map(p => p.title), ['Target','Source'])
  assert.deepEqual(feedPresets({ ...design, mode:'code' }, target), [])
  assert.deepEqual(feedPresets(design, w('heading', {})), [])
  assert.equal(applyFeedPreset(target, { ...source, type:'products' }), target.props)
})

test('reset restrictions from defaults while preserving cards, grid and optional navigation as a unit', () => {
  const target = parseBuilderDoc(page(w('products', { title:'Target', category:'77', kind:'PHYSICAL',
    sort:'title', limit:'6', filter:'both', pageSize:'4', paging:'server', cardId:'my-card',
    alternateCardId:'secondary', columnsD:'4', cardGap:'24' }))).sections[0].columns[0].widgets[0]
  const [preset] = feedPresets(page(w('products', { title:'Source', featured:'only', sort:'newest',
    skip:'3', limit:'8', cardId:'other-card', columnsD:'6', filter:'search', pageSize:'2', paging:'local' })), target)
  const copied = applyFeedPreset(target, preset)
  assert.deepEqual(copied, { ...target.props, featured:'only', category:'', kind:'', sort:'newest', skip:'3', limit:'8' })
  const next = { ...target, props:copied }
  assert(sameFeedQuery(next, preset))
  assert(!sameFeedQuery(next, preset, true))
  assert.equal(applyFeedPreset(next, preset), copied)
  const withNav = applyFeedPreset(next, preset, true)
  assert.deepEqual(withNav, { ...copied, filter:'search', pageSize:'2', paging:'local' })
  assert.deepEqual(parseBuilderDoc(page({ ...target, props:withNav })).sections[0].columns[0].widgets[0].props, withNav)
  assert.equal(target.props.kind, 'PHYSICAL')
})

test('revalidate forged presets against the widget schema and discard unrelated fields', () => {
  const target = w('posts', { title:'Do not replace' })
  const props = applyFeedPreset(target, { type:'posts', props:{ category:'a'.repeat(100), sort:'newest',
    limit:'200', featured:'only', filter:'x', skip:'900', kind:'VIRTUAL', title:'Overwrite', js:'evil' } }, true)
  assert.deepEqual(props, { ...target.props, category:'a'.repeat(80), sort:'latest', limit:'3', featured:'only',
    skip:'0', filter:'none', paging:'local', pageSize:'0' })
})
