'use client'

import { useMemo, useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import { useBulkSelection } from './bulk-selection-context'
import { MOTIONS } from '@/modules/site/domain/builder-style'
import type { BulkAction } from './bulk-operations'
import { defaultSequence, sequencePlan, sequenceWidgets, type SequenceOptions } from './motion-sequence'
import { sectionName } from './motion-section-name'
import './bulk-motion.css'

type Props = {
  doc: BuilderDoc
  L: (en: string, fa: string) => string
  onAction: (action: BulkAction) => void
}

const effects: Record<SequenceOptions['effect'], [string, string]> = {
  keep: ['Keep each effect (rise if unset)', 'حفظ افکت هر بلوک (پیش‌فرض از پایین)'],
  fade: ['Fade in', 'ظاهر شدن تدریجی'],
  up: ['From below', 'از پایین'],
  down: ['From above', 'از بالا'],
  start: ['From the start side', 'از ابتدای سطر'],
  end: ['From the end side', 'از انتهای سطر'],
  zoom: ['Zoom in', 'بزرگ‌نمایی'],
  flip: ['Flip', 'چرخش کارتی'],
  blur: ['From blur', 'از تاری'],
  rotate: ['Rotate in', 'چرخیدن'],
  pop: ['Pop', 'جهش'],
}

const orders = [
  ['forward', 'Document order', 'ترتیب سند'],
  ['reverse', 'Reverse document order', 'ترتیب معکوس سند'],
  ['center', 'From the center', 'از مرکز'],
  ['edges', 'From both edges', 'از دو انتها'],
  ['selection', 'Order selected', 'ترتیب انتخاب با چک‌باکس'],
] as const

const timing = [
  { field: 'start', label: ['Start', 'شروع'], load: [0, 3000], view: [0, 99] },
  { field: 'step', label: ['Gap between starts', 'فاصلهٔ شروع‌ها'], load: [0, 3000], view: [0, 100] },
  { field: 'duration', label: ['Duration', 'مدت'], load: [100, 3000], view: [1, 100] },
] as const

type TimingField = (typeof timing)[number]['field']
type TimingInput = Partial<Record<TimingField, string>>

function sequenceValues(options: SequenceOptions, input: TimingInput): SequenceOptions {
  const next = { ...options }
  for (const { field, load, view } of timing) {
    const [min, max] = options.trigger === 'load' ? load : view
    const text = input[field]
    const raw = text?.trim() ? Number(text) : options[field]
    if (Number.isFinite(raw)) next[field] = Math.min(max, Math.max(min, Math.round(raw)))
  }
  return next
}

function layerTitle(widget: BuilderWidget, L: Props['L']) {
  const { text, label, title } = widget.props
  const type = WIDGET_LABELS[widget.type]
  const name = (text || label || title || '').trim()
  return name ? name.slice(0, 60) : L(type.en, type.fa)
}

function SequenceTimeline({ plan, layers, unit, bySelection, scroll, L }: {
  layers: BuilderWidget[]
  plan: ReturnType<typeof sequencePlan>
  unit: string
  bySelection: boolean
  scroll: boolean
  L: Props['L']
}) {
  const { tracks, compressed } = plan
  const [expanded, setExpanded] = useState(false)
  const timeline = expanded ? tracks : tracks.slice(0, 5)
  const locale = L('en-US', 'fa-IR')
  const display = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 })
  const finish = Math.max(1, ...tracks.map(track => track.end))
  const scale = scroll ? 100 : finish
  const hidden = tracks.length - 5
  return <section className="bld-sequence-timeline" aria-label={L('Timing preview', 'پیش‌نمایش زمان‌بندی')}>
    <header>
      <strong>{L('Timing preview', 'پیش‌نمایش زمان‌بندی')}</strong>
      <span>{display(finish)} {unit}</span>
    </header>
    <ol aria-label={bySelection ? L('Layers in selection order', 'لایه‌ها به ترتیب انتخاب') : L('Layers in document order', 'لایه‌ها به ترتیب سند')}>
      {timeline.map(({ start, end }, index) => <li key={layers[index].id}>
        <bdi className="bld-sequence-label">{layerTitle(layers[index], L)}</bdi>
        <span className="bld-sequence-track-index">{display(index + 1)}</span>
        <span className="bld-sequence-track" aria-hidden="true">
          <span style={{ insetInlineStart: `${100 * start / scale}%`, inlineSize: `${100 * (end - start) / scale}%` }} />
        </span>
        <span>{L(
          `${display(start)} to ${display(end)} ${unit}`,
          `${display(start)} تا ${display(end)} ${unit}`,
        )}</span>
      </li>)}
    </ol>
    {hidden > 0 && <button className="btn btn-ghost btn-sm" type="button" aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>
      {expanded ? L('Show fewer layers', 'نمایش لایه‌های کمتر') : L(`Show ${display(hidden)} more layers`, `نمایش ${display(hidden)} لایهٔ دیگر`)}
    </button>}
    {compressed && <p role="status">{L(
      'Timings were shortened to fit the available range.',
      'زمان‌بندی برای جا شدن در بازهٔ مجاز فشرده شد.',
    )}</p>}
  </section>
}

function SequenceSource({ doc, value, set, L }: {
  doc: BuilderDoc; value: string; set: (source: string) => void; L: Props['L']
}) {
  return <div className="bld-field">
    <label className="bld-field">
      <span>{L('Scroll progress', 'مبنای پیشرفت حرکت')}</span>
      <select className="select" data-sequence="source" value={value} onChange={event => set(event.currentTarget.value)}>
        {!value && <option value="" disabled>{L('Missing section', 'بخش در دسترس نیست')}</option>}
        <option value="keep">{L('Keep each layer’s source', 'حفظ مبنای هر لایه')}</option>
        <option value="layer">{L('Each layer separately', 'هر لایه جداگانه')}</option>
        <option value="section">{L('Each layer’s parent section', 'بخش والد هر لایه')}</option>
        <optgroup label={L('One source for all selected layers', 'یک مبدأ برای همهٔ لایه‌های انتخابی')}>
          {doc.sections.map((section, index) => <option key={section.id} value={'linked:' + section.id}>
            {sectionName(section, index + 1, L)}
          </option>)}
        </optgroup>
      </select>
    </label>
    {value !== 'keep' && <small>{L(
      'The source also controls other scroll effects on these layers. A later source can delay visibility.',
      'این مبدأ روی سایر افکت‌های پیمایشی این لایه‌ها هم اثر دارد. انتخاب بخشی پایین‌تر می‌تواند نمایش لایه‌ها را به تأخیر بیندازد.',
    )}</small>}
  </div>
}

export default function BulkMotion({ doc, L, onAction }: Props) {
  const [options, setOptions] = useState(() => defaultSequence('load'))
  const [input, setInput] = useState<TimingInput>({})
  const current = sequenceValues(options, input)
  const missing = current.source?.startsWith('linked:') && !doc.sections.some(s => 'linked:' + s.id === current.source)
  const selected = useBulkSelection()?.selected
  const layers = useMemo(() => selected ? sequenceWidgets(doc, selected, current.order) : [], [doc, selected, current.order])
  const count = layers.length
  const plan = sequencePlan(count, current)
  const unit = options.trigger === 'load' ? L('ms', 'میلی‌ثانیه') : L('%', '٪')
  const patch = <K extends keyof SequenceOptions>(key: K, value: SequenceOptions[K]) => {
    setOptions(previous => ({ ...previous, [key]: value }))
  }
  const setTrigger = (trigger: SequenceOptions['trigger']) => {
    if (trigger === options.trigger) return
    setInput({})
    setOptions(previous => ({ ...defaultSequence(trigger), effect: previous.effect, order: previous.order }))
  }
  return <details className="bld-style bld-sequence">
    <summary data-sequence="toggle">{L('Entrance sequence', 'حرکت زنجیره‌ای')}</summary>
    <div className="bld-sequence-body">
      <div className="bld-sequence-fields">
        <label className="bld-field">
          <span>{L('Trigger', 'زمان اجرا')}</span>
          <select className="select" data-sequence="trigger" value={options.trigger}
            onChange={event => setTrigger(event.currentTarget.value === 'view' ? 'view' : 'load')}>
            <option value="load">{L('When the page loads', 'هنگام بارگیری صفحه')}</option>
            <option value="view">{L('On scroll', 'هنگام پیمایش')}</option>
          </select>
        </label>
        <label className="bld-field">
          <span>{L('Entrance effect', 'افکت ورود')}</span>
          <select className="select" data-sequence="effect" value={options.effect}
            onChange={event => patch('effect', event.currentTarget.value as SequenceOptions['effect'])}>
            {(['keep', ...MOTIONS] as const).map(effect => <option value={effect} key={effect}>{L(...effects[effect])}</option>)}
          </select>
        </label>
        <label className="bld-field">
          <span>{L('Sequence order', 'ترتیب حرکت')}</span>
          <select className="select" data-sequence="order" value={options.order} disabled={count < 2}
            onChange={event => patch('order', event.currentTarget.value as SequenceOptions['order'])}>
            {orders.map(([value, en, fa]) => <option value={value} key={value}>{L(en, fa)}</option>)}
          </select>
        </label>
      </div>
      <div className="bld-sequence-fields">
        {timing.map(({ field, label, load, view }) => {
          const [min, max] = options.trigger === 'load' ? load : view
          return <label className="bld-field" key={field}>
            <span>{L(label[0], label[1])} ({unit})</span>
            <input className="input num" type="number" inputMode="numeric" dir="ltr" step={1} min={min} max={max}
              data-sequence={field} disabled={field === 'step' && count < 2}
              value={input[field] ?? options[field]}
              onChange={event => { const value = event.currentTarget.value; setInput(previous => ({ ...previous, [field]: value })) }}
              onBlur={() => setInput(previous => ({ ...previous, [field]: String(current[field]) }))}
              onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur() } }} />
          </label>
        })}
      </div>
      {current.trigger === 'view' && <SequenceSource doc={doc} value={missing ? '' : current.source ?? 'keep'}
        set={source => patch('source', source)} L={L} />}
      {missing && <p role="alert">{L('Choose a new source. The previous section is unavailable.', 'بخش قبلی در دسترس نیست. مبدأ تازه‌ای انتخاب کنید.')}</p>}
      {count < 2 && <p role="status">{L(
        'Select two or more layers to set a stagger.',
        'برای اجرای پله‌ای، دست‌کم دو لایه انتخاب کنید.',
      )}</p>}
      {count > 0 && <SequenceTimeline plan={plan} layers={layers} unit={unit} scroll={current.trigger === 'view'} bySelection={options.order === 'selection'} L={L} />}
      <div className="bld-bulk-actions">
        <button type="button" className="btn btn-primary btn-sm" data-sequence="apply" disabled={!count || missing}
          onClick={() => onAction({ kind: 'sequence', options: current })}>{L('Apply entrance motion', 'اعمال حرکت ورود')}</button>
        <button type="button" className="btn btn-ghost btn-sm" data-sequence="remove" disabled={!count}
          onClick={() => onAction({ kind: 'remove-entry' })}>{L('Remove entrance motion', 'حذف حرکت ورود')}</button>
      </div>
    </div>
  </details>
}
