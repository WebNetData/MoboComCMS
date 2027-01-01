const { test } = require('node:test')
const assert = require('node:assert/strict')
const { validateAdvancedStyle: validate, advancedCss, pointerClass } = require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-style.ts')

test('heading fill is independent, bounded and omitted outside gradient effects, outline preserves currentColor', () => {
  const gradient = { kind:'radial', x:12, y:70, stops:[{ at:60, color:'kit:c3' }] }
  const headingFill = { bg:'#ab4521', bg2:'kit:c4', bgAngle:88, gradient }
  const style = validate({ bg:'#fefefe', textFx:'shimmer', headingFill })
  assert.deepEqual(style.headingFill, headingFill)
  assert.deepEqual(validate(style), style)
  const css = advancedCss('a', style)
  assert.match(css, /background: #fefefe;/)
  assert.match(css, /radial-gradient\(circle at 12% 70%, #ab4521, var\(--bk-c3, var\(--primary\)\) 60%, var\(--bk-c4/)
  assert.match(css, /@media screen and \(forced-colors: none\)/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
  assert.deepEqual(validate({ textFx:'gradient', headingFill:{ ...headingFill, bg:'url(forged)' } }), { textFx:'gradient' })
  assert.deepEqual(validate({ textFx:'outline', headingFill }), { textFx:'outline' })
  const outline = advancedCss('a', { textFx:'outline' })
  assert.match(outline, /-webkit-text-stroke: 1.5px currentColor; -webkit-text-fill-color: transparent;/)
  assert.doesNotMatch(outline, /\scolor: transparent;/)
})

test('timing drops unrelated fields, defaults, forged curves and malformed scroll windows', () => {
  const timing = { trigger:'load', duration:5000, delay:-6, easing:'ease}</style>', entry:[1, 84], exit:[66, 66],
    depth:[NaN, 70], axis:'z', loopDuration:0, iterations:Infinity, hoverDuration:0, disabled:['mobile', 'tablet', 'mobile', 'print'] }
  assert.equal(validate({ timing }), undefined)
  const style = validate({ motion:'up', loop:'pulse', hover:'lift', parallax:4, scrollFx:'fade', timing })
  assert.deepEqual(style.timing, { trigger:'load', duration:3000, loopDuration:500, hoverDuration:0, disabled:['tablet','mobile'] })
  assert.deepEqual(validate(style), style)
  assert.doesNotMatch(advancedCss('a', { ...style, timing }), /<|print|NaN|Infinity/)
  assert.equal(validate({ motion:'up', timing:{ entry:[0,45], duration:800 } }).timing, undefined)
})

test('device times inherit individually, preserve zero, obey disabled effects and share matching CSS', () => {
  const byDevice = {
    desktop:{ duration:800, delay:0, loopDuration:3200, hoverDuration:0 },
    tablet:{ duration:800, delay:0, loopDuration:3200, hoverDuration:0 },
    mobile:{ duration:9, loopDuration:50000, hoverDuration:'bad', delay:Infinity, customCss:'hidden' },
    print:{ duration:550 },
  }
  const base = { trigger:'load', duration:800, delay:50, hoverDuration:415, byDevice, breakpoints:{mobile:599,tablet:960} }
  const input = { motion:'pop', loop:'pulse', hover:'lift', timing:base }
  const style = validate(input)
  assert.deepEqual(style.timing.byDevice,{desktop:byDevice.desktop,tablet:byDevice.tablet,mobile:{duration:100,loopDuration:30000}})
  assert.deepEqual(validate(style),style)
  const css = advancedCss('sample',style)
  assert.equal(css.split('br-in-pop 800ms ease-out 0ms').length,2)
  assert.match(css,/min-width: 961px\), \(600px <= width < 961px/)
  assert.match(css,/br-in-pop 100ms ease-out 50ms backwards, br-loop-pulse 30s/)
  assert.match(css,/transform 0ms ease/)
  assert.match(css,/transform 415ms ease/)
  const off = validate({...input,timing:{...base,disabled:['tablet'],disabledByEffect:{motion:['mobile'],hover:['mobile']}}})
  assert.deepEqual(off.timing.byDevice,style.timing.byDevice)
  assert.doesNotMatch(advancedCss('demo',off),/br-in-pop 100ms|415ms|600px <= width/)
  assert.match(advancedCss('demo',off),/br-loop-pulse 30s/)
  assert.equal(validate({motion:'up',timing:{byDevice}}).timing,undefined)
  assert.deepEqual(validate({loop:'float',timing:{byDevice}}).timing.byDevice.mobile,{loopDuration:30000})
})

test('timed entrance survives missing scroll timeline support and combines with depth and a finite loop', () => {
  const css = advancedCss('a', validate({ motion:'up', parallax:12, scrollFx:'fade', loop:'float',
    timing:{ trigger:'load', duration:925, delay:80, easing:'ease-in', axis:'x', depth:[16,81], exit:[14,94], loopDuration:2100, iterations:4 } }))
  assert.ok(css.split('@supports')[0].includes('animation: br-in-up 925ms ease-in 80ms backwards, br-loop-float 2.1s ease-in 4;'))
  assert.ok(css.includes('br-parallax-x ease-in both'))
  assert.ok(css.includes('animation-timeline: auto, view(), view(), auto; animation-range: normal, cover 16% cover 81%, exit 14% exit 94%, normal;'))
  assert.ok(css.includes('animation-composition: replace, replace, replace, add;'))
  assert.ok(css.includes(':focus-within { animation-delay: -3s, 0s, 0s, 0s; }'))
  const view = advancedCss('a', validate({ motion:'up', loop:'float', parallax:12, timing:{ entry:[80,100] } }))
  assert.ok(view.includes(':focus-within { animation-name: none, br-parallax, br-loop-float; }'))
  assert.ok(advancedCss('a', validate({ motion:'up', timing:{ entry:[5,90] } })).includes('entry 5% entry 90%'))
})

test('cubic paths accept bounded geometry only and keep easing and device filters when used alone', () => {
  const points = [[-65, 20], [20, 80], [40, -60]]
  const path = { trigger:'view', points, range:[5, 85] }
  for (const raw of [null, 'path(m0)', { ...path, points:[...points, [0,0]] }, { ...path, trigger:'load;}' },
    { ...path, points:[[0,Infinity],...points.slice(1)] }, { ...path, points:[['0px}</style>',2],...points.slice(1)] }]) {
    assert.equal(validate({ motionPath:raw, timing:{ disabled:['desktop'] } }), undefined)
    assert.equal(advancedCss('safe', { motionPath:raw }), '')
  }
  const style = validate({ motionPath:{ ...path, delay:8000, duration:-2, range:[70,20], points:[[400,-200], [2.4,6], [0,0]], css:'bad' },
    timing:{ disabled:['mobile'], easing:'ease-out', entry:[5,90] } })
  assert.deepEqual(style.motionPath, { trigger:'view', points:[[120,-120], [2,6], [0,0]], delay:3000, duration:100, range:[0,100] })
  assert.deepEqual(style.timing, { disabled:['mobile'], easing:'ease-out' })
  assert.deepEqual(validate(style), style)
  const css = advancedCss('safe', style, true)
  assert.match(css, /0%\{translate:120px -120px\}/)
  assert.match(css, /100%\{translate:0px 0px\}/)
  assert.match(css, /animation-range: cover 0% cover 100%/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
  assert.match(css, /data-br-reduce/)
  assert.match(css, /768px <= width < 1025px/)
  const muted = validate({ motionPath:path, timing:{ disabled:['mobile','desktop','tablet'] } })
  assert.equal(advancedCss('safe', muted), '')
  const other = advancedCss('safe', validate({ motionPath:path }))
  assert.notEqual(css.match(/@keyframes ([^\{]+)/)[1], other.match(/@keyframes ([^\{]+)/)[1])
})

test('whole-path edits reverse handles, preserve joints, fit uniformly and leave timing and the original alone', () => {
  const { readMotionPath, transformMotionPath } = require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-motion-path')
  const source = readMotionPath({
    points: [[-30, 20], [-30, -60], [-25, -50]],
    segments: [[[-10, -5], [15, 40], [60, 0]]],
    trigger: 'view', duration: 1800, delay: 200, range: [25, 85],
  })
  const before = structuredClone(source)
  const change = (path, action) => transformMotionPath(path, action).path
  const reverse = change(source, 'reverse')
  assert.deepEqual(reverse.points, [[30, -20], [90, -20], [45, 20]])
  assert.deepEqual(reverse.segments, [[[20, -25], [5, -70], [0, -80]]])
  for (const action of ['reverse', 'flip-x', 'flip-y', 'turn-left', 'turn-right']) {
    const result = change(source, action)
    const inverse = action === 'turn-right' ? 'turn-left' : action === 'turn-left' ? 'turn-right' : action
    assert.deepEqual(change(result, inverse), before)
    assert.deepEqual(readMotionPath(result), result)
  }
  assert.deepEqual(source, before)
  const wide = readMotionPath({ ...source, points: [[120, 80], [0, -40], [-120, 40]], segments: [] })
  const fitted = transformMotionPath(wide, 'reverse')
  assert.equal(fitted.scale, 0.5)
  assert.deepEqual(fitted.path, { ...wide, points: [[-60, -40], [-120, -20], [-60, -60]] })
})

test('multi-segment curves preserve legacy trajectories and reach each waypoint under global easing', () => {
  const { pathFrames, readMotionPath, splitMotionSegment } = require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-motion-path')
  const points = [[-80,40], [-80,-80], [24,-64]]
  const base = readMotionPath({ points, trigger:'load', duration:1500, delay:275 })
  const legacy = pathFrames(base, 'linear')
  assert.equal(legacy.name, 'br-path--80_40_-80_-80_24_-64-linear')
  assert.equal(legacy.css.match(/translate:/g).length, 25)
  assert.deepEqual(readMotionPath({ ...base, segments: [] }), base)
  const split = splitMotionSegment(base, 0)
  assert.deepEqual(split.segments[0][0], [-31, -49])
  assert.deepEqual(split.points, [[-80,40], [-80,-20], [-54,-46]])
  assert.deepEqual(base.points, points)
  assert.equal(split.duration, 1500)
  assert.equal(split.delay, 275)
  const full = splitMotionSegment(splitMotionSegment(split, 1), 0)
  assert.equal(splitMotionSegment(full, 0), full)
  assert.deepEqual(readMotionPath(full), full)
  const raw = { ...base, segments: [ [[32,10],[40,-10],[12,24]], [[-30,-35],[25,45],[8,0]] ] }
  const frames = easing => [...pathFrames(raw, easing).css.matchAll(/([\d.]+)%\{translate:([-.\d]+)px ([-.\d]+)px\}/g)].map(m => m.slice(1).map(Number))
  for (const easing of ['linear','ease','ease-in','ease-out','ease-in-out']) {
    const track = frames(easing)
    assert.equal(track.length, 49)
    assert.ok(track.every(([time], i) => !i || track[i-1][0] < time))
    assert.deepEqual(track[16].slice(1), [32,10])
    assert.deepEqual(track[32].slice(1), [-30,-35])
    assert.deepEqual(track.at(-1), [100,0,0])
  }
  assert.ok(frames('ease-in')[16][0] > 33.33)
  assert.ok(frames('ease-out')[16][0] < 33.33)
  assert.notEqual(pathFrames(raw,'linear').name, legacy.name)
  for (const segments of [null, 'invalid', [points,points,points,points], [[...points, [0,0]]], [[['bad', 0], ...points.slice(1)]]]) {
    assert.equal(readMotionPath({ ...base, segments }), undefined)
    assert.equal(advancedCss('bad', { motionPath:{ ...base, segments } }), '')
  }
})

test('linked scroll sources are document-scoped and never accept raw CSS or load-only effects', () => {
  const load = require('./connected-source-loader.cjs')()
  const { sectionClocks } = load('src/modules/site/domain/builder-scroll-source')
  const { transferableStyle } = load('src/modules/site/domain/builder-style')
  const { sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const source = sec([col([])])
  source.id = 'intro_1'
  source.style.hideOn = 'mobile'
  source.adv = { hiddenT:true }
  const target = sec([col([w('heading', { text:'title' })])])
  const timing = { timeline:'linked', sourceSection:source.id }
  const linked = validate({ parallax:18, timing })
  assert.deepEqual(linked.timing, timing)
  assert.equal(validate({ loop:'float', timing }).timing, undefined)
  assert.deepEqual(validate({ motion:'fade', timing:{ ...timing, trigger:'load' } }).timing, { trigger:'load' })
  assert.equal(transferableStyle(linked).timing, undefined)
  for (const id of ['', 'bad id', 'x}</style>', 'a'.repeat(65), [source.id]]) {
    const raw = { parallax:14, timing:{ ...timing, sourceSection:id } }
    assert.equal(validate(raw).timing, undefined)
    assert.doesNotMatch(advancedCss('safe', raw), /--br-clock-|<|bad id/)
  }
  assert.equal(sectionClocks([source,target]), undefined)
  target.columns[0].widgets[0].adv = linked
  assert.ok(advancedCss('target', linked).includes('var(--br-clock-intro_1, view())'))
  const clocks = sectionClocks([target,source])
  assert.equal(clocks.style.timelineScope, '--br-from-intro_1')
  assert.match(clocks.style['--br-clock-intro_1'], /--br-guard-tablet.*--br-guard-mobile.*--br-from-intro_1/)
  assert.deepEqual(sectionClocks([target]).style, { '--br-clock-intro_1':'view()' })
})

test('copied layouts rebind internal scroll links and isolated fragments do not capture foreign sections', () => {
  const load = require('./connected-source-loader.cjs')()
  const { cloneSections } = load('src/modules/site/domain/builder')
  const { sec, col, w } = load('src/modules/site/domain/builder-template-kit')
  const source = sec([col([])]), target = sec([col([w('heading', { text:'copy' })])])
  const linked = { parallax:18, timing:{ timeline:'linked', sourceSection:source.id } }
  target.adv = target.columns[0].adv = target.columns[0].widgets[0].adv = linked
  const [consumer, origin] = cloneSections([target, source])
  assert.notEqual(origin.id,source.id)
  for (const layer of [consumer,consumer.columns[0],consumer.columns[0].widgets[0]]) {
    assert.equal(layer.adv.timing.sourceSection,origin.id)
  }
  assert.equal(cloneSections([target])[0].adv.timing,undefined)
  assert.deepEqual(cloneSections([target], 'duplicate')[0].adv,linked)
  assert.deepEqual(cloneSections([target,source], 'layers')[0].columns[0].widgets[0].adv,linked)
  assert.equal(target.adv.timing.sourceSection,source.id)
})

test('section progress only applies to scroll tracks and respects exclusions and fallbacks', () => {
  const timing = { timeline:'section', trigger:'load', disabledByEffect:{ parallax:['mobile'] } }
  const style = validate({ motion:'fade', parallax:25, loop:'float', timing })
  assert.equal(style.timing.timeline, 'section')
  const css = advancedCss('layer', style)
  assert.ok(css.includes('animation-timeline: auto, var(--br-section-clock, view()), auto;'))
  assert.ok(css.includes('animation-range: normal, cover 0% cover 100%, normal;'))
  assert.equal(advancedCss('layer', validate({ motion:'fade', timing })).includes('--br-section-clock'), false)
  assert.deepEqual(validate({ motion:'fade', timing }).timing, { trigger:'load' })
  assert.equal(validate({ parallax:12, timing:{ timeline:'--untrusted' } }).timing, undefined)
  const plain = advancedCss('layer', validate({ parallax:12 }))
  assert.ok(plain.includes('animation-timeline: view();'))
  const path = { trigger:'view', points:[[85,5],[68,3],[12,4]] }
  assert.ok(advancedCss('path', validate({motionPath:path, timing})).includes('var(--br-section-clock, view())'))
})

test('path composition and focus follow the actual tracks across load and scroll fallbacks', () => {
  const path = { trigger:'load', points:[[0,40],[-50,-80],[60,20]], delay:120, duration:850 }
  const css = advancedCss('both', validate({ motion:'fade', motionPath:path, loop:'float', parallax:18, timing:{entry:[10,70]} }))
  const [fallback, additive] = css.split('@supports (animation-composition: add)')
  assert.ok(fallback.includes('animation: br-loop-float'))
  assert.ok(!fallback.includes('animation: br-path-'))
  assert.match(additive, /animation: br-loop-float [^,]+, br-path-[^ ]+ 850ms linear 120ms backwards;/)
  assert.match(additive, /animation-timeline: view\(\), view\(\), auto, auto;/)
  assert.match(additive, /animation-composition: replace, replace, add, add;/)
  assert.match(additive, /animation-delay: 0s, 0s, 0s, -3s; animation-name: none, br-parallax, br-loop-float, br-path-/)
  const view = advancedCss('mixed', validate({ motion:'fade', motionPath:{ ...path, trigger:'view', range:[15,80] }, timing:{trigger:'load'} }))
  assert.match(view, /animation-range: normal, cover 15% cover 80%/)
  assert.match(view, /animation-delay: -3s, 0s; animation-name: br-in-fade, none;/)
})

test('effect limits are sparse, bounded viewport widths independent of layout and copied section links', () => {
  const { transferableStyle } = require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-style.ts')
  const breakpoints = { mobile: 560, tablet: 900 }
  const style = validate({ parallax: 10, timing: { timeline: 'linked', sourceSection: 'other', breakpoints } })
  assert.deepEqual(transferableStyle(style).timing, { breakpoints })
  assert.equal(validate({ timing: { breakpoints } }), undefined)
  for (const [mobile, tablet] of [[767,1024],[600,600],[900,800],[239,900],[300,319],[1201,1350],[480,1921],
    [400.1,820],['480',900],[600,' } body{'],[Infinity,999]]) {
    assert.equal(validate({ motion: 'up', timing: { breakpoints: { mobile, tablet } } }).timing, undefined)
  }
  const loaded = validate({ motion:'up', timing:{ trigger:'load', disabled:['desktop'], breakpoints } })
  const css = advancedCss('hero',loaded)
  assert.match(css,/@media \(561px <= width < 901px\), \(width < 561px\)/)
  assert.doesNotMatch(css,/1025px|768px/)
})

test('custom effect widths apply to grouped tracks, animated paint and pointer targets on the same layer', () => {
  const timing = { breakpoints:{ mobile:560, tablet:900 }, disabledByEffect:{
    loop:['desktop','mobile'], motion:['tablet','mobile'], pointer:['mobile','desktop'],
    surface:['desktop','tablet'], hover:['tablet','mobile'], textFx:['desktop','mobile'],
  } }
  const style=validate({ motion:'up', loop:'pulse', hover:'lift', pointer:'tilt', surface:'aurora', textFx:'shimmer', timing })
  const css=advancedCss('a',style)
  assert.equal(pointerClass(style),'br-ptr br-ptr-off-desktop br-ptr-off-mobile br-ptr-limits-560-900')
  assert.doesNotMatch(css,/1025px|768px/)
  const rules=css.split(/(?=@media \((?:min-width: 901px|561px <= width < 901px|width < 561px)\))/)
  const section = prefix => rules.filter(rule=>rule.startsWith('@media ('+prefix)).join(' ')
  assert.match(section('min-width: 901px'),/br-in-up/)
  assert.match(section('min-width: 901px'),/hover: hover/)
  assert.match(section('561px'),/br-loop-pulse/)
  assert.match(section('561px'),/perspective/)
  assert.match(section('561px'),/br-shimmer/)
  assert.match(section('width < 561px'),/br-aurora/)
  assert.doesNotMatch(section('width < 561px'),/br-in-up|br-loop-pulse|perspective/)
})

test('per-effect device filters retain hidden choices, omit stale effects and preserve static paint', () => {
  const all = ['desktop','tablet','mobile']
  const timing = { disabled:['tablet'], disabledByEffect:{
    motion:['mobile','tablet','mobile','print'], pointer:['desktop'], hover:all,
    surface:all, textFx:all, loop:'mobile', parallax:[], forged:all, scrollFx:all,
  }}
  const style = validate({ motion:'up', pointer:'tilt', hover:'lift', loop:'pulse', surface:'aurora', textFx:'shimmer', timing })
  assert.deepEqual(style.timing, { disabled:['tablet'], disabledByEffect:{
    motion:['tablet','mobile'], pointer:['desktop'], hover:all, surface:all, textFx:all,
  }})
  assert.deepEqual(validate(style), style)
  assert.equal(pointerClass(style), 'br-ptr br-ptr-off-desktop br-ptr-off-tablet')
  const css = advancedCss('check', style, true)
  assert.match(css, /radial-gradient/)
  assert.match(css, /background-clip: text/)
  assert.doesNotMatch(css, /br-aurora|br-shimmer|box-shadow|768px <= width/)
  assert.match(css, /@media \(width < 768px\) \{ @media \(hover: hover\) and \(pointer: fine\)/)
  assert.deepEqual(validate({surface:'mesh', textFx:'outline', timing}), {surface:'mesh', textFx:'outline'})
  assert.equal(validate({motion:'fade', timing:{ disabledByEffect:{motion:[], loop:all} }}).timing, undefined)
  assert.equal(advancedCss('a',validate({motion:'up', timing:{disabled:['tablet'], disabledByEffect:{motion:['desktop','mobile']}}})), '')
})

test('each device has a coherent ordered animation list and reuses path frames and equal variants', () => {
  const motionPath = {trigger:'load', points:[[-20,0],[-45,70],[12,24]]}
  const style = validate({ motionPath, loop:'float', parallax:12, motion:'up', scrollFx:'rotate',
    timing:{disabledByEffect:{motion:['tablet','mobile'], loop:['mobile','tablet'], parallax:['tablet','mobile'], scrollFx:['desktop']}} })
  const css = advancedCss('check',style,true)
  assert.equal(css.match(/@keyframes br-path-/g).length,1)
  const [desktop, small] = css.split('@media (768px <= width < 1025px), (width < 768px)')
  assert.ok(small)
  assert.match(desktop,/animation-timeline: view\(\), view\(\), auto, auto;/)
  assert.match(desktop,/animation-composition: replace, replace, add, add;/)
  assert.doesNotMatch(desktop,/br-out-rotate/)
  assert.match(small,/animation: br-out-rotate linear forwards, br-path-/)
  assert.match(small,/animation-timeline: view\(\), auto;/)
  assert.match(small,/animation-delay: 0s, -3s;/)
  assert.doesNotMatch(small,/br-parallax|br-loop-float|br-in-up|animation-composition/)
  const noPath = advancedCss('check',validate({ motionPath, motion:'fade', timing:{
    disabled:['desktop'], disabledByEffect:{ motionPath:['mobile','tablet'] } } }))
  assert.doesNotMatch(noPath,/br-path-|@keyframes/)
  assert.match(noPath,/br-in-fade/)
})

test('disabling motion retains static paint, sticky positioning and owner CSS', () => {
  const style = validate({ surface:'aurora', textFx:'shimmer', sticky:'top', motion:'up', hover:'shine', pointer:'tilt',
    customCss:'padding: 5px', timing:{ disabled:['mobile','desktop','tablet'] } })
  const css = advancedCss('a', style, true)
  assert.match(css, /radial-gradient/)
  assert.match(css, /background-clip: text/)
  assert.match(css, /position: sticky/)
  assert.match(css, /\.br-x-a \{ padding: 5px \}/)
  assert.doesNotMatch(css, /animation:|transition:|perspective|data-br-reduce/)
  assert.equal(pointerClass(style), 'br-ptr br-ptr-off-desktop br-ptr-off-tablet br-ptr-off-mobile')
})

// A document may render the header, page and footer through separate builder instances.
test('pointer effects follow live motion preferences until the last instance unmounts', t => {
  const media = new EventTarget(), root = new EventTarget(), doc = new EventTarget()
  const listeners = new Set()
  root.hasAttribute = () => false
  doc.documentElement = root
  media.matches = true
  const setup = { matchMedia: () => media, document: doc, window: new EventTarget(), cancelAnimationFrame() {} }
  for (const [key, value] of Object.entries(setup)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable:true, value })
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key])
  }
  doc.addEventListener = (name, fn) => { if (name === 'pointermove') listeners.add(fn) }
  doc.removeEventListener = (name, fn) => { if (name === 'pointermove') listeners.delete(fn) }
  const cleanups = []
  const render = require('./connected-source-loader.cjs')({ react:{ useEffect: mount => cleanups.push(mount()) } })('src/components/content/builder/PointerEffects.tsx').default
  render()
  render()
  assert.equal(listeners.size, 1)
  cleanups[0]()
  assert.equal(listeners.size, 1)
  media.matches = false
  media.dispatchEvent(new Event('change'))
  assert.equal(listeners.size, 0)
  media.matches = true
  media.dispatchEvent(new Event('change'))
  assert.equal(listeners.size, 1)
  cleanups[1]()
  media.dispatchEvent(new Event('change'))
  assert.equal(listeners.size, 0)
})
