'use client'

import { useId, useState } from 'react'
import { EASINGS, LOOP_MS, hasScrollMotion, motionEffects, type MotionTiming as Timing } from '@/modules/site/domain/builder-motion'
import type { BuilderSection } from '@/modules/site/domain/builder'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import MotionDevices from './MotionDevices'
import { GRID_BREAKPOINT_DEFAULTS } from '@/modules/site/domain/grid-breakpoints'
import { BreakpointEditor } from './GridBreakpointFields'
import { sectionName } from './motion-section-name'
import './motion-timing.css'

type L = (en: string, fa: string) => string
type Change = (change: Partial<Timing>, history?: boolean) => void
type TimingFields = { timing: Timing; change: Change; L: L }
type Range = 'entry' | 'exit' | 'depth'
type Device = NonNullable<Timing['disabled']>[number]
export type MotionContext = { sectionId: string; sections: BuilderSection[] }

type NumericProps = {
  field: string
  label: string
  unit?: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}

/** Keep partial input local while typing. The document only sees valid, whole numbers. */
function TimingNumber({ field, label, unit, min, max, value, onChange }: NumericProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (raw: string) => {
    setDraft(null)
    if (!raw || !Number.isFinite(Number(raw))) return
    const next = Math.min(max, Math.max(min, Math.round(Number(raw))))
    if (next !== value) onChange(next)
  }
  return <label className="bld-motion-number">
    <span>{label}{unit && <> <bdi dir="ltr">({unit})</bdi></>}</span>
    <input className="input num" type="number" dir="ltr" inputMode="numeric" data-motion-field={field}
      value={draft ?? value} min={min} max={max} step={1}
      onChange={event => {
        const raw = event.currentTarget.value
        setDraft(raw)
        const next = event.currentTarget.valueAsNumber
        if (Number.isInteger(next) && next >= min && next <= max && next !== value) onChange(next)
      }}
      onBlur={event => commit(event.currentTarget.value)}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }} />
  </label>
}

function ScrollWindow({ range, label, timing, change, L }: TimingFields & { range: Range; label: string }) {
  const [start, end] = timing[range] ?? [0, range === 'entry' ? 45 : 100]
  return <fieldset className="bld-motion-range">
    <legend>{label}</legend>
    <div className="bld-motion-pair">
      <TimingNumber field={`${range}-start`} label={L('Start', 'شروع')} unit="%" min={0} max={end - 1} value={start}
        onChange={next => change({ [range]: [next, end] })} />
      <TimingNumber field={`${range}-end`} label={L('End', 'پایان')} unit="%" min={start + 1} max={100} value={end}
        onChange={next => change({ [range]: [start, next] })} />
    </div>
    <span className="bld-motion-line" dir="ltr" aria-hidden="true">
      <i style={{ insetInlineStart: `${start}%`, inlineSize: `${end - start}%` }} />
    </span>
  </fieldset>
}

function EntranceTiming({ timing, change, L }: TimingFields) {
  const load = timing.trigger === 'load'
  return <div className="bld-motion-stack">
    <label className="bld-field">
      <span>{L('Start entrance', 'شروع حرکت ورودی')}</span>
      <select className="select" data-motion-field="trigger" value={timing.trigger ?? 'view'}
        onChange={event => change({ trigger: event.currentTarget.value === 'load' ? 'load' : 'view' }, true)}>
        <option value="view">{L('When entering the viewport', 'هنگام ورود به محدودهٔ دید')}</option>
        <option value="load">{L('On page load', 'هنگام بارگیری صفحه')}</option>
      </select>
    </label>
    {load ? <div className="bld-motion-pair">
      <TimingNumber field="duration" label={L('Duration', 'مدت ورود')} unit="ms" min={100} max={3000} value={timing.duration ?? 600}
        onChange={duration => change({ duration })} />
      <TimingNumber field="delay" label={L('Delay', 'تأخیر')} unit="ms" min={0} max={3000} value={timing.delay ?? 0}
        onChange={delay => change({ delay })} />
    </div> : <ScrollWindow range="entry" label={L('Entry range', 'بازهٔ ورود')} timing={timing} change={change} L={L} />}
  </div>
}

function LoopTiming({ loop, timing, change, L }: TimingFields & { loop: NonNullable<AdvancedStyle['loop']> }) {
  return <fieldset className="bld-motion-stack">
    <legend>{L('Continuous motion', 'حرکت پیوسته')}</legend>
    <TimingNumber field="loopDuration" label={L('Time per cycle', 'مدت هر دور')} unit="ms"
      min={500} max={30000} value={timing.loopDuration ?? LOOP_MS[loop]} onChange={loopDuration => change({ loopDuration })} />
    <label className="bld-motion-check">
      <input type="checkbox" data-motion-field="infinite" checked={timing.iterations === undefined}
        onChange={event => change({ iterations: event.currentTarget.checked ? undefined : 1 }, true)} />
      <span>{L('Repeat continuously', 'تکرار نامحدود')}</span>
    </label>
    {timing.iterations !== undefined && <TimingNumber field="iterations" label={L('Number of cycles', 'تعداد دورها')}
      min={1} max={20} value={timing.iterations} onChange={iterations => change({ iterations })} />}
  </fieldset>
}

function MotionBreakpoints({ timing, change, L }: TimingFields) {
  const current = { ...GRID_BREAKPOINT_DEFAULTS, ...timing.breakpoints }
  const format = (value: number) => value.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  return <details className="bld-motion-breakpoints bld-width-limits" data-motion-breakpoints="">
    <summary>{L('Effect breakpoints', 'نقطه‌های شکست جلوه‌ها')}
      {timing.breakpoints && <small dir="ltr">{format(current.mobile)} / {format(current.tablet)} px</small>}
    </summary>
    <BreakpointEditor current={current} L={L} scope="motion" change={next => change({
      breakpoints: next && { mobile: next.mobile, tablet: next.tablet },
    }, true)} />
  </details>
}

function DeviceTargets({ timing, change, L }: TimingFields) {
  const devices = [
    { id: 'desktop', name: L('Desktop', 'دسکتاپ') },
    { id: 'tablet', name: L('Tablet', 'تبلت') },
    { id: 'mobile', name: L('Mobile', 'موبایل') },
  ] as const
  const off = new Set(timing.disabled || [])
  const toggle = (id: Device, enabled: boolean) => {
    const disabled = devices.map(device => device.id).filter(device => device === id ? !enabled : off.has(device))
    change({ disabled: disabled.length ? disabled : undefined }, true)
  }
  return <fieldset className="bld-motion-targets">
    <legend>{timing.breakpoints ? L('Run effects at these widths', 'اجرای جلوه‌ها در این بازه‌های عرض') : L('Run effects on', 'اجرای جلوه‌ها در')}</legend>
    <div>{devices.map(({ id, name }) => <label key={id} className="bld-motion-check">
      <input type="checkbox" data-motion-field={`disabled-${id}`} checked={!off.has(id)}
        onChange={event => toggle(id, event.currentTarget.checked)} />
      <span>{name}</span>
    </label>)}</div>
    {off.size === devices.length && <small role="status">{L('Motion is off at every width.', 'حرکت در همهٔ اندازه‌ها خاموش است.')}</small>}
  </fieldset>
}

function ScrollSource({ timing, change, L, context }: TimingFields & { context?: MotionContext }) {
  const hint = useId()
  const warning = useId()
  const source = timing.timeline === 'linked' ? timing.sourceSection : undefined
  const choices = context?.sections.flatMap((section, index) => section.id === context.sectionId
    ? []
    : [{ id: section.id, name: sectionName(section, index + 1, L) }]) ?? []
  const missing = timing.timeline === 'linked' && !choices.some(item => item.id === source)
  const value = timing.timeline === 'linked' ? 'linked:' + (source ?? '') : timing.timeline ?? 'layer'

  const choose = (value: string) => {
    const target = choices.find(item => value === 'linked:' + item.id)
    const timeline = target ? 'linked' : value === 'section' ? 'section' : undefined
    change({ timeline, sourceSection: target?.id }, true)
  }

  return <div className="bld-field">
    <label className="bld-field">
      <span>{L('Scroll progress', 'مبنای پیشرفت حرکت')}</span>
      <select className="select" data-motion-field="timeline" value={value} aria-describedby={missing ? hint + ' ' + warning : hint}
        onChange={event => choose(event.currentTarget.value)}>
        <option value="layer">{L('This layer', 'همین لایه')}</option>
        <option value="section">{L('Shared section', 'بخش مشترک')}</option>
        {missing && <option value={value} disabled>{L('Unavailable linked section', 'بخش متصل در دسترس نیست')}</option>}
        {choices.length > 0 && <optgroup label={L('Other sections on this page', 'بخش‌های دیگر این صفحه')}>
          {choices.map(item => <option key={item.id} value={'linked:' + item.id}>{item.name}</option>)}
        </optgroup>}
      </select>
    </label>
    <small className="bld-motion-note" id={hint}>
      {choices.length || missing
        ? L('Layers can follow the same section and keep their own scroll ranges. If a linked section is hidden or missing, this layer’s effects follow its own scroll progress.',
          'لایه‌ها می‌توانند از پیمایش یک بخش پیروی کنند و بازهٔ خود را داشته باشند. اگر بخش متصل پنهان باشد یا در دسترس نباشد، حرکت بر اساس همین لایه انجام می‌شود.')
        : L('Choose the same section on several layers to sync their scroll effects. Each keeps its own range.',
          'برای هماهنگی حرکت چند لایه در یک بخش، روی هرکدام «بخش مشترک» را انتخاب کنید. بازهٔ هر لایه مستقل می‌ماند.')}
    </small>
    {missing && <small id={warning} data-motion-source-missing="" role="status">
      {L('Select an available source to replace the saved link.', 'برای جایگزینی اتصال ذخیره‌شده، یک منبع در دسترس انتخاب کنید.')}
    </small>}
  </div>
}

function MotionCurve({ timing, change, L }: TimingFields) {
  const labels = {
    linear: L('Constant speed', 'سرعت ثابت'),
    ease: L('Gentle', 'ملایم'),
    'ease-in': L('Slow start', 'شروع آهسته'),
    'ease-out': L('Slow finish', 'پایان آهسته'),
    'ease-in-out': L('Slow start and finish', 'شروع و پایان آهسته'),
  }
  return <label className="bld-field">
    <span>{L('Easing', 'آهنگ حرکت')}</span>
    <select className="select" data-motion-field="easing" value={timing.easing ?? ''}
      onChange={event => change({ easing: EASINGS.find(key => key === event.currentTarget.value) }, true)}>
      <option value="">{L('Default for each effect', 'پیش‌فرض هر جلوه')}</option>
      {EASINGS.map(value => <option key={value} value={value}>{labels[value]}</option>)}
    </select>
  </label>
}

function ParallaxTiming(fields: TimingFields) {
  const { timing, change, L } = fields
  return <>
    <label className="bld-field">
      <span>{L('Parallax direction', 'جهت پارالاکس')}</span>
      <select className="select" data-motion-field="axis" value={timing.axis ?? 'y'}
        onChange={event => change({ axis: event.currentTarget.value === 'x' ? 'x' : 'y' }, true)}>
        <option value="y">{L('Vertical', 'عمودی')}</option>
        <option value="x">{L('Horizontal', 'افقی')}</option>
      </select>
    </label>
    <ScrollWindow {...fields} range="depth" label={L('Parallax range', 'بازهٔ پارالاکس')} />
  </>
}

export default function MotionTiming({ style, onChange, L, context }: {
  style: AdvancedStyle
  onChange: (next: Timing | undefined, history: boolean) => void
  L: L
  context?: MotionContext
}) {
  const title = useId()
  const effects = motionEffects(style)
  if (!effects.length) return null
  const timing = style.timing ?? {}
  const change: Change = (values, history = false) => onChange({ ...timing, ...values }, history)
  const fields = { timing, change, L }
  return <section className="bld-motion-timing" aria-labelledby={title} data-motion-timing="">
    <h4 id={title}>{L('Motion timing', 'زمان‌بندی حرکت')}</h4>
    {style.motion && <EntranceTiming {...fields} />}
    {hasScrollMotion(style, timing.trigger) && <ScrollSource {...fields} context={context} />}
    {style.scrollFx && <ScrollWindow {...fields} range="exit" label={L('Exit range', 'بازهٔ خروج')} />}
    {!!style.parallax && <ParallaxTiming {...fields} />}
    {style.loop && <LoopTiming {...fields} loop={style.loop} />}
    {(style.motionPath || style.motion || style.scrollFx || !!style.parallax || style.loop) && <MotionCurve {...fields} />}
    {style.hover && <TimingNumber field="hoverDuration" label={L('Hover transition', 'زمان تغییر با عبور نشانگر')} unit="ms"
      min={0} max={1200} value={timing.hoverDuration ?? 250} onChange={hoverDuration => change({ hoverDuration })} />}
    <MotionBreakpoints {...fields} />
    <DeviceTargets {...fields} />
    <MotionDevices {...fields} effects={effects} />
    <small className="bld-motion-note">
      {L('Reduced motion is respected. Scroll effects depend on browser support. Pointer effects need a mouse.',
        'تنظیم «کاهش حرکت» رعایت می‌شود. جلوه‌های پیمایش به پشتیبانی مرورگر و جلوه‌های نشانگر به ماوس نیاز دارند.')}
      {[style.sticky, style.stickyT, style.stickyM].some(edge => edge === 'top' || edge === 'bottom')
        && L(' Sticky positioning remains active on its configured devices.', ' چسبندگی به لبه در دستگاه‌هایی که فعال است ادامه دارد.')}
    </small>
    <button type="button" className="btn btn-ghost btn-sm" data-motion-field="reset" disabled={!style.timing}
      onClick={() => onChange(undefined, true)}>{L('Reset motion timing', 'بازنشانی زمان‌بندی حرکت')}</button>
  </section>
}
