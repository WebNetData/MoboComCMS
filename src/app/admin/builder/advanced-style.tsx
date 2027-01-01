'use client'

import { useId, useState } from 'react'
import { tabBlockStyle } from '@/modules/site/domain/builder-tab-style'
import { detachStyle, patchLinkedStyle, STARTER_STYLES } from '@/modules/site/domain/builder-linked-styles'
import { useKit } from './kit-panel'
import AiCodePanel from './AiCodePanel'
import StyleBreakpoints from './StyleBreakpoints'
import StyleRanges from './StyleRanges'
import WidthVisibility from './WidthVisibility'
import ResponsiveLayout from './ResponsiveLayout'
import LinkedStyleFields from './LinkedStyleFields'
import LookRecipes from './LookRecipes'
import GradientFields from './GradientFields'
import MotionPath from './MotionPath'
import MotionTiming, { type MotionContext } from './MotionTiming'
import StickyFields from './StickyFields'
import { BORDER_STYLES, FONT_WEIGHTS, HOVERS, LOOPS, MOBILE_ALIGNS, MOTIONS, POINTERS, SCROLL_FX, SHADOWS, SURFACES, TEXT_EFFECTS, transferableStyle, validateAdvancedStyle, type AdvancedStyle, type Box } from '@/modules/site/domain/builder-style'

// The "Advanced" part of the inspector, for a block or a section: spacing per side (with phone values),
// typography, background and gradient, border and corners, shadow and opacity, hover and entrance motion,
// layout limits and CSS classes. Every change goes through validateAdvancedStyle, so what is stored is what
// the renderer can write.

type L = (en: string, fa: string) => string

function HeadingFill({ value, patch, L }: {
  value: AdvancedStyle['headingFill']
  patch: (change: Partial<AdvancedStyle>, history?: boolean) => void
  L: L
}) {
  const kit = useKit()
  const update = (change: Partial<AdvancedStyle>, history = false) => {
    if (value) patch({ headingFill: { ...value, ...change } }, history)
  }
  return <div className="bld-heading-fill" data-heading-fill="">
    <label className="bld-check">
      <input type="checkbox" checked={!!value} onChange={event => patch({
        headingFill: event.currentTarget.checked ? { bg: 'kit:c1', bg2: '#8b5cf6', bgAngle: 120 } : undefined,
      }, true)} />
      {L('Custom heading gradient', 'گرادیان اختصاصی تیتر')}
    </label>
    {value && <>
      <Colour label={L('Heading start colour', 'رنگ آغاز تیتر')} L={L} value={value.bg} clearable={false}
        onChange={bg => { if (bg) update({ bg }) }} />
      <Colour label={L('Heading end colour', 'رنگ پایان تیتر')} L={L} value={value.bg2} clearable={false}
        onChange={bg2 => { if (bg2) update({ bg2 }) }} />
      <GradientFields bg={value.bg} bg2={value.bg2} angle={value.bgAngle} gradient={value.gradient}
        colors={kit?.colors} Colour={Colour} patch={update} L={L} />
    </>}
  </div>
}

/** The element's own CSS; typed freely and stored on leaving the field, so undo history gets one step. */
function CustomCssField({ value, L, onCommit }: { value: string; L: L; onCommit: (css: string) => void }) {
  const [draft, setDraft] = useState(value)
  return <div className="bld-custom-css">
    <label className="bld-field"><span>{L('Custom CSS', 'CSS اختصاصی این عنصر')}</span>
      <textarea className="textarea bld-code mono" dir="ltr" rows={6} maxLength={8000} value={draft} placeholder={'selector {\n  backdrop-filter: blur(12px);\n}\nselector:hover { transform: translateY(-4px); }\n@media (max-width: 767px) {\n  selector { padding: 12px; }\n}'} onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== value) onCommit(draft) }} />
      <small className="muted text-sm">{L('`selector` is this element. Declarations alone apply to it.', '«selector» یعنی همین عنصر. اگر فقط چند ویژگی بنویسید، مستقیم روی همین عنصر اعمال می‌شوند. آکولادها باید جفت باشند.')}</small>
    </label>
    <AiCodePanel target="css" L={L} current={{ html: '', css: value, js: '' }} onApply={(code) => { setDraft(code.css); onCommit(code.css) }} />
  </div>
}
const ZERO: Box = { t: 0, r: 0, b: 0, l: 0 }

function BoxField({ label, value, min, max, onChange, L }: { label: string; value: Box | undefined; min: number; max: number; onChange: (next: Box | undefined) => void; L: L }) {
  const box = value || ZERO
  const [linked, setLinked] = useState(box.t === box.r && box.r === box.b && box.b === box.l)
  const set = (side: keyof Box, raw: string) => {
    const n = Math.max(min, Math.min(max, Math.round(Number(raw) || 0)))
    const next = linked ? { t: n, r: n, b: n, l: n } : { ...box, [side]: n }
    onChange(next.t || next.r || next.b || next.l ? next : undefined)
  }
  const SIDES: [keyof Box, string][] = [['t', L('Top', 'بالا')], ['r', L('Start', 'ابتدا')], ['b', L('Bottom', 'پایین')], ['l', L('End', 'انتها')]]
  return <div className="bld-field bld-box">
    <span>{label}<button type="button" className={`bld-link${linked ? ' is-on' : ''}`} aria-pressed={linked} onClick={() => setLinked(!linked)} title={L('Same on every side', 'همهٔ طرف‌ها یکسان')}>{linked ? '🔗' : '⛓'}</button></span>
    <div className="bld-box-grid" dir="ltr">{SIDES.map(([side, name]) => <label key={side}><input className="input num" type="number" min={min} max={max} value={box[side]} onChange={(event) => set(side, event.target.value)} aria-label={`${label} — ${name}`} /><small>{name}</small></label>)}</div>
  </div>
}

/** A colour: a hex code, or one of the global kit's colours (kept as `kit:cN`, so changing the kit changes it everywhere). */
export function Colour({ label, value, onChange, L, clearable = true }: {
  label: string; value: string | undefined; onChange: (next: string | undefined) => void; L: L; clearable?: boolean
}) {
  const kit = useKit()
  const swatches = (kit?.colors || []).filter((entry) => entry.hex)
  const fromKit = value?.startsWith('kit:') ? swatches.find((entry) => `kit:${entry.id}` === value) : undefined
  const error = useId()
  const [edit, setEdit] = useState<{ base: string | undefined; text: string; invalid: boolean } | null>(null)
  const current = edit?.base === value ? edit : null
  if (edit && !current) setEdit(null)
  const hex = value?.startsWith('#') ? value : ''
  const picker = fromKit?.hex || hex.slice(0, 7) || '#ffffff'

  function choose(next: string | undefined) {
    setEdit(null)
    onChange(next)
  }

  function commit() {
    if (!current) return
    const digits = current.text.trim().replace(/^#/, '')
    if (!/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(digits)) {
      if (!digits && !hex) setEdit(null)
      else setEdit({ ...current, invalid: true })
      return
    }
    const next = '#' + digits.toLowerCase()
    if (next === hex) setEdit(null)
    else choose(next)
  }

  return <div className="bld-field"><span>{label}</span>
    <div className="bld-color" dir="ltr">
      <input type="color" aria-label={label} data-style-colour-picker="" value={picker}
        onChange={event => choose(event.currentTarget.value + hex.slice(7))} />
      <input aria-label={L('Colour code · ', 'کد رنگ · ') + label} data-style-colour-code="" className="input mono"
        dir="ltr" placeholder={fromKit?.hex || '#RRGGBB'} maxLength={16} value={current?.text ?? hex}
        aria-invalid={current?.invalid || undefined} aria-describedby={current?.invalid ? error : undefined}
        onChange={event => setEdit({ base: value, text: event.currentTarget.value, invalid: false })}
        onBlur={commit} onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') { event.preventDefault(); commit() }
          if (event.key === 'Escape' && current) { event.preventDefault(); event.stopPropagation(); setEdit(null) }
        }} />
      {clearable && <button type="button" className="btn btn-ghost btn-sm" onClick={() => choose(undefined)}>{L('Clear', 'حذف')}</button>}
    </div>
    {current?.invalid && <small id={error} role="status">{L('Enter 6 or 8 hexadecimal digits.', '۶ یا ۸ رقم هگزادسیمال وارد کنید.')}</small>}
    {swatches.length > 0 && <div className="bld-swatches" role="group" aria-label={L('Kit colours', 'رنگ‌های کیت')}>
      {swatches.map((entry) => <button key={entry.id} type="button" className={value === `kit:${entry.id}` ? 'is-on' : ''} aria-pressed={value === `kit:${entry.id}`} style={{ background: entry.hex }} title={entry.name || entry.id} aria-label={L(`Kit colour ${entry.name || entry.id}`, `رنگ کیت ${entry.name || entry.id}`)} onClick={() => choose(`kit:${entry.id}`)} />)}
    </div>}
  </div>
}

export default function AdvancedStyleFields({ value, onChange, L, section = false, panel = false, motionContext, clearBackground, protectedContent }: {
  panel?: boolean
  value: AdvancedStyle | undefined
  protectedContent?: boolean
  clearBackground?: () => void
  onChange: (next: AdvancedStyle | undefined, history?: boolean) => void
  L: L
  section?: boolean
  motionContext?: MotionContext
}) {
  const kit = useKit()
  const linked = value?.linkedStyle && [...STARTER_STYLES, ...(kit?.styles ?? [])].find(item => item.id === value.linkedStyle)
  const adv = (linked && value ? detachStyle(value, linked) : value) ?? {}
  // Which screen responsive spacing, type, layout and sticky values are for.
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'phone'>('desktop')
  const phone = device === 'phone', tablet = device === 'tablet'
  const [note, setNote] = useState('')
  const [opened, setOpened] = useState(false)
  // A style copied here can be pasted on any block or section, on this device (it is a convenience, not stored).
  const copyStyle = () => { try { window.localStorage.setItem('mc-builder-style', JSON.stringify(adv)); setNote(L('Style copied', 'استایل کپی شد')) } catch { setNote(L('Could not copy here', 'کپی در این مرورگر ممکن نشد')) } }
  const pasteStyle = () => {
    try {
      const source = validateAdvancedStyle(JSON.parse(window.localStorage.getItem('mc-builder-style') || 'null'))
      const copied = source && transferableStyle(source, value)
      if (!copied) { setNote(L('Nothing copied yet', 'هنوز استایلی کپی نشده')); return }
      if (panel && JSON.stringify(tabBlockStyle(copied)) !== JSON.stringify(copied)) {
        setNote(L('This style includes settings unavailable on local blocks.', 'بخشی از این استایل در بلوک اختصاصی پشتیبانی نمی‌شود.'))
        return
      }
      onChange(copied, true)
      setNote(L('Style pasted', 'استایل چسبانده شد'))
    } catch { setNote(L('Nothing copied yet', 'هنوز استایلی کپی نشده')) }
  }
  const patch = (change: Partial<AdvancedStyle>, history = false) => onChange(patchLinkedStyle(value, linked || undefined, change), history)
  const number = (key: keyof AdvancedStyle, raw: string) => patch({ [key]: raw === '' ? undefined : Number(raw) } as Partial<AdvancedStyle>)
  const choice = <T extends string>(key: keyof AdvancedStyle, label: string, list: readonly T[], names: Record<T, string>) => <label className="bld-field"><span>{label}</span>
    <select className="select" value={(adv[key] as string) || ''} onChange={(event) => patch({ [key]: event.target.value || undefined } as Partial<AdvancedStyle>, true)}>
      <option value="">{L('None', 'بدون')}</option>{list.map((entry) => <option key={entry} value={entry}>{names[entry]}</option>)}
    </select>
  </label>
  const set = Object.keys(adv).length

  return <>
    {!panel && <>
      <LinkedStyleFields value={value} onChange={(next) => onChange(next, true)} L={L} />
      <LookRecipes value={value} onChange={(next) => onChange(next, true)} L={L} />
    </>}
    <details className="bld-style bld-adv" data-tab-advanced={panel ? '' : undefined}
      onToggle={panel ? event => { if (event.currentTarget.open) setOpened(true) } : undefined}>
    <summary>{L('Advanced', 'پیشرفته')}{set > 0 && <em className="bld-adv-dot" title={L(`${set} set`, `${set.toLocaleString('fa-IR')} تنظیم`)} />}</summary>
    {(!panel || opened) && <>

    <div className="bld-adv-device" role="group" aria-label={L('Values for', 'مقدارها برای')}>
      {([['desktop', L('Desktop', 'دسکتاپ')], ['tablet', L('Tablet', 'تبلت')], ['phone', L('Phone', 'موبایل')]] as const).map(([id, label]) => <button key={id} type="button" className={device === id ? 'is-on' : ''} aria-pressed={device === id} onClick={() => setDevice(id)}>{label}</button>)}
    </div>
    {!panel && <>
    <StyleBreakpoints value={adv.styleBreakpoints} L={L} kit={kit} linked={adv.kitBreakpoints}
      follow={enabled => patch({ kitBreakpoints: enabled || undefined }, true)}
      change={styleBreakpoints => patch({ styleBreakpoints, kitBreakpoints: undefined }, true)} />
    <StyleRanges value={adv.styleRanges} container={section} L={L}
      change={styleRanges => patch({ styleRanges }, true)} />
    {protectedContent
      ? <p className="muted">{L('Width rules are inactive here to keep essential content visible. Set them on individual decorative blocks.',
        'برای نمایش محتوای ضروری، قواعد عرض در این لایه غیرفعال است. می‌توانید آن‌ها را روی بلوک‌های تزئینی تنظیم کنید.')}</p>
      : <WidthVisibility value={adv.widthVisibility} L={L}
          onChange={widthVisibility => patch({ widthVisibility }, true)} />}
    </>}
    <div className="bld-adv-clip">
      <button type="button" className="btn btn-ghost btn-sm" onClick={copyStyle} disabled={!set}>{L('Copy style', 'کپی استایل')}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={pasteStyle}>{L('Paste style', 'چسباندن استایل')}</button>
      {note && <small role="status">{note}</small>}
    </div>

    <h4>{L('Spacing', 'فاصله‌ها')}</h4>
    {tablet ? <>
      <BoxField key="mt" label={L('Margin on tablets (px)', 'فاصلهٔ بیرونی در تبلت (px)')} value={adv.marginT} min={-300} max={400} onChange={(marginT) => patch({ marginT })} L={L} />
      <BoxField key="pt" label={L('Padding on tablets (px)', 'فاصلهٔ درونی در تبلت (px)')} value={adv.paddingT} min={0} max={400} onChange={(paddingT) => patch({ paddingT })} L={L} />
    </> : phone ? <>
      <BoxField key="mm" label={L('Margin on phones (px)', 'فاصلهٔ بیرونی در موبایل (px)')} value={adv.marginM} min={-300} max={400} onChange={(marginM) => patch({ marginM })} L={L} />
      <BoxField key="pm" label={L('Padding on phones (px)', 'فاصلهٔ درونی در موبایل (px)')} value={adv.paddingM} min={0} max={400} onChange={(paddingM) => patch({ paddingM })} L={L} />
    </> : <>
      <BoxField key="md" label={L('Margin (px)', 'فاصلهٔ بیرونی (px)')} value={adv.margin} min={-300} max={400} onChange={(margin) => patch({ margin })} L={L} />
      <BoxField key="pd" label={L('Padding (px)', 'فاصلهٔ درونی (px)')} value={adv.padding} min={0} max={400} onChange={(padding) => patch({ padding })} L={L} />
    </>}

    <h4>{L('Typography', 'تایپوگرافی')}</h4>
    {tablet
      ? <label className="bld-field"><span>{L('Font size on tablets', 'اندازهٔ قلم در تبلت')} · {adv.fontSizeT ? `${adv.fontSizeT}px` : L('same', 'همان دسکتاپ')}</span><input type="range" min={0} max={110} step={1} value={adv.fontSizeT || 0} onChange={(event) => number('fontSizeT', event.target.value === '0' ? '' : event.target.value)} /></label>
      : phone
      ? <label className="bld-field"><span>{L('Font size on phones', 'اندازهٔ قلم در موبایل')} · {adv.fontSizeM ? `${adv.fontSizeM}px` : L('same', 'همان دسکتاپ')}</span><input type="range" min={0} max={96} step={1} value={adv.fontSizeM || 0} onChange={(event) => number('fontSizeM', event.target.value === '0' ? '' : event.target.value)} /></label>
      : <label className="bld-field"><span>{L('Font size', 'اندازهٔ قلم')} · {adv.fontSize ? `${adv.fontSize}px` : L('theme', 'قالب')}</span><input type="range" min={0} max={120} step={1} value={adv.fontSize || 0} onChange={(event) => number('fontSize', event.target.value === '0' ? '' : event.target.value)} /></label>}
    {!panel && (phone || tablet) && <ResponsiveLayout adv={adv} tablet={tablet} container={section} patch={patch} L={L} />}
    {tablet
      ? choice('alignT', L('Alignment on tablets', 'چیدمان در تبلت'), MOBILE_ALIGNS, { start: L('Start', 'ابتدا'), center: L('Centre', 'وسط'), end: L('End', 'انتها') })
      : phone
      ? choice('alignM', L('Alignment on phones', 'چیدمان در موبایل'), MOBILE_ALIGNS, { start: L('Start', 'ابتدا'), center: L('Centre', 'وسط'), end: L('End', 'انتها') })
      : <>
        <label className="bld-field"><span>{L('Weight', 'ضخامت قلم')}</span><select className="select" value={adv.fontWeight || ''} onChange={(event) => patch({ fontWeight: (Number(event.target.value) || undefined) as AdvancedStyle['fontWeight'] }, true)}><option value="">{L('Theme', 'قالب')}</option>{FONT_WEIGHTS.map((weight) => <option key={weight} value={weight}>{weight}</option>)}</select></label>
        <label className="bld-field"><span>{L('Line height', 'ارتفاع سطر')} · {adv.lineHeight ? (adv.lineHeight / 100).toFixed(2) : L('theme', 'قالب')}</span><input type="range" min={70} max={320} step={5} value={adv.lineHeight || 70} onChange={(event) => number('lineHeight', event.target.value === '70' ? '' : event.target.value)} /></label>
        <label className="bld-field"><span>{L('Letter spacing', 'فاصلهٔ حروف')} · {adv.letterSpacing ? `${adv.letterSpacing / 10}px` : '0'}</span><input type="range" min={-30} max={120} step={1} value={adv.letterSpacing || 0} onChange={(event) => number('letterSpacing', event.target.value)} /></label>
      </>}

    {device === 'desktop' && <>
      <h4>{L('Colours', 'رنگ‌ها')}</h4>
      <Colour label={L('Text colour', 'رنگ متن')} value={adv.color} onChange={(color) => patch({ color })} L={L} />
      <h4>{L('Background', 'پس‌زمینه')}</h4>
      <Colour label={L('Colour', 'رنگ')} value={adv.bg}
        onChange={bg => patch(bg ? { bg } : { bg: undefined, bg2: undefined, bgAngle: undefined, gradient: undefined })} L={L} />
      {adv.bg && <>
        <Colour label={L('Second colour (gradient)', 'رنگ دوم (گرادیان)')} value={adv.bg2}
          onChange={bg2 => patch(bg2 ? { bg2 } : { bg2: undefined, bgAngle: undefined, gradient: undefined })} L={L} />
        {clearBackground && <div className="bld-field" data-style-background-conflict="">
          <p className="muted">{L('The section colour or image covers this background. Clear both to show it.', 'رنگ یا تصویر خود بخش این پس‌زمینه را می‌پوشاند. برای نمایش، رنگ و تصویر بخش را پاک کنید.')}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearBackground}>
            {L('Clear section colour and image', 'پاک کردن رنگ و تصویر بخش')}
          </button>
        </div>}
        {adv.bg2 && <GradientFields bg={adv.bg} bg2={adv.bg2} angle={adv.bgAngle} gradient={adv.gradient}
          colors={kit?.colors} Colour={Colour} patch={patch} L={L} />}
      </>}

      <h4>{L('Border and corners', 'حاشیه و گوشه‌ها')}</h4>
      <label className="bld-field"><span>{L('Border width', 'ضخامت حاشیه')} · {adv.borderWidth || 0}px</span><input type="range" min={0} max={12} step={1} value={adv.borderWidth || 0} onChange={(event) => number('borderWidth', event.target.value)} /></label>
      {!!adv.borderWidth && <>
        {choice('borderStyle', L('Line', 'نوع خط'), BORDER_STYLES, { solid: L('Solid', 'ممتد'), dashed: L('Dashed', 'خط‌چین'), dotted: L('Dotted', 'نقطه‌چین') })}
        <Colour label={L('Border colour', 'رنگ حاشیه')} value={adv.borderColor} onChange={(borderColor) => patch({ borderColor })} L={L} />
      </>}
      <BoxField label={L('Corner radius (px)', 'گردی گوشه‌ها (px)')} value={adv.radius} min={0} max={300} onChange={(radius) => patch({ radius })} L={L} />

      <h4>{L('Shadow and effects', 'سایه و جلوه‌ها')}</h4>
      {choice('shadow', L('Shadow', 'سایه'), SHADOWS, { sm: L('Soft', 'ملایم'), md: L('Medium', 'متوسط'), lg: L('Large', 'بزرگ'), xl: L('Deep', 'عمیق'), glow: L('Accent glow', 'درخشش رنگی') })}
      {!panel && <label className="bld-field"><span>{L('Opacity', 'شفافیت')} · {adv.opacity ?? 100}%</span><input type="range" min={0} max={100} step={5} value={adv.opacity ?? 100} onChange={(event) => number('opacity', event.target.value)} /></label>}

      <h4>{L('Effects', 'افکت‌ها')}</h4>
      {choice('surface', L('Surface', 'سطح و پس‌زمینهٔ ویژه'), SURFACES, { glass: L('Frosted glass', 'شیشهٔ مات'), aurora: L('Moving aurora', 'شفق متحرک'), mesh: L('Mesh of soft lights', 'مش نورهای ملایم'), grid: L('Fine grid', 'شبکهٔ ظریف'), dots: L('Dots', 'نقطه‌ها'), beam: L('Beam round the edge', 'نور چرخان دور لبه') })}
      {choice('textFx', L('Headings', 'افکت تیتر'), TEXT_EFFECTS, { gradient: L('Gradient', 'گرادیان'), shimmer: L('Shimmer', 'براق متحرک'), glow: L('Glow', 'درخشان'), outline: L('Outline', 'دورخط') })}
      {(adv.textFx === 'gradient' || adv.textFx === 'shimmer') && <HeadingFill value={adv.headingFill} patch={patch} L={L} />}
      {choice('hover', L('On hover', 'هنگام رفتن نشانگر روی آن'), HOVERS, { lift: L('Lift', 'بالا آمدن'), zoom: L('Zoom', 'بزرگ‌شدن'), glow: L('Glow', 'درخشش'), dim: L('Dim', 'تیره‌شدن'), tilt: L('3D tilt', 'کج‌شدن سه‌بعدی'), shine: L('Shine', 'برق‌زدن'), ring: L('Ring', 'حلقهٔ نوری'), float: L('Float', 'شناورشدن'), press: L('Press', 'فشرده‌شدن'), colorize: L('Grey to colour', 'خاکستری به رنگی') })}
      {choice('motion', L('Entrance motion', 'حرکت هنگام دیده‌شدن'), MOTIONS, { fade: L('Fade in', 'محوشدن'), up: L('From below', 'از پایین'), down: L('From above', 'از بالا'), start: L('From the start side', 'از ابتدا'), end: L('From the end side', 'از انتها'), zoom: L('Zoom in', 'بزرگ‌نمایی'), flip: L('Flip', 'چرخش کارتی'), blur: L('From blur', 'از تاری'), rotate: L('Rotate in', 'چرخش'), pop: L('Pop', 'جهش') })}
      {choice('loop', L('Continuous motion', 'حرکت پیوسته'), LOOPS, { float: L('Float', 'شناوری'), pulse: L('Pulse', 'تپش'), breathe: L('Breathing glow', 'درخشش نفس‌وار'), spin: L('Slow spin', 'چرخش آرام'), wiggle: L('Wiggle', 'لرزش'), gradient: L('Moving gradient', 'گرادیان متحرک') })}
      {!panel && <>
      <h4>{L('Scroll and pointer', 'اسکرول و نشانگر')}</h4>
      <StickyFields style={adv} device={device} L={L} patch={patch} />
      <label className="bld-field"><span>{L('Depth while scrolling (parallax)', 'عمق هنگام اسکرول (پارالاکس)')} · {adv.parallax ? `${adv.parallax}px` : L('off', 'خاموش')}</span><input type="range" min={-60} max={60} step={5} value={adv.parallax || 0} onChange={(event) => number('parallax', event.target.value === '0' ? '' : event.target.value)} /></label>
      {choice('scrollFx', L('While leaving the screen', 'هنگام خارج شدن از صفحه'), SCROLL_FX, { fade: L('Fade out', 'محو شدن'), shrink: L('Shrink', 'کوچک شدن'), blur: L('Blur', 'تار شدن'), rotate: L('Rotate away', 'چرخیدن') })}
      {choice('pointer', L('Follow the pointer', 'دنبال کردن نشانگر'), POINTERS, { tilt: L('3D tilt', 'کج‌شدن سه‌بعدی'), magnet: L('Magnet', 'آهنربایی'), spotlight: L('Spotlight', 'نور دنبال‌کننده') })}
      <MotionPath value={value?.motionPath} onChange={motionPath => patch({ motionPath }, true)} L={L} />
      </>}
      <MotionTiming style={adv} L={L} context={motionContext} local={panel} onChange={(timing, history) => patch({ timing }, history)} />
      {!panel && <>

      <h4>{L('Layout', 'چیدمان')}</h4>
      <label className="bld-field"><span>{L('Max width (px)', 'حداکثر عرض (px)')}</span><input className="input num" dir="ltr" type="number" min={0} max={2400} step={10} value={adv.maxWidth || ''} placeholder={L('auto', 'خودکار')} onChange={(event) => number('maxWidth', event.target.value)} /></label>
      <label className="bld-field"><span>{section ? L('Min height (px)', 'حداقل ارتفاع (px)') : L('Height (px)', 'ارتفاع (px)')}</span><input className="input num" dir="ltr" type="number" min={0} max={1600} step={10} value={adv.minHeight || ''} placeholder={L('auto', 'خودکار')} onChange={(event) => number('minHeight', event.target.value)} /></label>
      <label className="bld-field"><span>{L('Height in screen percent', 'ارتفاع به درصد صفحه')} · {adv.minHeightVh ? `${adv.minHeightVh}%` : L('auto', 'خودکار')}</span><input type="range" min={0} max={100} step={5} value={adv.minHeightVh || 0} onChange={(event) => number('minHeightVh', event.target.value === '0' ? '' : event.target.value)} /></label>
      <label className="bld-field"><span>{L('Stacking order (z-index)', 'ترتیب لایه (z-index)')}</span><input className="input num" dir="ltr" type="number" min={-1} max={100} value={adv.zIndex || ''} placeholder="0" onChange={(event) => number('zIndex', event.target.value)} /></label>
      <label className="bld-field"><span>{L('CSS classes', 'کلاس‌های CSS')}</span><input className="input mono" dir="ltr" defaultValue={(adv.classes || []).join(' ')} placeholder="my-card highlight" onBlur={(event) => patch({ classes: event.target.value.split(/\s+/).filter(Boolean) }, true)} /></label>
      </>}
    </>}

    {!panel && device !== 'desktop' && <>
      <h4>{L('Scroll positioning', 'جایگاه هنگام پیمایش')}</h4>
      <StickyFields style={adv} device={device} L={L} patch={patch} />
    </>}

    {!panel && <CustomCssField key={adv.customCss || ''} value={adv.customCss || ''} L={L} onCommit={(css) => patch({ customCss: css }, true)} />}

    {set > 0 && <button type="button" className="btn btn-ghost btn-sm bld-adv-reset" onClick={() => onChange(undefined, true)}>{L('Reset advanced style', 'بازنشانی استایل پیشرفته')}</button>}
    </>}
    </details>
  </>
}
