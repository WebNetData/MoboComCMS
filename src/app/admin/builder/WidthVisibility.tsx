'use client'

import { useCallback, useContext, useId, useRef, useState, type FormEvent } from 'react'
import {
  STYLE_RANGE_LIMIT, STYLE_RANGE_MAX, STYLE_RANGE_MIN, styleRangesOverlap,
  validateWidthVisibility, type WidthVisibility as Rule,
} from '@/modules/site/domain/builder-style-ranges'
import { GridPreviewContext, type TrackPreview } from './grid-preview'
import IntervalPicker from './IntervalPicker'
import { readWidth } from './preview-width'
import './style-ranges.css'

type L = (en: string, fa: string) => string
type Range = Rule['ranges'][number]
type Format = (value: number) => string
type Boundary = 'min' | 'max'
type Problem = { text: string; fields: Boundary[] }

const boundaries = ['min', 'max'] as const

function rangeLabel({ min, max }: Range, format: Format) {
  return min === max ? format(min) : format(min) + '–' + format(max)
}

function RangeForm({ mode, original, others, onSave, onCancel, L, format }: {
  mode: Rule['mode']
  original?: Range
  others: Range[]
  onSave: (value: Rule) => void
  onCancel: () => void
  L: L
  format: Format
}) {
  const titleId = useId()
  const limitsId = useId()
  const errorId = useId()
  const [problem, setProblem] = useState<Problem>()
  const focusMin = useCallback((input: HTMLInputElement | null) => input?.focus(), [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    const form = event.currentTarget
    const data = new FormData(form)
    const read = (name: Boundary) => readWidth(String(data.get(name) ?? ''))
    const proposed = { min: read('min'), max: read('max') }
    const fail = (text: string, fields: Boundary[]) => {
      setProblem({ text, fields })
      if (fields.length) (form.elements.namedItem(fields[0]) as HTMLInputElement | null)?.focus()
    }
    const invalid = boundaries.filter(name => !Number.isInteger(proposed[name]) ||
      proposed[name] < STYLE_RANGE_MIN || proposed[name] > STYLE_RANGE_MAX)
    if (invalid.length) return fail(L('Enter a whole number within the width limits.',
      'یک عدد صحیح در محدودهٔ مجاز عرض وارد کنید.'), invalid)
    if (proposed.min > proposed.max) return fail(L('Minimum width must be at most the maximum width.',
      'کمترین عرض باید برابر یا کمتر از بیشترین عرض باشد.'), ['min', 'max'])
    const conflict = others.find(range => styleRangesOverlap(range, proposed))
    if (conflict) {
      const width = rangeLabel(conflict, format)
      return fail(L(`This range overlaps ${width} px.`,
        `این بازه با بازهٔ ${width} پیکسل هم‌پوشانی دارد.`), ['min', 'max'])
    }
    const next = validateWidthVisibility({ mode, ranges: [...others, proposed] })
    if (!next) return fail(L('A layer can have up to four visibility ranges.',
      'برای هر لایه حداکثر چهار بازهٔ نمایش می‌توان تعریف کرد.'), [])
    onSave(next)
  }

  return <form className="bld-style-range-form" data-width-visibility-form=""
    aria-labelledby={titleId} noValidate onSubmit={submit}
    onChange={() => { if (problem) setProblem(undefined) }}>
    <strong id={titleId}>{original ? L('Edit range', 'ویرایش بازه') : L('New range', 'بازهٔ تازه')}</strong>
    <div className="bld-style-range-fields">
      {boundaries.map(name => {
        const invalid = problem?.fields.includes(name)
        return <label className="bld-field" key={name}>
          <span>{name === 'min' ? L('Minimum width (px)', 'کمترین عرض (پیکسل)')
            : L('Maximum width (px)', 'بیشترین عرض (پیکسل)')}</span>
          <input className="input" ref={name === 'min' ? focusMin : undefined} dir="ltr"
            type="text" inputMode="numeric" maxLength={12} autoComplete="off" required
            name={name} data-width-visibility-boundary={name}
            defaultValue={original?.[name] ?? ''} aria-invalid={invalid}
            aria-describedby={invalid ? limitsId + ' ' + errorId : limitsId} />
        </label>
      })}
    </div>
    <IntervalPicker L={L} format={format} onApplied={() => setProblem(undefined)} />
    <p id={limitsId} className="muted">{L(
      `Choose widths from ${format(STYLE_RANGE_MIN)} to ${format(STYLE_RANGE_MAX)} px. Both endpoints are included.`,
      `عرضی بین ${format(STYLE_RANGE_MIN)} تا ${format(STYLE_RANGE_MAX)} پیکسل انتخاب کنید. هر دو مرز در بازه هستند.`,
    )}</p>
    {problem && <p id={errorId} role="alert" data-style-range-error="" data-width-visibility-error="">{problem.text}</p>}
    <div className="bld-style-range-actions">
      <button type="submit" className="btn btn-primary btn-sm" data-width-visibility-save="">{L('Save range', 'ذخیرهٔ بازه')}</button>
      <button type="button" className="btn btn-ghost btn-sm" data-width-visibility-cancel="" onClick={onCancel}>{L('Cancel', 'انصراف')}</button>
    </div>
  </form>
}

function BoundaryPreview({ range, preview, L, format }: {
  range: Range; preview: TrackPreview; L: L; format: Format
}) {
  const { min, max } = range
  const widths = [...new Set([min - 1, min, min + 1, max - 1, max, max + 1])].sort((left, right) => left - right)
  const label = rangeLabel(range, format)
  return <div className="bld-style-bands">
    <span>{L('Preview width', 'عرض پیش‌نمایش')}</span>
    <div role="group" aria-label={L(`Preview widths around ${label} px`, `پیش‌نمایش عرض‌های اطراف ${label} پیکسل`)}>
      {widths.map(width => <button type="button" key={width} className="btn btn-ghost btn-sm"
        data-width-visibility-preview={width} aria-pressed={preview.viewportWidth === width}
        onClick={() => preview.setViewportWidth(width)}><bdi dir="ltr">{format(width)} px</bdi></button>)}
    </div>
  </div>
}

function previewStatus(preview: TrackPreview, value: Rule, L: L, format: Format) {
  const width = preview.viewportWidth
  const within = value.ranges.some(({ min, max }) => min <= width && width <= max)
  const hidden = value.mode === 'hide' ? within : !within
  return hidden
    ? L(`Hidden by this rule at ${format(width)} px.`, `این قانون در عرض ${format(width)} پیکسل لایه را پنهان می‌کند.`)
    : L(`This rule allows display at ${format(width)} px.`, `این قانون در عرض ${format(width)} پیکسل اجازهٔ نمایش می‌دهد.`)
}

export default function WidthVisibility({ value, onChange, L, batchCount }: {
  value?: Rule; onChange: (value?: Rule) => void; L: L; batchCount?: string
}) {
  const preview = useContext(GridPreviewContext)
  const summary = useRef<HTMLElement>(null)
  const [emptyMode, setEmptyMode] = useState<Rule['mode']>('hide')
  const [editor, setEditor] = useState<{ index: number; source: string }>()
  const source = JSON.stringify(value ?? null)
  const ranges = value?.ranges ?? []
  const mode = value?.mode ?? emptyMode
  // An external edit such as undo invalidates the uncommitted form.
  if (editor && editor.source !== source) setEditor(undefined)
  const open = editor?.source === source ? editor.index : undefined
  const locale = L('en-US', 'fa-IR')
  const format = (width: number) => width.toLocaleString(locale, { useGrouping: false })
  const finish = () => { setEditor(undefined); summary.current?.focus() }
  const remove = (index: number) => {
    const next = ranges.filter((_, i) => i !== index)
    if (!next.length) setEmptyMode('hide')
    finish()
    onChange(next.length ? { mode, ranges: next } : undefined)
  }

  return <details className="bld-width-limits bld-style-ranges" data-width-visibility="">
    <summary ref={summary}>{L('Visibility by width', 'نمایش بر اساس عرض')}</summary>
    {batchCount !== undefined && <p className="muted">{L(
      `Changes apply to all ${batchCount} selected blocks.`,
      `تغییرات روی هر ${batchCount} بلوک انتخاب‌شده اعمال می‌شوند.`,
    )}</p>}
    <p className="muted">{L(
      'Set up to four non-overlapping ranges. Device and audience rules still apply. Use the Structure tab to select a hidden layer.',
      'تا چهار بازهٔ بدون هم‌پوشانی تعریف کنید. قواعد دستگاه و مخاطب هم اعمال می‌شوند. برای انتخاب لایهٔ پنهان از زبانهٔ «ساختار» استفاده کنید.',
    )}</p>
    <div className="bld-style-range-fields">
      <label className="bld-field">
        <span>{L('Display rule', 'قاعدهٔ نمایش')}</span>
        <select className="select" data-width-visibility-mode="" value={mode} disabled={open !== undefined}
          onChange={event => {
            const next = event.currentTarget.value === 'only' ? 'only' : 'hide'
            setEmptyMode(next)
            if (value) onChange({ ...value, mode: next })
          }}>
          <option value="hide">{L('Hide within ranges', 'پنهان در بازه‌ها')}</option>
          <option value="only">{L('Show only within ranges', 'نمایش فقط در بازه‌ها')}</option>
        </select>
      </label>
    </div>
    {ranges.length > 0 && preview && <p className="muted" role="status" data-width-visibility-status="">
      {previewStatus(preview, { mode, ranges }, L, format)}
    </p>}
    <div className="bld-style-range-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-width-visibility-add=""
        disabled={open !== undefined || ranges.length >= STYLE_RANGE_LIMIT}
        onClick={() => setEditor({ index: -1, source })}>{L('Add range', 'افزودن بازه')}</button>
      {ranges.length > 0 && <button type="button" className="btn btn-ghost btn-sm" data-width-visibility-clear=""
        disabled={open !== undefined} onClick={() => {
          setEmptyMode('hide')
          finish()
          onChange(undefined)
        }}>{L('Clear all ranges', 'پاک کردن همهٔ بازه‌ها')}</button>}
    </div>
    {ranges.length >= STYLE_RANGE_LIMIT && <p className="muted">{L('This layer has four visibility ranges.', 'این لایه چهار بازهٔ نمایش دارد.')}</p>}
    {open !== undefined && <RangeForm key={open} mode={mode} original={ranges[open]}
      others={ranges.filter((_, index) => index !== open)} L={L} format={format} onCancel={finish}
      onSave={next => {
        finish()
        if (JSON.stringify(next) !== source) onChange(next)
      }} />}
    {ranges.length > 0 && <ul className="bld-style-range-list" role="list">
      {ranges.map((range, index) => {
        const label = rangeLabel(range, format)
        return <li key={range.min + ':' + range.max} data-width-visibility-range="">
          <strong><bdi dir="ltr">{label} px</bdi></strong>
          <div className="bld-style-range-actions">
            <button type="button" className="btn btn-ghost btn-sm" data-width-visibility-edit="" disabled={open !== undefined}
              aria-label={L(`Edit range ${label} px`, `ویرایش بازهٔ ${label} پیکسل`)}
              onClick={() => setEditor({ index, source })}>{L('Edit', 'ویرایش')}</button>
            <button type="button" className="btn btn-ghost btn-sm" data-width-visibility-remove="" disabled={open !== undefined}
              aria-label={L(`Remove range ${label} px`, `حذف بازهٔ ${label} پیکسل`)}
              onClick={() => remove(index)}>{L('Remove', 'حذف')}</button>
          </div>
          {preview && <BoundaryPreview range={range} preview={preview} L={L} format={format} />}
        </li>
      })}
    </ul>}
  </details>
}
