'use client'

import { useCallback, useContext, useId, useRef, useState, type FormEvent } from 'react'
import {
  STYLE_RANGE_ALIGNS, STYLE_RANGE_BOX_LIMITS, STYLE_RANGE_LIMIT, STYLE_RANGE_MAX, STYLE_RANGE_MIN,
  STYLE_RANGE_NUMBER_LIMITS, styleRangesOverlap, validateStyleRange, type StyleRange,
} from '@/modules/site/domain/builder-style-ranges'
import { GridPreviewContext } from './grid-preview'
import IntervalPicker from './IntervalPicker'
import { readWidth } from './preview-width'
import './style-ranges.css'

type L = (en: string, fa: string) => string
type Format = (number: number) => string
type NumberKey = keyof typeof STYLE_RANGE_NUMBER_LIMITS
type BoxKey = keyof typeof STYLE_RANGE_BOX_LIMITS
type Limits = readonly [number, number]
type Problem = { text: string; fields: string[] }
const sides = ['t', 'r', 'b', 'l'] as const
const viewportLimits = [STYLE_RANGE_MIN, STYLE_RANGE_MAX] as const
const numberKeys = Object.keys(STYLE_RANGE_NUMBER_LIMITS) as NumberKey[]
const boxKeys = Object.keys(STYLE_RANGE_BOX_LIMITS) as BoxKey[]

function NumberField({ name, label, value, limits: [min, max], mandatory, problem, errorId, L, format, inputRef }: {
  name: string; label: string; value?: number; limits: Limits; mandatory?: boolean
  problem?: Problem; errorId: string; L: L; format: Format; inputRef?: (input: HTMLInputElement | null) => void
}) {
  const hintId = useId()
  const invalid = problem?.fields.includes(name)
  return <label className="bld-field">
    <span>{label}</span>
    <input className="input num" type="text" dir="ltr" autoComplete="off" maxLength={12}
      inputMode={min < 0 ? 'text' : 'numeric'} ref={inputRef} required={mandatory}
      data-style-range-field={name} name={name} defaultValue={value}
      placeholder={mandatory ? undefined : L('Inherit', 'ارث‌بری')}
      aria-invalid={invalid || undefined} aria-describedby={invalid ? `${hintId} ${errorId}` : hintId} />
    <small className="muted" id={hintId}><bdi dir="ltr">{format(min)}…{format(max)}</bdi></small>
  </label>
}

function RangeEditor({ original, otherRanges, container, L, format, onSave, onCancel }: {
  original?: StyleRange; otherRanges: StyleRange[]; container: boolean; L: L; format: Format
  onSave: (next: StyleRange) => void; onCancel: () => void
}) {
  const [problem, setProblem] = useState<Problem>()
  const errorId = useId()
  const titleId = useId()
  const focusStart = useCallback((input: HTMLInputElement | null) => input?.focus(), [])
  const fields = container ? numberKeys : numberKeys.filter(key => key !== 'gap')
  const numbers: Record<NumberKey, string> = {
    fontSize: L('Font size (px)', 'اندازهٔ قلم (پیکسل)'),
    width: L('Maximum width (%)', 'حداکثر عرض (درصد)'),
    minHeight: L('Minimum height (px)', 'حداقل ارتفاع (پیکسل)'),
    order: L('Order in flex layouts', 'ترتیب در چیدمان منعطف'),
    gap: L('Gap (px)', 'فاصلهٔ عناصر (پیکسل)'),
  }
  const boxes = { padding: L('Padding (px)', 'فاصلهٔ درونی (پیکسل)'), margin: L('Margin (px)', 'فاصلهٔ بیرونی (پیکسل)') }
  const edges = { t: L('Top', 'بالا'), r: L('Start', 'ابتدا'), b: L('Bottom', 'پایین'), l: L('End', 'انتها') }
  const aligns = { start: L('Start', 'ابتدا'), center: L('Centre', 'وسط'), end: L('End', 'انتها') }
  const minLabel = L('Minimum width (px)', 'کمترین عرض (پیکسل)')
  const maxLabel = L('Maximum width (px)', 'بیشترین عرض (پیکسل)')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const invalid: string[] = []
    const read = (name: string, [min, max]: Limits, mandatory = false) => {
      const raw = String(data.get(name) ?? '').trim()
      if (!raw && !mandatory) return undefined
      const value = /^[-−]/.test(raw) ? -readWidth(raw.slice(1)) : readWidth(raw)
      if (!Number.isInteger(value) || value < min || value > max) invalid.push(name)
      return value
    }
    const fail = (text: string, fields: string[]) => {
      setProblem({ text, fields })
      if (fields.length) (form.elements.namedItem(fields[0]) as HTMLInputElement | null)?.focus()
    }
    const min = read('min', viewportLimits, true) ?? NaN
    const max = read('max', viewportLimits, true) ?? NaN
    const align = data.get('align') || undefined
    const draft = { min, max, align, gap: container ? undefined : original?.gap,
      ...Object.fromEntries(fields.map(key => [key, read(key, STYLE_RANGE_NUMBER_LIMITS[key])])),
      ...Object.fromEntries(boxKeys.map(key => {
        const values = sides.map(side => read(`${key}-${side}`, STYLE_RANGE_BOX_LIMITS[key]))
        return [key, values.every(value => value === undefined) ? undefined
          : Object.fromEntries(sides.map((side, index) => [side, values[index] ?? 0]))]
      })),
    }
    if (invalid.length) {
      return fail(L('Enter a whole number within the limits shown below each highlighted field.',
        'در محدودهٔ نوشته‌شده زیر هر فیلد مشخص‌شده، یک عدد صحیح وارد کنید.'), invalid)
    }
    if (min > max) {
      return fail(L('Minimum width must be at most the maximum width.', 'کمترین عرض باید برابر یا کمتر از بیشترین عرض باشد.'), ['min', 'max'])
    }
    const range = validateStyleRange(draft)
    if (!range) return fail(L('Choose at least one style value.', 'دست‌کم یک مقدار استایل تنظیم کنید.'), [])
    const conflict = otherRanges.find(other => styleRangesOverlap(other, range))
    if (conflict) {
      const widths = `${format(conflict.min)}–${format(conflict.max)}`
      return fail(L(`This range overlaps ${widths} px. Choose widths outside that range.`,
        `این بازه با بازهٔ ${widths} پیکسل هم‌پوشانی دارد. عرض‌هایی بیرون از آن انتخاب کنید.`), ['min', 'max'])
    }
    onSave(range)
  }

  return <form className="bld-style-range-form" aria-labelledby={titleId} noValidate onSubmit={submit}
    onChange={() => { if (problem) setProblem(undefined) }}>
    <strong id={titleId}>{original ? L('Edit range', 'ویرایش بازه') : L('New range', 'بازهٔ تازه')}</strong>
    {problem && <p id={errorId} role="alert" data-style-range-error="">{problem.text}</p>}
    <div className="bld-style-range-fields">
      <NumberField name="min" label={minLabel} value={original?.min} limits={viewportLimits} mandatory
        problem={problem} errorId={errorId} inputRef={focusStart} L={L} format={format} />
      <NumberField name="max" label={maxLabel} value={original?.max} limits={viewportLimits} mandatory
        problem={problem} errorId={errorId} L={L} format={format} />
    </div>
    <IntervalPicker L={L} format={format} onApplied={() => setProblem(undefined)} />
    <p className="muted">{L('The range includes both widths. Empty style fields inherit.', 'هر دو عرض در بازه هستند. فیلدهای خالی استایل، مقدار قبلی را به ارث می‌برند.')}</p>
    <div className="bld-style-range-fields">
      {fields.map(key => <NumberField key={key} name={key} label={numbers[key]} value={original?.[key]}
        limits={STYLE_RANGE_NUMBER_LIMITS[key]} problem={problem} errorId={errorId} L={L} format={format} />)}
      <label className="bld-field"><span>{L('Text alignment', 'تراز متن')}</span>
        <select className="select" data-style-range-field="align" name="align" defaultValue={original?.align ?? ''}>
          <option value="">{L('Inherit', 'ارث‌بری')}</option>
          {STYLE_RANGE_ALIGNS.map(align => <option key={align} value={align}>{aligns[align]}</option>)}
        </select>
      </label>
    </div>
    <p className="muted">{L('When you set any side of padding or margin, the other empty sides become zero.', 'با تنظیم یک سمت از فاصلهٔ درونی یا بیرونی، مقدار سمت‌های خالی صفر می‌شود.')}</p>
    {boxKeys.map(key => <fieldset key={key} className="bld-style-range-box">
      <legend>{boxes[key]}</legend>
      <div className="bld-style-range-fields">
        {sides.map(side => <NumberField key={side} name={`${key}-${side}`} label={edges[side]} value={original?.[key]?.[side]}
          limits={STYLE_RANGE_BOX_LIMITS[key]} problem={problem} errorId={errorId} L={L} format={format} />)}
      </div>
    </fieldset>)}
    <div className="bld-style-range-actions">
      <button type="submit" className="btn btn-primary btn-sm" data-style-range-apply="">{L('Apply range', 'اعمال بازه')}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>{L('Cancel', 'انصراف')}</button>
    </div>
  </form>
}

export default function StyleRanges({ value, container, L, change, batchCount }: {
  batchCount?: string
  value?: StyleRange[]; container: boolean; L: L; change: (next?: StyleRange[]) => void
}) {
  const preview = useContext(GridPreviewContext)
  const summary = useRef<HTMLElement>(null)
  const [editing, setEditing] = useState<{ index: number; source: string }>()
  const ranges = value ?? []
  const source = JSON.stringify(ranges)
  // Undo or a different recorded style invalidates an open draft.
  if (editing && editing.source !== source) setEditing(undefined)
  const open = editing?.source === source ? editing.index : undefined
  const locale = L('en-US', 'fa-IR')
  const format = (number: number) => number.toLocaleString(locale, { useGrouping: false })
  const room = ranges.length < STYLE_RANGE_LIMIT

  function finish() {
    setEditing(undefined)
    summary.current?.focus()
  }

  return <details className="bld-width-limits bld-style-ranges" data-style-ranges="">
    <summary ref={summary}>{L('Custom responsive ranges', 'بازه‌های واکنش‌گرای سفارشی')}</summary>
    <p className="muted">{batchCount
      ? L(`Apply each range edit to all ${batchCount} selected blocks.`, `هر تغییر بازه روی هر ${batchCount} بلوک انتخاب‌شده اعمال می‌شود.`)
      : L('Override selected styles on this layer for a range of viewport widths.', 'استایل‌های انتخاب‌شدهٔ این لایه را در یک بازهٔ عرض صفحه تغییر دهید.')}</p>
    {room ? <button type="button" className="btn btn-ghost btn-sm" data-style-range-add="" disabled={open !== undefined}
      onClick={() => setEditing({ index: -1, source })}>{L('Add range', 'افزودن بازه')}</button>
      : <p className="muted">{L('This layer has four ranges.', 'این لایه چهار بازه دارد.')}</p>}
    {open !== undefined && <RangeEditor key={open} original={ranges[open]} otherRanges={ranges.filter((_, index) => index !== open)}
      container={container} L={L} format={format} onCancel={finish} onSave={next => {
        const updated = [...ranges.filter((_, index) => index !== open), next].sort((left, right) => left.min - right.min)
        finish()
        if (JSON.stringify(updated) !== source) change(updated)
      }} />}
    {ranges.length > 0 && <ul className="bld-style-range-list" role="list">
      {ranges.map(({ min, max }, index) => {
        const widthLabel = min === max ? format(min) : `${format(min)}–${format(max)}`
        const widths = [...new Set([min - 1, min, min + 1, max - 1, max, max + 1])].sort((left, right) => left - right)
        return <li key={`${min}-${max}`} data-style-range={`${min}-${max}`}>
          <strong><bdi dir="ltr">{widthLabel} px</bdi></strong>
          <div className="bld-style-range-actions">
            <button type="button" className="btn btn-ghost btn-sm" data-style-range-edit="" disabled={open !== undefined}
              aria-label={L(`Edit range ${widthLabel} px`, `ویرایش بازهٔ ${widthLabel} پیکسل`)}
              onClick={() => setEditing({ index, source })}>{L('Edit', 'ویرایش')}</button>
            <button type="button" className="btn btn-ghost btn-sm" data-style-range-remove="" disabled={open !== undefined}
              aria-label={L(`Remove range ${widthLabel} px`, `حذف بازهٔ ${widthLabel} پیکسل`)} onClick={() => {
                const next = ranges.filter((_, item) => item !== index)
                finish()
                change(next.length ? next : undefined)
              }}>{L('Remove', 'حذف')}</button>
          </div>
          {preview && <div className="bld-style-bands">
            <span>{L('Preview width', 'عرض پیش‌نمایش')}</span>
            <div role="group" aria-label={L(`Preview widths around ${widthLabel} px`, `پیش‌نمایش عرض‌های اطراف ${widthLabel} پیکسل`)}>
              {widths.map(width => <button type="button" key={width} className="btn btn-ghost btn-sm"
                data-style-range-preview={width} aria-pressed={preview.viewportWidth === width}
                onClick={() => preview.setViewportWidth(width)}><bdi dir="ltr">{format(width)} px</bdi></button>)}
            </div>
          </div>}
        </li>
      })}
    </ul>}
  </details>
}
