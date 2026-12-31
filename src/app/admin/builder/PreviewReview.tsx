'use client'

import { useId, useRef, useState } from 'react'
import { DEFAULT_REVIEW_LIMITS, REVIEW_KEYS, REVIEW_RANGES, readReviewLimits, saveReviewLimits, type PreviewReviewReport, type ReviewLimits } from './preview-review-data'
import './preview-review.css'

type L = (en: string, fa: string) => string
type Props = {
  pageId: string
  read: () => PreviewReviewReport | null
  select: (widgetId: string) => boolean
  L: L
}
type Issue = PreviewReviewReport['issues'][number]
type Jump = (widgetId: string) => void
type Limit = keyof ReviewLimits

const issueLabels: Record<Issue['kind'], [string, string]> = {
  missingAlt: ['Image needs alternative text', 'تصویر به متن جایگزین نیاز دارد'],
  emptyHeading: ['Heading is empty', 'تیتر خالی است'],
  skippedHeading: ['A heading level is skipped', 'یک سطح از تیترها جا افتاده است'],
  multipleTitles: ['More than one main heading', 'بیش از یک تیتر اصلی وجود دارد'],
  brokenImage: ['Image could not load', 'تصویر بارگیری نشد'],
}
const editable = (limits: ReviewLimits) => ({
  elements: String(limits.elements), images: String(limits.images),
  loadMs: String(limits.loadMs), transferKiB: String(limits.transferKiB),
})
const labels: Record<Limit, [string, string]> = {
  elements: ['DOM elements in blocks', 'عناصر داخل بلوک‌ها'], images: ['Images', 'تصویرها'],
  loadMs: ['Frame load (ms)', 'بارگیری قاب (میلی‌ثانیه)'], transferKiB: ['Transfer (KiB)', 'حجم انتقال (KiB)'],
}
const format = (value: number, L: L) => value.toLocaleString(L('en-US', 'fa-IR'), { maximumFractionDigits: 1 })

function parseLimit(raw: string, key: Limit) {
  const digits = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
  const normalized = raw.trim().replace(/[۰-۹٠-٩]/g, digit => String(digits.indexOf(digit) % 10))
  if (!/^\d+$/.test(normalized)) return null
  const value = Number(normalized)
  const [min, max] = REVIEW_RANGES[key]
  return value >= min && value <= max ? value : null
}

function LimitSettings({ pageId, limits, update, L }: {
  pageId: string; limits: ReviewLimits; update: (limits: ReviewLimits) => void; L: L
}) {
  const [values, setValues] = useState(() => editable(limits))
  const [attempted, setAttempted] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)
  const id = useId()
  const invalid = attempted && REVIEW_KEYS.some(key => parseLimit(values[key], key) === null)
  const edited = REVIEW_KEYS.some(key => values[key] !== String(limits[key]))
  const defaults = REVIEW_KEYS.every(key => limits[key] === DEFAULT_REVIEW_LIMITS[key])

  function store(next: ReviewLimits | null) {
    if (!saveReviewLimits(pageId, next)) {
      setMessage({ error: true, text: L('Could not save limits in this browser.', 'ذخیرهٔ حدها در این مرورگر ممکن نشد.') })
      return
    }
    const applied = next ?? DEFAULT_REVIEW_LIMITS
    update(applied)
    setValues(editable(applied))
    setAttempted(false)
    setMessage({ error: false, text: next
      ? L('Limits saved in this browser.', 'حدها در این مرورگر ذخیره شدند.')
      : L('Default limits restored.', 'حدهای پیش‌فرض بازگردانده شدند.') })
  }

  function save() {
    setMessage(null)
    const next = { ...limits }
    for (const key of REVIEW_KEYS) {
      const parsed = parseLimit(values[key], key)
      if (parsed === null) { setAttempted(true); return }
      next[key] = parsed
    }
    store(next)
  }

  return <fieldset className="bld-review-limits">
    <legend>{L('Performance budgets', 'حدهای پیشنهادی عملکرد')}</legend>
    <p className="muted" id={id}>{L('Set advisory limits for this page. Preferences are saved in this browser.',
      'برای این صفحه حد پیشنهادی تعیین کنید. تنظیمات در همین مرورگر ذخیره می‌شوند.')}</p>
    <div className="bld-review-limit-fields">
      {REVIEW_KEYS.map(key => {
        const [min, max] = REVIEW_RANGES[key]
        const failed = attempted && parseLimit(values[key], key) === null
        return <label key={key} className="bld-field">
          <span>{L(...labels[key])}</span>
          <input type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={8} className="input num"
            data-preview-review-limit={key} value={values[key]} aria-invalid={failed || undefined}
            aria-describedby={failed ? id + ' ' + id + '-error' : id}
            onChange={event => {
              const value = event.currentTarget.value
              setValues(previous => ({ ...previous, [key]: value }))
              setMessage(null)
            }} />
          <small className="muted"><bdi>{format(min, L)}–{format(max, L)}</bdi></small>
        </label>
      })}
    </div>
    {invalid && <p id={id + '-error'} role="alert" data-preview-review-limit-error="">
      {L('Enter whole numbers within the shown ranges.', 'در بازه‌های نمایش‌داده‌شده عدد صحیح وارد کنید.')}
    </p>}
    <div className="bld-review-actions">
      <button type="button" className="btn btn-primary btn-sm" data-preview-review-save="" disabled={!edited}
        onClick={save}>{L('Save budgets', 'ذخیرهٔ حدها')}</button>
      <button type="button" className="btn btn-ghost btn-sm" data-preview-review-reset="" disabled={defaults && !edited}
        onClick={() => store(null)}>{L('Reset to defaults', 'بازگشت به پیش‌فرض')}</button>
    </div>
    {message && <p role={message.error ? 'alert' : 'status'} data-preview-review-limit-status="">{message.text}</p>}
  </fieldset>
}

function ReviewMetrics({ report, limits, L }: { report: PreviewReviewReport; limits: ReviewLimits; L: L }) {
  const metrics = [
    { id: 'width', label: L('Viewport width', 'عرض پیش‌نمایش'), unit: true },
    { id: 'elements', label: L('DOM elements in blocks', 'عناصر داخل بلوک‌ها'), limit: limits.elements },
    { id: 'images', label: L('Images', 'تصویرها'), limit: limits.images },
    { id: 'overflow', label: L('Horizontal overflow', 'سرریز افقی'), unit: true, limit: 0 },
  ] as const

  return <dl className="bld-review-metrics">
    {metrics.map(item => {
      const value = report[item.id]
      const flagged = 'limit' in item && value > item.limit
      return <div key={item.id} data-review-flag={flagged || undefined}>
        <dt>{item.label}</dt>
        <dd data-preview-review-metric={item.id}><bdi>{format(value, L)}</bdi>{'unit' in item && L(' px', ' پیکسل')}</dd>
        {'limit' in item && item.id !== 'overflow' && <dd className="muted">
          {L('Budget', 'حد پیشنهادی')} · <bdi>{format(item.limit, L)}</bdi>
        </dd>}
        {flagged && <dd data-preview-review-flag={item.id}>
          {item.id === 'overflow' ? L('Content extends past the viewport', 'محتوا از عرض پیش‌نمایش بیرون زده است')
            : L('Above budget', 'بیشتر از حد پیشنهادی')}
        </dd>}
      </div>
    })}
  </dl>
}

function FramePerformance({ network, limits, L }: { network: PreviewReviewReport['network']; limits: ReviewLimits; L: L }) {
  if (!network) return <p className="muted">{L('Frame timing is unavailable in this browser.', 'زمان‌بندی قاب در این مرورگر در دسترس نیست.')}</p>
  const metrics = [
    ['firstByteMs', L('First byte (ms)', 'اولین بایت (میلی‌ثانیه)')],
    ['loadMs', L(...labels.loadMs)],
    ['transferKiB', L(...labels.transferKiB)],
    ['resources', L('Recorded resources', 'منابع ثبت‌شده')],
  ] as const
  return <>
    <h3>{L('Preview frame', 'قاب پیش‌نمایش')}</h3>
    <dl className="bld-review-metrics">
      {metrics.map(([key, label]) => {
        const value = network[key]
        const limit = key === 'loadMs' || key === 'transferKiB' ? limits[key] : null
        const flagged = limit !== null && value !== null && value > limit
        return <div key={key} data-review-flag={flagged || undefined}>
          <dt>{label}</dt>
          <dd data-preview-review-metric={key}><bdi>{value === null ? L('Unavailable', 'نامشخص') : format(value, L)}</bdi></dd>
          {limit !== null && <dd className="muted">{L('Budget', 'حد پیشنهادی')} · <bdi>{format(limit, L)}</bdi></dd>}
          {flagged && <dd data-preview-review-flag={key}>{L('Above budget', 'بیشتر از حد پیشنهادی')}</dd>}
        </div>
      })}
    </dl>
    <p className="muted">{L('Timing is for the last full frame load. Transfer counts recorded bytes up to this scan, including the document. A resize does not reload the frame.',
      'زمان‌ها مربوط به آخرین بارگیری کامل قاب است. حجم انتقال شامل سند و داده‌های ثبت‌شده تا این بررسی است. تغییر عرض، قاب را دوباره بارگیری نمی‌کند.')}
      {network.hidden > 0 && <> {L('Cached or unreported entries', 'موارد کش‌شده یا بدون گزارش حجم')} · <bdi>{format(network.hidden, L)}</bdi></>}
    </p>
  </>
}

function JumpButton({ widgetId, position, jump, L }: { widgetId: string; position: number; jump: Jump; L: L }) {
  const number = format(position, L)
  const label = L(`Block ${number}`, `بلوک ${number}`)
  return <button type="button" className="btn btn-ghost btn-sm" data-preview-review-jump={widgetId}
    aria-label={L(`Go to ${label}`, `رفتن به ${label}`)} onClick={() => jump(widgetId)}>{label}</button>
}

function ReviewLists({ report, jump, L }: { report: PreviewReviewReport; jump: Jump; L: L }) {
  const flags = useId()
  const largest = useId()
  return <>
    <section aria-labelledby={flags}>
      <h3 id={flags}>{L('Items to review', 'موارد قابل بررسی')}</h3>
      {report.issues.length ? <ul className="bld-review-list">
        {report.issues.map((issue, index) => <li key={[issue.widgetId, issue.kind, index].join(':')} data-preview-review-issue={issue.kind}>
          <span>{L(...issueLabels[issue.kind])}</span>
          <JumpButton widgetId={issue.widgetId} position={issue.position} jump={jump} L={L} />
        </li>)}
      </ul> : <p className="muted">{L('No flags in this snapshot.', 'در این بررسی موردی پیدا نشد.')}</p>}
    </section>
    {report.largest.length > 0 && <section aria-labelledby={largest}>
      <h3 id={largest}>{L('Blocks with the most elements', 'بلوک‌ها با بیشترین تعداد عنصر')}</h3>
      <ul className="bld-review-list">
        {report.largest.map(item => <li key={item.widgetId} data-preview-review-largest={item.widgetId}>
          <span><bdi>{format(item.elements, L)}</bdi> {L('elements', 'عنصر')}</span>
          <JumpButton widgetId={item.widgetId} position={item.position} jump={jump} L={L} />
        </li>)}
      </ul>
    </section>}
  </>
}

export default function PreviewReview({ pageId, read, select, L }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const description = useId()
  const [state, setState] = useState<{ report: PreviewReviewReport | null; limits: ReviewLimits } | null>(null)
  const [message, setMessage] = useState('')

  const scan = () => {
    const report = read()
    setState({ report, limits: state?.limits ?? readReviewLimits(pageId) })
    setMessage(report ? L('Snapshot updated.', 'نتیجهٔ بررسی به‌روز شد.') : '')
  }
  const jump: Jump = widgetId => {
    if (select(widgetId)) dialog.current?.close()
    else setMessage(L('This block has moved or is no longer available. Scan again.', 'این بلوک جابه‌جا شده یا در دسترس نیست. دوباره بررسی کنید.'))
  }

  return <>
    <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" data-preview-review-open=""
      onClick={() => { scan(); dialog.current?.showModal() }}>{L('Review design', 'بررسی طرح')}</button>
    <dialog ref={dialog} className="bld-review-dialog" aria-labelledby={heading} aria-describedby={description}
      data-preview-review-dialog="" onClose={() => { setState(null); setMessage('') }}>
      <div className="bld-review-head">
        <h2 id={heading}>{L('Preview review', 'بررسی پیش‌نمایش')}</h2>
        <div className="bld-review-actions">
          <button type="button" className="btn btn-ghost btn-sm" data-preview-review-rescan=""
            onClick={scan}>{L('Scan again', 'بررسی دوباره')}</button>
          <button type="button" className="btn btn-ghost btn-sm" data-preview-review-close=""
            onClick={() => dialog.current?.close()}>{L('Close', 'بستن')}</button>
        </div>
      </div>
      <div className="bld-review-body">
        <p className="muted" id={description}>{L(
          'This snapshot checks the editable design at the current preview width. Review the flags before publishing. They are advisory.',
          'این بررسی طرح قابل ویرایش را در عرض فعلی پیش‌نمایش می‌سنجد. موارد زیر برای بازبینی پیش از انتشار پیشنهاد می‌شوند.',
        )}</p>
        {message && <p role="status" data-preview-review-status="">{message}</p>}
        {state?.report && <>
          <ReviewMetrics report={state.report} limits={state.limits} L={L} />
          <FramePerformance network={state.report.network} limits={state.limits} L={L} />
          <ReviewLists report={state.report} jump={jump} L={L} />
        </>}
        {state && !state.report && <p role="status" data-preview-review-unavailable="">
          {L('The editable preview is unavailable. Return to the rendered preview or wait for it to load, then scan again.',
            'پیش‌نمایش قابل ویرایش در دسترس نیست. به پیش‌نمایش برگردید یا تا بارگیری صبر کنید و دوباره بررسی کنید.')}
        </p>}
        {state && <LimitSettings key={pageId} pageId={pageId} limits={state.limits} L={L}
          update={limits => setState(current => current && { ...current, limits })} />}
      </div>
    </dialog>
  </>
}
