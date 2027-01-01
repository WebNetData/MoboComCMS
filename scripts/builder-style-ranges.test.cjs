const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { advancedCss, transferableStyle, validateAdvancedStyle } = load('src/modules/site/domain/builder-style')
const { validateStyleRange, styleRangesOverlap } = load('src/modules/site/domain/builder-style-ranges')

test('range validation bounds each layer and rejects ambiguous or malformed overrides', () => {
  const first = { min: 241, max: 420, fontSize: 8 }
  const second = { min: 421, max: 421, width: 100 }
  const third = { min: 1500, max: 1600, minHeight: 1600 }
  const fourth = { min: 2559, max: 2559, gap: 0 }
  const fifth = { min: 600, max: 750, align: 'end' }
  assert.deepEqual(validateAdvancedStyle({ styleRanges: [fourth, second, first, third, fifth] }),
    { styleRanges: [first, second, third, fourth] })
  const overlap = { min: 420, max: 430, order: 0 }
  assert.equal(styleRangesOverlap(first, overlap), true)
  assert.equal(styleRangesOverlap(first, second), false)
  assert.deepEqual(validateAdvancedStyle({ styleRanges: [first, overlap, second] }), { styleRanges: [first, second] })
  assert.deepEqual(validateStyleRange({ ...first, hiddenT: true, customCss: '</style>' }), first)

  for (const invalid of [
    { ...first, min: 240 }, { ...first, max: 2560 }, { ...first, min: 241.5 },
    { ...first, min: '241' }, { ...first, max: 240 }, { min: 300, max: 300 },
    { ...first, fontSize: 201 }, { ...first, width: 0 }, { ...first, minHeight: 0 },
    { ...first, order: 13 }, { ...first, gap: -1 }, { ...first, gap: Infinity },
    { ...first, align: 'end; color:red' }, { ...first, margin: { t: 3 } },
    { ...first, padding: { t: -1, r: 0, b: 0, l: 0 } },
    { ...first, padding: { t: 0, r: '0; color:red', b: 0, l: 0 } },
  ]) {
    assert.equal(validateStyleRange(invalid), undefined)
    assert.equal(advancedCss('probe', { styleRanges: [invalid] }), '')
  }
  assert.equal(validateAdvancedStyle({ styleRanges: [] }), undefined)
})

test('width visibility intersects device rules, handles fractional gaps and stays local to the layer', () => {
  const first = { min: 241, max: 480 }, second = { min: 481, max: 481 }, last = { min: 960, max: 2559 }
  const only = { mode: 'only', ranges: [first, second, last] }
  const hidden = { mode: 'hide', ranges: [last] }
  const target = { widthVisibility: only, hiddenT: true }
  const source = { widthVisibility: hidden, gapT: 5 }
  assert.deepEqual(validateAdvancedStyle({ widthVisibility: { mode: 'only', ranges: [last, second, { ...first, css: '</style>' }] } }), { widthVisibility: only })
  assert.deepEqual(transferableStyle(source, target), { ...target, gapT: 5 })
  assert.deepEqual(transferableStyle(source), { gapT: 5 })
  for (const ranges of [[], [first, null], [first, { min: 480, max: 500 }], [first, { min: 500, max: 499 }],
    [{ min: 240, max: 300 }], [{ min: 241, max: 2560 }], [{ min: 300.1, max: 310 }], [first, { min: '600', max: 620 }],
    [first, second, { min: 600, max: 700 }, { min: 710, max: 800 }, last]]) {
    const adv = { widthVisibility: { mode: 'only', ranges } }
    assert.equal(validateAdvancedStyle(adv), undefined)
    assert.equal(advancedCss('layer', adv), '')
  }
  assert.equal(advancedCss('layer', { widthVisibility: { ...only, mode: '</style>' } }), '')
  const css = advancedCss('layer', target)
  assert.ok(css.includes('(width < 241px), (480px < width < 481px), (481px < width < 960px), (width > 2559px)'))
  assert.match(css, /\.br-x-layer\.br-vis-only-241-480-481-481-960-2559 \{ display:none!important;/)
  assert.match(css, /768px.*1024px.*display:none!important;/)
  assert.doesNotMatch(css, /--br-clock-|display:(?!none)/)
  assert.match(advancedCss('layer', source, true, true), /min-width: 960px.*max-width: 2559px.*br-vis-hide-960-2559.*--br-clock-layer: view\(\) !important/)
})

test('range CSS overlays chosen fields and preserves the normal bands and visibility', () => {
  const zero = { t: 0, r: 0, b: 0, l: 0 }
  const basic = {
    styleBreakpoints: { mobile: 500, tablet: 900 }, fontSize: 28, fontSizeT: 24, fontSizeM: 20,
    margin: { ...zero, l: 16 }, gapT: 24, hiddenT: true, stickyT: 'top',
    motion: 'up', timing: { disabled: ['mobile'] }, customCss: 'text-decoration: underline',
  }
  const range = { min: 480, max: 700, width: 70, minHeight: 400, order: 0, gap: 0, padding: zero,
    margin: { t: -12, r: 13, b: 19, l: 21 }, align: 'end', fontSize: 48 }
  const css = advancedCss('probe', validateAdvancedStyle({ ...basic, styleRanges: [range, { min: 241, max: 241, padding: zero }] }))
  const lines = css.split('\n')
  const narrow = lines.find(line => line.startsWith('@media (min-width: 241px)'))
  const overlay = lines.find(line => line.startsWith('@media (min-width: 480px)'))
  assert.match(narrow, /\(max-width: 241px\).*\.br-x-probe \{ padding-block: 0px 0px; padding-inline: 0px 0px; \}/)
  assert.match(narrow, /\.br-x-probe\.br-section \{ --br-range-padding: 0px 0px; \}/)
  assert.match(overlay, /\(max-width: 700px\).*max-inline-size:70%; min-height:400px; order:0;/)
  assert.match(overlay, /margin-block: -12px 19px; margin-inline: 13px 21px; padding-block: 0px 0px; padding-inline: 0px 0px;/)
  assert.match(overlay, /\.br-widget \{ --br-range-width: none; \}/)
  assert.match(overlay, /\.br-widget \{ text-align: inherit; \}.*text-align: end;/)
  assert.match(overlay, /\.br-x-probe :is\(h1,.*font-size: 48px;/)
  assert.match(overlay, /\.br-x-probe\.br-col, \.br-x-probe\.br-section > \.br-container > \.br-cols \{ gap:0px; \}/)
  assert.ok(lines.indexOf(overlay) > lines.findIndex(line => line.includes('(width <= 500px)') && line.includes('font-size: 20px')))
  assert.ok(lines.indexOf(overlay) > lines.findIndex(line => line.includes('gap:24px')))
  assert.equal(lines.at(-1), '.br-x-probe { text-decoration: underline }')
  assert.equal(lines.filter(line => line !== narrow && line !== overlay && !line.includes('--br-range-') &&
    !line.includes('--br-frame-align')).join('\n'), advancedCss('probe', basic))
})

test('local ranges survive all layer saves and portable transfer alongside kit styles', () => {
  const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
  const { validateBuilderDoc } = load('src/modules/site/domain/builder')
  const { patchLinkedStyle, sharedValues, STARTER_STYLES, styleResolver } = load('src/modules/site/domain/builder-linked-styles')
  const { portableDesign } = load('src/modules/site/domain/builder-design-file')
  const title = STARTER_STYLES[1]
  const styleRanges = [{ min: 520, max: 700, fontSize: 42 }]
  const widthVisibility = { mode: 'hide', ranges: [{ min: 450, max: 519 }] }
  const kitWidths = { mobile: 540, tablet: 940 }
  const localWidths = { mobile: 450, tablet: 850 }
  const draft = doc([sec([col([w('heading', { text: 'Title' })])])])
  const section = draft.sections[0]
  const column = section.columns[0]
  for (const layer of [section, column, column.widgets[0]]) {
    layer.adv = patchLinkedStyle({ linkedStyle: title.id, kitBreakpoints: true, styleBreakpoints: localWidths }, title, { styleRanges, widthVisibility })
    assert.deepEqual(layer.adv, { linkedStyle: title.id, kitBreakpoints: true, styleBreakpoints: localWidths, styleRanges, widthVisibility })
  }
  const saved = validateBuilderDoc(draft)
  const prior = structuredClone(saved)
  const resolved = styleResolver([], kitWidths)(saved)
  const rendered = resolved.sections[0]
  for (const layer of [rendered, rendered.columns[0], rendered.columns[0].widgets[0]]) {
    assert.deepEqual(layer.adv.styleRanges, styleRanges)
    assert.deepEqual(layer.adv.styleBreakpoints, kitWidths)
    assert.deepEqual(transferableStyle(layer.adv).styleRanges, styleRanges)
    assert.deepEqual(layer.adv.widthVisibility, widthVisibility)
    assert.doesNotMatch(JSON.stringify(sharedValues(layer.adv)), /styleRanges|widthVisibility/)
    const css = advancedCss(layer.id, layer.adv)
    assert.match(css, /540px < width <= 940px.*font-size: 36px;/)
    assert.match(css, /min-width: 520px.*font-size: 42px;/)
  }
  assert.equal(portableDesign({ kind: 'design', fragment: resolved }), true)
  assert.deepEqual(saved, prior)
})

test('batch style connections switch only available sources and detach with each resolved appearance intact', () => {
  const { applyBulkAction, styleLinkSummary } = load('src/app/admin/builder/bulk-operations')
  const { doc, sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const { detachStyle, STARTER_STYLES } = load('src/modules/site/domain/builder-linked-styles')
  const design = doc([sec([col([w('heading'), w('text'), w('text'), w('heading'), w('heading'), w('dashboard-part')])])])
  const widgets = design.sections[0].columns[0].widgets
  const [local, old, same, missing, other, protectedWidget] = widgets
  const archived = { id: 'ls_' + 'd'.repeat(24), name: 'Previous', version: 1, archived: true, values: { color: '#334455', fontWeight: 600 } }
  const styles = [archived]
  local.adv = { color: '#223344', fontSize: 44, hiddenT: true }
  old.adv = { linkedStyle: archived.id, fontSizeM: 21, styleOff: ['fontWeight'], margin: { t: 8, b: 8, r: 4, l: 4 } }
  same.adv = { linkedStyle: 'preset_title', fontSizeM: 28 }
  missing.adv = { linkedStyle: 'ls_' + 'c'.repeat(24), fontSizeM: 30 }
  other.adv = { linkedStyle: 'preset_panel' }
  const chosen = widgets.slice(0, 4)
  const ids = new Set(chosen.map(w => w.id))
  const before = structuredClone(design)
  const link = (target, source = design, selection = ids) => applyBulkAction(source, selection, { kind: 'link-style', target, styles })
  const detach = source => applyBulkAction(source, ids, { kind: 'detach-style', styles })
  const target = 'preset_title'
  assert.deepEqual(styleLinkSummary(chosen, styles, target), { link: 2, detach: 2, missing: 1 })
  assert.equal(styleLinkSummary(chosen, styles, archived.id).link, 0)
  assert.deepEqual(link(archived.id), { error: 'stale' })
  assert.deepEqual(link(missing.adv.linkedStyle), { error: 'stale' })
  assert.deepEqual(link(target, design, new Set([protectedWidget.id])), { error: 'stale' })
  assert.equal(detach(design).doc.sections[0].columns[0].widgets[1].adv.color, '#334455')
  const result = link(target)
  assert.equal(result.selection, ids)
  const [a, b, c, d, e] = result.doc.sections[0].columns[0].widgets
  assert.deepEqual(a.adv, { linkedStyle: target, color: '#223344', hiddenT: true })
  assert.deepEqual(b.adv, { ...old.adv, linkedStyle: target })
  assert.equal(c, same)
  assert.equal(d, missing)
  assert.equal(e, other)
  assert.equal(link(target, result.doc).doc, result.doc)
  const independent = detach(result.doc)
  const unlinked = independent.doc.sections[0].columns[0].widgets
  for (const [index, block] of [a, b, c].entries()) {
    assert.deepEqual(unlinked[index].adv, detachStyle(block.adv, STARTER_STYLES.find(s => s.id === target)))
    assert.equal(unlinked[index].adv.linkedStyle, undefined)
  }
  assert.equal(unlinked[1].adv.fontWeight, undefined)
  assert.equal(unlinked[3], missing)
  assert.equal(unlinked[4], other)
  assert.equal(detach(independent.doc).doc, independent.doc)
  assert.deepEqual(design, before)
})

test('batch inheritance uses each source and retains unrelated local fields and untouched branches', () => {
  const { applyBulkAction, inheritanceSummary } = load('src/app/admin/builder/bulk-operations')
  const { doc, sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const { detachStyle, STARTER_STYLES } = load('src/modules/site/domain/builder-linked-styles')
  const design = doc([sec([col([w('heading'), w('text'), w('text')]), col([w('heading'), w('text'), w('heading'), w('surface-content')])])])
  const [a, b, standalone, unavailable, inherited, outside, slot] = design.sections[0].columns.flatMap(c => c.widgets)
  const source = { id: 'ls_' + 'a'.repeat(24), name: 'Secondary', version: 2, archived: true, values: { color: '#334455', fontSizeM: 17 } }
  const local = { styleRanges: [{ min: 480, max: 600, order: 3 }], widthVisibility: { mode: 'hide', ranges: [{ min: 750, max: 790 }] } }
  a.adv = { ...local, linkedStyle: 'preset_panel', styleOff: ['borderWidth', 'padding'], color: '#667788' }
  b.adv = { linkedStyle: source.id, color: source.values.color, fontSizeM: 13, styleOff: ['shadow'] }
  standalone.adv = { color: '#aaaaaa' }
  unavailable.adv = { linkedStyle: 'ls_' + 'b'.repeat(24), color: '#bbbbbb' }
  inherited.adv = { linkedStyle: source.id, fontSizeM: 15 }
  outside.adv = { linkedStyle: source.id, color: '#ffffff' }
  const chosen = [a, b, standalone, unavailable, inherited]
  const ids = new Set(chosen.map(w => w.id))
  const before = structuredClone(design)
  const report = inheritanceSummary(chosen, [source])
  assert.deepEqual([...report.counts], [['color', 2], ['borderWidth', 1], ['shadow', 1], ['padding', 1], ['fontSizeM', 2]])
  assert.deepEqual([...report.affected.get('color')], [a.id, b.id])
  assert.deepEqual([report.independent, report.missing], [1, 1])
  const apply = (doc, fields = ['color', 'borderWidth'], selected = ids) =>
    applyBulkAction(doc, selected, { kind: 'inherit-style', fields, styles: [source] })
  const result = apply(design)
  assert.equal(result.selection, ids)
  const [one, two, ...rest] = result.doc.sections[0].columns.flatMap(c => c.widgets)
  assert.deepEqual(one.adv, { ...local, linkedStyle: 'preset_panel', styleOff: ['padding'] })
  assert.deepEqual(two.adv, { linkedStyle: source.id, fontSizeM: 13, styleOff: ['shadow'] })
  assert.equal(detachStyle(one.adv, STARTER_STYLES.find(s => s.id === 'preset_panel')).borderWidth, 1)
  assert.equal(detachStyle(two.adv, { ...source, values: { color: '#778899' } }).color, '#778899')
  ;[standalone, unavailable, inherited, outside, slot].forEach((widget, i) => assert.equal(rest[i], widget))
  assert.equal(apply(result.doc).doc, result.doc)
  assert.deepEqual(apply(design, ['color', 'widthVisibility']), { error: 'limits' })
  assert.deepEqual(apply(design, [], ids), { error: 'limits' })
  assert.deepEqual(apply(design, ['color'], new Set([slot.id, a.id])), { error: 'stale' })
  assert.deepEqual(design, before)
})

test('a visibility batch keeps device flags, content, style ranges and protected slots independent', () => {
  const { applyBulkAction } = load('src/app/admin/builder/bulk-operations')
  const { doc, sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const design = doc([sec([col([w('heading'), w('text'), w('spacer'), w('surface-content')])])])
  const [first, second, other, owner] = design.sections[0].columns[0].widgets
  const rule = { mode: 'only', ranges: [{ min: 810, max: 970 }] }
  first.adv = { widthVisibility: rule, hiddenT: true }
  second.adv = { linkedStyle: 'preset_title', styleRanges: [{ min: 241, max: 550, gap: 6 }] }
  const ids = new Set([first.id, second.id])
  const apply = (source, value, selected = ids) => applyBulkAction(source, selected, { kind: 'width-visibility', value })
  const before = structuredClone(design)
  const result = apply(design, rule)
  const [a, b, c] = result.doc.sections[0].columns[0].widgets
  assert.equal(a, first)
  assert.equal(c, other)
  assert.deepEqual(b.adv, { ...second.adv, widthVisibility: rule })
  assert.notEqual(b.adv.widthVisibility.ranges, rule.ranges)
  assert.equal(apply(result.doc, rule).doc, result.doc)
  assert.deepEqual(apply(result.doc, { ...rule, ranges: [] }), { error: 'limits' })
  assert.deepEqual(apply(design, rule, new Set([first.id, owner.id])), { error: 'stale' })
  const [cleared, restored] = apply(result.doc).doc.sections[0].columns[0].widgets
  assert.deepEqual(cleared.adv, { hiddenT: true })
  assert.deepEqual(restored, second)
  assert.deepEqual(design, before)
})

test('a batch replaces only ranges and preserves distinct per-block links and effects', () => {
  const { applyBulkAction } = load('src/app/admin/builder/bulk-operations')
  const { doc, sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const design = doc([sec([col([w('heading'), w('text'), w('spacer'), w('surface-content')])])])
  const [heading, text, space, slot] = design.sections[0].columns[0].widgets
  const ranges = [{ min: 800, max: 920, fontSize: 34, order: 0 }]
  heading.adv = { kitBreakpoints: true, linkedStyle: 'preset_title', styleRanges: ranges }
  text.adv = { styleBreakpoints: { mobile: 460, tablet: 800 }, loop: 'pulse', styleRanges: [{ min: 450, max: 600, align: 'end' }] }
  const selection = new Set([heading.id, text.id])
  const apply = (source, ranges) => applyBulkAction(source, selection, { kind: 'style-ranges', ranges })
  const original = structuredClone(design)
  const changed = apply(design, ranges)
  const [a, b, c] = changed.doc.sections[0].columns[0].widgets
  assert.equal(changed.selection, selection)
  assert.equal(a, heading)
  assert.deepEqual(b.adv, { ...text.adv, styleRanges: ranges })
  assert.notEqual(b.adv.styleRanges, a.adv.styleRanges)
  assert.equal(c, space)
  assert.equal(apply(changed.doc, ranges).doc, changed.doc)
  for (const invalid of [[], [...ranges, ...ranges], [{ ...ranges[0], max: 0 }]]) {
    assert.deepEqual(apply(design, invalid), { error: 'limits' })
  }
  assert.deepEqual(applyBulkAction(design, new Set([slot.id, heading.id]), { kind: 'style-ranges', ranges }), { error: 'stale' })
  const [cleared, local] = apply(changed.doc).doc.sections[0].columns[0].widgets
  assert.deepEqual(cleared.adv, { kitBreakpoints: true, linkedStyle: 'preset_title' })
  assert.deepEqual(local.adv, { styleBreakpoints: text.adv.styleBreakpoints, loop: 'pulse' })
  assert.deepEqual(design, original)
})
