'use client'

import { useId, useState } from 'react'
import { readWidth } from './preview-width'
import { readLayout, type ColumnLayout } from '@/modules/site/domain/builder-layout'
import { GRID_BREAKPOINT_DEFAULTS, GRID_BREAKPOINT_LIMITS, gridBreakpoints, type GridBreakpoints } from '@/modules/site/domain/grid-breakpoints'

type L = (en: string, fa: string) => string
type Scope = 'grid' | 'motion' | 'style' | 'kit'
const marker = (scope: Scope, name: string, value = '') => ({ [`data-${scope}-${name}`]: value })

type Limit = 'mobile' | 'tablet'
type Limits = Record<Limit, string>

function equal(left: GridBreakpoints, right: GridBreakpoints) {
  return left.basis === right.basis && left.mobile === right.mobile && left.tablet === right.tablet
}

function LimitField({ field, strings, invalid, onInput, onApply, hint, L, scope }: {
  field: Limit
  strings: Limits
  invalid: boolean
  onInput: (field: Limit, value: string) => void
  onApply: () => void
  hint: string
  L: L
  scope: Scope
}) {
  const locale = L('en-US', 'fa-IR')
  const { min, max } = GRID_BREAKPOINT_LIMITS[field]
  const range = [min, max].map(value => value.toLocaleString(locale, { useGrouping: false })).join('–')
  return <label className="bld-field">
    <span>{field === 'mobile' ? L('Mobile up to (px)', 'موبایل تا عرض (پیکسل)') : L('Tablet up to (px)', 'تبلت تا عرض (پیکسل)')}</span>
    <input className="input num" type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={12}
      value={strings[field]} {...marker(scope, 'limit', field)}
      aria-invalid={invalid || undefined} aria-describedby={hint}
      onChange={event => onInput(field, event.currentTarget.value)}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        onApply()
      }} />
    <small className="muted"><bdi>{range}</bdi></small>
  </label>
}

export default function GridBreakpointFields({ layout, L, change }: {
  layout: ColumnLayout
  L: L
  change: (layout: ColumnLayout) => void
}) {
  const current = layout.breakpoints ?? GRID_BREAKPOINT_DEFAULTS
  return <BreakpointEditor current={current} L={L} change={breakpoints => change(readLayout({ ...layout, breakpoints }))} />
}

export function BreakpointEditor({ current, L, change, scope = 'grid', batch, disabled = false }: {
  current: GridBreakpoints
  L: L
  change: (breakpoints?: GridBreakpoints) => void
  scope?: Scope
  batch?: 'mixed' | 'uniform'
  disabled?: boolean
}) {
  const initial = { baseline: current, basis: current.basis, strings: { mobile: String(current.mobile), tablet: String(current.tablet) }, attempted: false }
  const [state, setState] = useState(initial)
  const sameSource = equal(state.baseline, current)
  if (!sameSource) setState(initial)
  const { basis, strings, attempted } = sameSource ? state : initial
  const hint = useId()
  const error = useId()
  const next = { basis, mobile: readWidth(strings.mobile), tablet: readWidth(strings.tablet) }
  const invalid = (field: Limit) => {
    const { min, max } = GRID_BREAKPOINT_LIMITS[field]
    return !Number.isInteger(next[field]) || next[field] < min || next[field] > max
  }
  const rangeError = invalid('mobile') || invalid('tablet')
  const orderError = !rangeError && next.tablet <= next.mobile
  const dirty = batch === 'mixed' || basis !== current.basis || strings.mobile !== initial.strings.mobile || strings.tablet !== initial.strings.tablet
  const reset = () => {
    setState(initial)
    if (batch === 'mixed' || !equal(current, GRID_BREAKPOINT_DEFAULTS)) change()
  }
  const apply = () => {
    if (rangeError || orderError) {
      setState(previous => ({ ...previous, attempted: true }))
      return
    }
    setState(initial)
    if (batch === 'mixed' || !equal(current, next)) change(gridBreakpoints(next))
  }
  const onInput = (field: Limit, value: string) => setState(previous => ({
    ...previous, strings: { ...previous.strings, [field]: value },
  }))

  const legend = scope === 'kit' ? L('Shared style breakpoints', 'نقطه‌های شکست مشترک استایل')
    : scope === 'grid' ? L('Responsive grid breakpoints', 'نقطه‌های شکست شبکه')
    : L('Viewport width', 'عرض صفحهٔ نمایش')
  return <fieldset className="bld-grid-breakpoints" data-grid-breakpoints={scope === 'grid' ? '' : undefined}
    data-kit-breakpoints={scope === 'kit' ? '' : undefined} disabled={disabled}>
    <legend>{legend}</legend>
    {scope === 'grid' && <label className="bld-field">
      <span>{L('Measure width of', 'مبنای اندازه‌گیری عرض')}</span>
      <select className="select" data-grid-basis="" value={basis} aria-describedby={hint}
        onChange={event => {
          const basis = event.currentTarget.value === 'container' ? 'container' : 'viewport'
          setState(previous => ({ ...previous, basis }))
        }}>
        <option value="viewport">{L('Viewport', 'صفحهٔ نمایش')}</option>
        <option value="container">{L('Grid container', 'ظرف شبکه')}</option>
      </select>
    </label>}
    <div className="bld-grid-limit-fields">
      {(['mobile', 'tablet'] as const).map(field => {
        const failed = attempted && (invalid(field) || orderError)
        return <LimitField key={field} field={field} strings={strings} invalid={failed} scope={scope}
          hint={failed ? hint + ' ' + error : hint} onInput={onInput} onApply={apply} L={L} />
      })}
    </div>
    <p id={hint} className="muted">{batch ? L(
      'Apply or reset only the style breakpoints of all selected blocks. Each keeps its styling and effects.',
      'اعمال و بازنشانی فقط نقطه‌های شکست استایل بلوک‌های انتخاب‌شده را تغییر می‌دهد. استایل و جلوه‌های هر بلوک حفظ می‌شوند.',
    ) : scope === 'kit' ? L(
      'Only layers set to follow the kit use these widths. Apply the widths, then save the kit.',
      'این عرض‌ها فقط روی لایه‌هایی اعمال می‌شوند که از کیت پیروی می‌کنند. ابتدا عرض‌ها را اعمال و سپس کیت را ذخیره کنید.',
    ) : scope === 'style' ? L(
      'These widths control spacing, type, size, order and sticky settings on this layer. Visibility, grids and effects keep their own limits.',
      'این عرض‌ها برای فاصله، متن، اندازه، ترتیب و حالت چسبان همین لایه‌اند. نمایش لایه، شبکه و جلوه‌ها محدودهٔ جدا دارند.',
    ) : scope === 'motion' ? L(
      'Only this layer’s effects use these widths. Above the tablet limit, desktop settings apply.',
      'این حدها فقط روی جلوه‌های همین لایه اثر می‌گذارند. بالاتر از حد تبلت، تنظیمات دسکتاپ اعمال می‌شوند.',
    ) : L(
      'The width above the tablet limit uses desktop tracks. A preview device can be wider than the grid it contains.',
      'عرض بیشتر از حد تبلت، ستون‌های دسکتاپ را نشان می‌دهد. عرض دستگاه در پیش‌نمایش ممکن است از عرض شبکهٔ داخل آن بیشتر باشد.',
    )}</p>
    {batch && <p role="status">{batch === 'mixed'
      ? L('Different widths. The fields show the first selected block in page order.', 'عرض‌ها متفاوت‌اند. مقدار اولین بلوک انتخاب‌شده به ترتیب صفحه را می‌بینید.')
      : L('Selected blocks share these widths.', 'عرض‌های بلوک‌های انتخاب‌شده یکسان است.')}</p>}
    {attempted && rangeError && <p id={error} role="alert" {...marker(scope, 'limit-error')}>
      {L('Enter whole numbers within the ranges shown below each field.', 'در بازهٔ مشخص‌شدهٔ هر فیلد یک عدد صحیح وارد کنید.')}
    </p>}
    {attempted && orderError && <p id={error} role="alert" {...marker(scope, 'limit-error')}>
      {L('The tablet limit must be greater than the mobile limit.', 'حد عرض تبلت باید از حد عرض موبایل بیشتر باشد.')}
    </p>}
    <div className="bld-grid-breakpoint-actions">
      <button type="button" className="btn btn-primary btn-sm" {...marker(scope, 'breakpoint-apply')} onClick={apply}
        disabled={!dirty}>{L('Apply breakpoints', 'اعمال نقطه‌های شکست')}</button>
      <button type="button" className="btn btn-ghost btn-sm" {...marker(scope, 'reset')} onClick={reset}
        disabled={!dirty && equal(current, GRID_BREAKPOINT_DEFAULTS)}>{L('Reset to defaults', 'بازگشت به پیش‌فرض')}</button>
    </div>
  </fieldset>
}
