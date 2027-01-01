'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { DisplayAudience } from '@/modules/site/domain/builder-visibility'
import { PREVIEW_WIDTH } from './preview-width'
import PreviewCompareStage from './PreviewCompareStage'
import IntervalPreview from './IntervalPreview'
import { useKit } from './kit-panel'
import './preview-comparison.css'

type Mode = 'draft' | 'history' | 'three'
type L = (en: string, fa: string) => string
type Props = {
  pageId: string
  sample: string
  audience: DisplayAudience | ''
  displayAt: string
  revision?: string
  version: string
  width: number
  L: L
  canRestore: boolean
  restoring: boolean
  onRestore: (version: number) => Promise<RestoreResult>
}
export type RestoreResult = 'blocked' | 'stale' | 'error' | 'restored'
type Revision = { version: number; at: string }
type History = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; versions: Revision[] }

function readVersions(value: unknown): Revision[] {
  if (!Array.isArray(value)) throw new Error('Invalid design history')
  const versions = new Map<number, Revision>()
  for (const row of value) {
    if (!row || !Number.isSafeInteger(row.version) || row.version < 1 || typeof row.at !== 'string') continue
    versions.set(row.version, { version: row.version, at: row.at })
  }
  return [...versions.values()].sort((a, b) => b.version - a.version).slice(1)
}

function useComparisonHistory(pageId: string) {
  const [history, setHistory] = useState<History>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function load() {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setHistory({ status: 'loading' })
    try {
      const params = new URLSearchParams({ type: 'builder:' + pageId, id: '1' })
      const response = await fetch('/api/admin/history?' + params, { cache: 'no-store', signal })
      if (!response.ok) throw new Error('Could not load design history')
      const data = await response.json()
      const versions = readVersions(data?.versions)
      if (!signal.aborted) setHistory({ status: 'ready', versions })
    } catch {
      if (!signal.aborted) setHistory({ status: 'error' })
    }
  }
  function reset() {
    request.current?.abort()
    setHistory({ status: 'idle' })
  }
  return { history, load, reset }
}

function versionName(number: number, L: L) {
  const value = number.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  return L(`Version ${value}`, `نسخهٔ ${value}`)
}

function HistoryOption({ history, value, onChange, retry, L }: {
  history: History
  value: number | null
  onChange: (value: number | null) => void
  retry: () => void
  L: L
}) {
  const dateLabel = (at: string) => {
    const date = new Date(at)
    return Number.isFinite(date.getTime()) ? date.toLocaleString(L('en-US', 'fa-IR'), { dateStyle: 'medium', timeStyle: 'short' }) : ''
  }
  return <div className="bld-compare-history">
    {history.status === 'loading' && <p data-preview-compare-history-status="" role="status">
      {L('Loading saved versions…', 'در حال بارگیری نسخه‌های ذخیره‌شده…')}
    </p>}
    {history.status === 'error' && <>
      <p data-preview-compare-history-status="" role="alert">
        {L('Saved versions could not be loaded.', 'نسخه‌های ذخیره‌شده بارگیری نشدند.')}
      </p>
      <button className="btn btn-ghost btn-sm" type="button" data-preview-compare-history-retry=""
        onClick={retry}>{L('Retry', 'تلاش دوباره')}</button>
    </>}
    {history.status === 'ready' && (history.versions.length ? <label className="bld-compare-option">
      <span>{L('Earlier saved version', 'نسخهٔ ذخیره‌شدهٔ قبلی')}</span>
      <select className="select" data-preview-compare-history="" value={value ?? ''}
        onChange={event => onChange(Number(event.currentTarget.value) || null)}>
        <option value="">{L('Choose a version', 'یک نسخه انتخاب کنید')}</option>
        {history.versions.map(item => <option value={item.version} key={item.version}>
          {[versionName(item.version, L), dateLabel(item.at)].filter(Boolean).join(' · ')}
        </option>)}
      </select>
    </label> : <p data-preview-compare-history-status="" role="status">
      {L('There are no earlier saved versions.', 'نسخهٔ ذخیره‌شدهٔ قبلی وجود ندارد.')}
    </p>)}
  </div>
}

export default function PreviewComparison(props: Props) {
  return <ComparisonDialog key={[props.pageId, props.revision].join(':')} {...props} />
}

function RestoreAction({ version, canRestore, restoring, onRestore, L }: Pick<Props, 'canRestore' | 'restoring' | 'onRestore' | 'L'> & { version: number }) {
  const [state, setState] = useState<'idle' | 'confirm' | RestoreResult>('idle')
  const label = versionName(version, L)
  const confirming = state === 'confirm'
  const hint = useId()
  return <div className="bld-compare-restore" role="group" aria-label={L('Restore design', 'بازگردانی طرح')}>
    <button type="button" className="btn btn-ghost btn-sm" data-preview-restore={confirming ? undefined : ''}
      data-preview-restore-cancel={confirming ? '' : undefined} aria-describedby={hint}
      disabled={(!confirming && !canRestore) || state === 'stale' || restoring}
      onClick={() => setState(confirming ? 'idle' : 'confirm')}>
      {confirming ? L('Cancel', 'انصراف') : L(`Restore ${label}`, `بازگردانی ${label}`)}
    </button>
    {confirming && <button type="button" className="btn btn-primary btn-sm" disabled={!canRestore || restoring}
      aria-describedby={hint} data-preview-restore-confirm="" onClick={async () => setState(await onRestore(version))}>
      {restoring ? L('Restoring…', 'در حال بازگردانی…') : L(`Confirm restore of ${label}`, `تأیید بازگردانی ${label}`)}
    </button>}
    <span id={hint} role="status">
      {state === 'stale' ? L('The saved design changed. Reload and compare again.', 'طرح ذخیره‌شده تغییر کرده است. صفحه را تازه کنید و دوباره مقایسه کنید.')
        : state === 'error' ? L('Check the saved design before retrying. Restore could not be confirmed.', 'بازگردانی تأیید نشد. پیش از تلاش دوباره، طرح ذخیره‌شده را بررسی کنید.')
        : !canRestore && !restoring ? L('Save or resolve current edits first.', 'ابتدا ویرایش‌های فعلی را ذخیره یا حل کنید.')
        : confirming && L('This replaces the saved design, including on live pages. Personal drafts are kept.',
          'طرح ذخیره‌شده حتی در صفحه‌های منتشرشده جایگزین می‌شود. پیش‌نویس‌های شخصی حفظ می‌شوند.')}
    </span>
  </div>
}

function ComparisonDialog(props: Props) {
  const { pageId, sample, audience, displayAt, revision, version, width, L } = props
  const kit = useKit()
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [selected, setSelected] = useState<number | null>(null)
  const custom = !Object.values(PREVIEW_WIDTH).some(value => value === width)
  const [mode, setMode] = useState<Mode>('draft')
  const [historyVersion, setHistoryVersion] = useState<number | null>(null)
  const { history, load, reset } = useComparisonHistory(pageId)
  const canCompare = !!revision
  const usesHistory = mode === 'history' || mode === 'three'
  const chosenHistory = usesHistory && history.status === 'ready'
    && history.versions.some(item => item.version === historyVersion) ? historyVersion : null
  const sourceReady = mode === 'draft' ? !!version : chosenHistory !== null
  const src = (compare: 'saved' | 'draft', source: 'active' | 'draft' = 'active') => {
    const query = new URLSearchParams({ compare, baseRevision: revision || '' })
    if (source === 'draft') query.set('draftVersion', version)
    else if (chosenHistory !== null) query.set('historyVersion', String(chosenHistory))
    else query.set('draftVersion', version)
    if (sample) query.set('sample', sample)
    if (audience) query.set('audience', audience)
    if (displayAt) query.set('displayAt', displayAt)
    return '/builder-preview/' + encodeURIComponent(pageId) + '?' + query.toString()
  }
  const labels = {
    desktop: L('Desktop', 'دسکتاپ'), tablet: L('Tablet', 'تبلت'), mobile: L('Mobile', 'موبایل'),
  }
  const historyLabel = chosenHistory === null ? undefined : versionName(chosenHistory, L)
  const activeVersion = mode === 'draft' ? version : historyVersion

  function open() {
    if (!canCompare) return
    setSelected(width)
    setMode(version ? 'draft' : 'history')
    setHistoryVersion(null)
    if (!version) void load()
    dialog.current?.showModal()
  }

  return <>
    <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" data-preview-compare-open=""
      aria-disabled={!canCompare} title={canCompare
        ? L('Compare the saved design with a draft or earlier version', 'مقایسهٔ طرح ذخیره‌شده با پیش‌نویس یا نسخهٔ قبلی')
        : L('Save the design to make comparison available', 'برای فعال شدن مقایسه، طرح را ذخیره کنید')}
      onClick={open}>{L('Compare', 'مقایسه')}</button>
    <dialog ref={dialog} className="bld-compare-dialog" aria-labelledby={heading} data-preview-compare-dialog=""
      onCancel={event => { if (props.restoring) event.preventDefault() }}
      onClose={() => { setSelected(null); reset() }}>
      <div className="bld-compare-header">
        <h2 id={heading}>{mode === 'draft'
          ? L('Saved design and private draft', 'طرح ذخیره‌شده و پیش‌نویس خصوصی')
          : L('Saved design and earlier version', 'طرح ذخیره‌شده و نسخهٔ قبلی')}</h2>
        {displayAt && <time dateTime={displayAt} dir="auto">{new Date(displayAt).toLocaleString(L('en', 'fa-IR'))}</time>}
        <button type="button" className="btn btn-ghost btn-sm" data-preview-compare-close="" disabled={props.restoring}
          onClick={() => dialog.current?.close()}>{L('Close', 'بستن')}</button>
        <div role="group" className="bld-modes" aria-label={L('Comparison width', 'عرض مقایسه')}>
          {(['desktop', 'tablet', 'mobile'] as const).map(key => <button key={key} type="button"
            data-preview-compare-device={key} aria-pressed={selected === PREVIEW_WIDTH[key]}
            className={selected === PREVIEW_WIDTH[key] ? 'is-selected' : ''} onClick={() => setSelected(PREVIEW_WIDTH[key])}>
            {labels[key]} <bdi>{PREVIEW_WIDTH[key]}</bdi>
          </button>)}
          {custom && <button type="button" data-preview-compare-device="custom" aria-pressed={selected === width}
            className={selected === width ? 'is-selected' : ''} onClick={() => setSelected(width)}>
            {L('Custom', 'دلخواه')} <bdi>{width}</bdi>
          </button>}
        </div>
      </div>
      {selected && <div className="bld-compare-options" inert={props.restoring}>
        <label className="bld-compare-option">
          <span>{L('Compare with', 'مقایسه با')}</span>
          <select className="select" data-preview-compare-mode="" value={mode} onChange={event => {
            const next = event.currentTarget.value === 'history' ? 'history' : event.currentTarget.value === 'three' ? 'three' : 'draft'
            setMode(next)
            if ((next === 'history' || next === 'three') && history.status === 'idle') void load()
          }}>
            <option value="draft" disabled={!version}>{L('Private draft', 'پیش‌نویس خصوصی')}</option>
            <option value="history">{L('Earlier saved version', 'نسخهٔ ذخیره‌شدهٔ قبلی')}</option>
            <option value="three" disabled={!version || chosenHistory === null}>{L('Three-way comparison', 'مقایسهٔ سه‌طرفه')}</option>
          </select>
        </label>
        {kit?.intervals?.length ? <label className="bld-compare-option">
          <span>{L('Interval width (px)', 'عرض بازه (پیکسل)')}</span>
          <IntervalPreview intervals={kit.intervals} width={selected} onWidth={setSelected} L={L} />
        </label> : null}
        {(mode === 'history' || mode === 'three') && <>
          <HistoryOption history={history} value={historyVersion} onChange={setHistoryVersion} retry={() => void load()} L={L} />
          <p className="bld-compare-options-note muted">{L(
            'Both previews use current dynamic content and linked styles. Earlier layouts with advanced code cannot be previewed here.',
            'هر دو پیش‌نمایش از محتوای پویای فعلی و استایل‌های متصل استفاده می‌کنند. نسخه‌های قبلی دارای کد پیشرفته در اینجا نمایش داده نمی‌شوند.',
          )}</p>
        </>}
      </div>}
      {selected && canCompare && sourceReady && <PreviewCompareStage key={[pageId, sample, audience, displayAt, mode, activeVersion, revision].join(':')}
        savedSrc={src('saved')} draftSrc={src('draft', mode === 'three' ? 'draft' : 'active')}
        historySrc={mode === 'three' ? src('draft') : undefined} width={selected}
        draftLabel={mode === 'three' ? L('Private draft', 'پیش‌نویس خصوصی') : historyLabel}
        historyLabel={mode === 'three' ? historyLabel : undefined} L={L}>
        {chosenHistory !== null && <RestoreAction version={chosenHistory} L={L} onRestore={props.onRestore}
          canRestore={props.canRestore} restoring={props.restoring} />}
      </PreviewCompareStage>}
      {selected && (mode === 'history' || mode === 'three') && history.status === 'ready' && history.versions.length > 0 && !chosenHistory &&
        <p className="bld-compare-empty">{L('Choose an earlier version to compare.', 'برای مقایسه، یک نسخهٔ قبلی انتخاب کنید.')}</p>}
      {selected && mode === 'draft' && !version && <p className="bld-compare-empty" role="status">
        {L('Wait for the draft to sync or choose an earlier saved version.', 'برای همگام‌سازی پیش‌نویس صبر کنید یا یک نسخهٔ ذخیره‌شدهٔ قبلی انتخاب کنید.')}
      </p>}
    </dialog>
  </>
}
