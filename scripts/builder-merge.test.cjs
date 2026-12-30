const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
const { draftLayoutOptions, draftMergeOptions, mergeBuilderDraft } = load('src/modules/site/domain/builder-merge')
const section = text => sec([col([w('heading', { text, level: 'h2' })])])
const block = design => design.sections[0].columns[0].widgets[0]
const pick = (design, key) => ({ sectionId: design.sections[0].id, widgetId: block(design).id, key })

test('menu blocks use live filtered groups, preserve legacy documents and recover settings together', () => {
  const { validateBuilderDoc } = load('src/modules/site/domain/builder')
  const { menuLinks, menuNeedsPages, menuSelection } = load('src/modules/site/domain/builder-menu')
  const current = doc([sec([col([w('nav', { menuSkin: 'pills', menuRoot: 'id:news', menuPages: 'on' })])])])
  const old = structuredClone(current)
  block(old).props = {}
  const legacy = validateBuilderDoc(old)
  assert.equal(block(legacy).props.menuSource, 'legacy')
  assert.equal(menuNeedsPages(block(legacy).props), true)
  const merged = mergeBuilderDraft(legacy, current, [pick(legacy, 'menuSource')])
  const props = block(merged).props
  assert.equal(props.menuSource, 'navigation')
  assert.equal(props.menuSkin, 'pills')
  assert.equal(menuNeedsPages(props), false)
  const page = { href: '/p/one', label: 'One' }
  const link = { href: page.href, label: { fa: 'یک', en: 'One' } }
  const site = { navigation: [{ ...link, id: 'news', children: [link, { ...link, enabled: false }] }], footer: [] }
  const links = menuLinks(site, props.menuSource, {}, 'fa')
  const off = { music: { enabled: false, paths: ['/music'] } }
  const track = { ...link, href: '/music/tracks/1' }
  const music = { navigation: [{ ...link, id: 'news', children: [track] }, track], footer: [] }
  assert.deepEqual(menuSelection(menuLinks(music, 'navigation', off, 'fa'), props.menuRoot, []), [])
  assert.equal(menuLinks(music, 'navigation', off, 'fa').length, 1)
  assert.equal(menuSelection(menuLinks(music, 'navigation', {}, 'fa'), props.menuRoot, [])[0].href, track.href)
  assert.deepEqual(menuSelection(links, props.menuRoot, [page]).map(item => item.label), ['یک'])
  assert.deepEqual(menuSelection(links, 'id:gone', [page]), [])
  assert.deepEqual(menuSelection([...links, ...links], props.menuRoot, [page]), [])
  assert.equal(menuSelection(links, '', [page]).length, 1)
  block(old).props = { menuSource: 'section', menuSection: 'invalid', menuCollapse: 'bad' }
  const sectionMenu = block(validateBuilderDoc(old)).props
  assert.equal(sectionMenu.menuSection, 'home')
  assert.equal(sectionMenu.menuCollapse, 'mobile')
  assert.equal(menuNeedsPages(sectionMenu), false)
})

test('recover editor layer names independently of content, anchors and grouped media links', () => {
  const local = doc([sec([col([w('media', { title: 'Local', moreMode: 'hidden' })])])])
  const remote = structuredClone(local)
  const row = remote.sections[0], column = row.columns[0]
  row.layerName = '  خانه‌ من\u202e '
  row.anchor = 'saved'
  column.layerName = 'x'.repeat(79) + '😀'
  block(remote).layerName = '  Picks  '
  Object.assign(block(remote).props, { title: 'Saved', moreMode: 'custom', moreHref: '/films',
    moreLabel: 'همه', moreLabelEn: 'All', morePosition: 'footer', moreStyle: 'ghost' })
  const names = [
    { sectionId: row.id, key: 'layerName', scope: 'section' },
    { sectionId: row.id, columnId: column.id, key: 'layerName', scope: 'column' },
    pick(local, 'layerName'),
  ]
  const saved = load('src/modules/site/domain/builder').validateBuilderDoc(remote)
  const renamed = mergeBuilderDraft(local, saved, names)
  assert.equal(renamed.sections[0].layerName, 'خانه‌ من')
  assert.equal(renamed.sections[0].anchor, '')
  assert.equal(renamed.sections[0].columns[0].layerName, 'x'.repeat(79))
  assert.equal(block(renamed).layerName, 'Picks')
  assert.equal(block(renamed).props.moreMode, 'hidden')
  const recovered = mergeBuilderDraft(renamed, saved, [pick(renamed, 'moreMode')])
  const { moreMode, moreHref, morePosition, moreLabel, moreLabelEn, moreStyle, title } = block(recovered).props
  assert.deepEqual([moreMode, moreHref, morePosition, moreLabel, moreLabelEn, moreStyle, title],
    ['custom', '/films', 'footer', 'همه', 'All', 'ghost', 'Local'])
  const cleared = mergeBuilderDraft(recovered, local, names)
  for (const layer of [cleared.sections[0], cleared.sections[0].columns[0], block(cleared)]) {
    assert.equal(Object.hasOwn(layer, 'layerName'), false)
  }
  assert.equal(block(cleared).props.moreMode, 'custom')
})

test('recover a selected photo by unique source across reordering without replacing sibling edits', () => {
  const a = { src: '/a.webp', alt: 'first', photoFocus: 'top' }
  const b = { src: '/b.webp', alt: 'second' }
  const restored = { ...a, alt: 'saved', maskUse: 'off' }
  for (const type of ['gallery', 'filter-gallery', 'slides', 'carousel']) {
    const local = doc([sec([col([w(type, { items: JSON.stringify([a, b]) })])])])
    const remote = structuredClone(local)
    const save = rows => { block(remote).props.items = JSON.stringify(rows) }
    save([{ ...b, alt: 'remote' }, restored])
    const fields = draftMergeOptions(local, remote)[0].fields.filter(field => field.photo)
    assert.deepEqual(fields.map(f => f.photo.position), [1, 2])
    const choice = pick(local, fields[0].key)
    const merged = mergeBuilderDraft(local, remote, [choice])
    assert.deepEqual(JSON.parse(block(merged).props.items), [restored, b])
    assert.deepEqual(JSON.parse(block(local).props.items), [a, b])
    assert.equal(mergeBuilderDraft(local, remote, [choice, pick(local, 'items')]), null)
    assert.equal(mergeBuilderDraft(local, remote, [pick(local, 'photo:/missing')]), null)
    save([restored, restored])
    assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
    save([restored, b])
    block(local).props.items = JSON.stringify([a, b, a])
    assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
    block(local).props.items = '{'
    assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
  }
})

test('restore unique rows in draft order with both languages, rejecting ambiguous and coupled rows', () => {
  const keys = { faq:'q', accordion:'title', list:'title', steps:'title', timeline:'title', stats:'label',
    counters:'label', progress:'label', pricing:'title', team:'name', testimonials:'name', social:'network', logos:'src' }
  for (const [type, field] of Object.entries(keys)) {
    const row = name => ({ [field]: name, text:'draft', textEn:'original' })
    const rows = [row('first'), row('second'), row('third')]
    const local = doc([sec([col([w(type, { items:JSON.stringify(rows) })])])])
    const saved = structuredClone(local)
    const remote = rows.map(r => ({ ...r, text:'saved', textEn:'translated' }))
    const setRows = value => { block(saved).props.items = JSON.stringify(value) }
    setRows([...remote].reverse())
    const choices = draftMergeOptions(local, saved)[0].fields.filter(f => f.row).map(f => pick(local, f.key))
    assert.equal(choices.length, 3, type)
    const result = mergeBuilderDraft(local, saved, [choices[2], choices[0]])
    assert.deepEqual(JSON.parse(block(result).props.items), [remote[0], rows[1], remote[2]], type)
    assert.deepEqual(JSON.parse(block(local).props.items), rows)
    assert.equal(mergeBuilderDraft(local, saved, [pick(local, 'items'), choices[0]]), null)
    setRows([remote[0], { ...remote[0], [field]:' first ' }])
    assert.equal(mergeBuilderDraft(local, saved, [choices[0]]), null)
    setRows([{ ...remote[0], [field+'En']:'renamed' }])
    assert.equal(mergeBuilderDraft(local, saved, [choices[0]]), null)
    setRows([{ ...remote[0], text:'x'.repeat(601) }])
    assert.equal(mergeBuilderDraft(local, saved, [choices[0]]), null)
  }
  for (const type of ['tabs', 'comparison']) {
    const local = doc([sec([col([w(type, { items:'[{"title":"A","text":"mine"}]' })])])])
    const saved = structuredClone(local)
    block(saved).props.items = '[{"title":"A","text":"saved"}]'
    assert.deepEqual(draftMergeOptions(local, saved)[0].fields.map(f => f.key), ['items'])
  }
})

test('recover background layers as one ordered group without changing base image, dividers or content', () => {
  const local = doc([section('mine')]), remote = structuredClone(local)
  const saved = remote.sections[0].style
  const mine = local.sections[0].style
  mine.bgImage = '/keep.webp'
  mine.edges = { top: { shape: 'tilt', color: '#13579a', height: 60, mobile: 30, flip: false } }
  const layer = { id: 'first', kind: 'solid', bg: 'kit:c2', blend: 'multiply', device: 'all', opacity: 28 }
  saved.layers = [layer, { ...layer, id: 'second', bg: '#123456' }]
  block(remote).props.text = 'other'
  const choice = { sectionId: local.sections[0].id, scope: 'section', key: 'layers' }
  assert.ok(draftMergeOptions(local, remote)[0].settings.some(row => row.key === 'layers'))
  const applied = mergeBuilderDraft(local, remote, [choice])
  assert.deepEqual(applied.sections[0].style, { ...mine, layers: saved.layers })
  assert.equal(block(applied).props.text, 'mine')
  assert.deepEqual(mergeBuilderDraft(applied, local, [choice]).sections[0].style, mine)
  assert.equal(mine.layers, undefined)
})

test('recover either section divider without replacing a local background, the opposite edge or the content', () => {
  const local = doc([section('mine')]), remote = structuredClone(local)
  const top = { shape: 'wave', color: '#111111', height: 60, mobile: 30, flip: false }
  const bottom = { ...top, shape: 'arch', mobile: 0 }
  local.sections[0].style.edges = { bottom }
  local.sections[0].style.bg = '#ff00ff'
  remote.sections[0].style.edges = { top }
  block(remote).props.text = 'remote'
  assert.deepEqual(draftMergeOptions(local, remote)[0].settings.map(item => item.key), ['background', 'topEdge', 'bottomEdge'])
  const choice = key => ({ sectionId: local.sections[0].id, scope: 'section', key })
  const onlyTop = mergeBuilderDraft(local, remote, [choice('topEdge')])
  assert.deepEqual(onlyTop.sections[0].style.edges, { top, bottom })
  assert.equal(onlyTop.sections[0].style.bg, '#ff00ff')
  assert.equal(block(onlyTop).props.text, 'mine')
  assert.equal('edges' in mergeBuilderDraft(local, remote, [choice('bottomEdge')]).sections[0].style, false)
  assert.deepEqual(mergeBuilderDraft(local, remote, [choice('topEdge'), choice('bottomEdge')]).sections[0].style.edges, { top })
  assert.deepEqual(local.sections[0].style.edges, { bottom })
  assert.equal(mergeBuilderDraft(local, remote, [choice('edges')]), null)
})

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

test('product bindings travel with their key, including key-only edits and removal', () => {
  const local = doc([section('mine')])
  Object.assign(block(local).props, { textSource: 'productSpec', textSpecKey: 'weight' })
  const remote = structuredClone(local)
  block(remote).props.textSpecKey = 'color'
  assert.deepEqual(draftMergeOptions(local, remote)[0].fields.map(f => f.key), ['text'])
  const take = [pick(local, 'text')]
  assert.equal(block(mergeBuilderDraft(local, remote, take)).props.textSpecKey, 'color')
  assert.equal(mergeBuilderDraft(local, remote, [pick(local, 'textSpecKey')]), null)
  block(remote).props.textSpecKey = 'bad key'
  assert.equal(mergeBuilderDraft(local, remote, take), null)
  block(remote).props.textSource = 'title'
  delete block(remote).props.textSpecKey
  assert.equal(Object.hasOwn(block(mergeBuilderDraft(local, remote, take)).props, 'textSpecKey'), false)
})

test('standalone dynamic values keep field and key together with independent fallback and formatting', () => {
  const local = doc([sec([col([w('dynamic-value', { field: 'productSpec', specKey: 'weight', as: 'p', fallback: 'mine' })])])])
  const remote = structuredClone(local)
  Object.assign(block(remote).props, { specKey: 'height', as: 'h3', fallback: 'saved' })
  const take = [pick(local, 'field')]
  assert.deepEqual(block(mergeBuilderDraft(local, remote, take)).props, { ...block(local).props, specKey: 'height' })
  const style = mergeBuilderDraft(local, remote, [pick(local, 'as'), pick(local, 'fallback')])
  assert.deepEqual(block(style).props, { ...block(local).props, as: 'h3', fallback: 'saved' })
  assert.equal(mergeBuilderDraft(local, remote, [pick(local, 'specKey')]), null)
  block(remote).props.field = 'title'
  delete block(remote).props.specKey
  assert.equal(Object.hasOwn(block(mergeBuilderDraft(local, remote, take)).props, 'specKey'), false)
})

function nestedColumn() {
  const { DEFAULT_LAYOUT } = load('src/modules/site/domain/builder-layout')
  const column = col([w('heading', { text: 'local' })])
  column.widgets[0].containerId = 'inner'
  const group = { name: 'Card', layout: { ...DEFAULT_LAYOUT }, tone: 'none', inset: 0, radius: 0 }
  column.containers = [{ ...group, id: 'outer' }, { ...group, id: 'inner', parentId: 'outer' }]
  return column
}

test('recover only selected group settings by column and group ID, preserving memberships and order', () => {
  const local = doc([sec([nestedColumn(), nestedColumn()])])
  const first = local.sections[0]
  const remote = structuredClone(local)
  const saved = remote.sections[0].columns[0]
  saved.widgets[0].props.text = 'saved'
  saved.containers[0].radius = 4
  Object.assign(saved.containers[1], { name: 'Saved', radius: 20, tone: 'soft', inset: 12,
    layout: { ...saved.containers[1].layout, dir: 'row' }, span: { desktop: 2, tablet: 1, mobile: 1, rows: 1 } })
  remote.sections[0].columns[1].containers[1].radius = 39
  saved.containers.reverse()
  remote.sections[0].columns.reverse()
  const options = draftMergeOptions(local, remote)[0].settings
  const choices = options.filter(s => s.columnPosition === 1 && s.position === 2 && s.key !== 'name')
    .map(s => ({ ...s, sectionId: first.id }))
  assert.equal(choices.length, 5)
  const result = mergeBuilderDraft(local, remote, choices)
  const columns = result.sections[0].columns
  assert.deepEqual(columns[1], first.columns[1])
  assert.deepEqual(columns[0].widgets, first.columns[0].widgets)
  assert.deepEqual(columns[0].containers, [first.columns[0].containers[0], { ...saved.containers[0], name: 'Card' }])
  const reset = mergeBuilderDraft(result, local, choices)
  assert.deepEqual(reset, local)
  columns[0].containers[1].span.desktop = 6
  assert.equal(saved.containers[0].span.desktop, 2)
})

test('reject moved or missing groups, forged choices and container settings discarded by validation', () => {
  const local = doc([sec([nestedColumn()])])
  const remote = structuredClone(local)
  const column = remote.sections[0].columns[0]
  const inner = column.containers[1]
  inner.radius = 10
  const sectionId = local.sections[0].id
  const choice = { sectionId, scope: 'container', columnId: column.id, containerId: 'inner', key: 'radius' }
  for (const bad of [{ key: 'parentId' }, { containerId: 'outer' }, { columnId: 'other' }, { scope: 'column' },
    { scope: undefined, key: undefined, columnId: undefined }]) {
    assert.equal(mergeBuilderDraft(local, remote, [{ ...choice, ...bad }]), null)
  }
  assert.equal(mergeBuilderDraft(local, remote, [choice, { sectionId }]), null)
  assert.equal(mergeBuilderDraft(local, remote, [choice, choice]), null)
  inner.radius = 200
  assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
  inner.radius = 10
  delete inner.parentId
  assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
  delete column.containers
  delete column.widgets[0].containerId
  assert.equal(mergeBuilderDraft(local, remote, [choice]), null)
})
