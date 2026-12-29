'use client'

import { useEffect, useRef, useState } from 'react'
import { readNamedQuery, type NamedQuery } from '@/modules/site/domain/builder-queries'
import { Summary } from './FeedPresets'

type L = (en: string, fa: string) => string
type Revision = { version: number; at: string; source: string }
type History = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; earlier: Revision[] }
type Selection = { status: 'loading' | 'failed'; version: number } |
  { status: 'ready'; version: number; query: NamedQuery }

const sources: Record<string, [string, string]> = {
  baseline: ['Starting point', 'نسخهٔ اولیه'],
  edit: ['Edit', 'ویرایش'],
  restore: ['Restore', 'بازگردانی'],
  import: ['Import', 'درون‌ریزی'],
}

function readHistory(value: unknown): Revision[] {
  if (!Array.isArray(value)) throw new Error('Invalid query history')
  const revisions = new Map<number, Revision>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const { version, at, source } = raw
    if (!Number.isSafeInteger(version) || version < 1 || typeof at !== 'string' || typeof source !== 'string') continue
    revisions.set(version, { version, at, source })
  }
  // Revision numbers and the query's write version count different events.
  return [...revisions.values()].sort((a, b) => b.version - a.version).slice(1)
}

async function requestHistory(id: string, signal: AbortSignal, revision?: number) {
  const params = new URLSearchParams({ queryHistory: id })
  if (revision !== undefined) params.set('revision', String(revision))
  const response = await fetch('/api/admin/builder/kit?' + params, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Could not load query history')
  return response.json()
}

function revisionLabel({ version, at, source }: Revision, L: L) {
  const locale = L('en-US', 'fa-IR')
  const date = new Date(at)
  const timestamp = Number.isFinite(date.getTime()) ? date.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : ''
  const origin = Object.hasOwn(sources, source) ? L(...sources[source]) : ''
  return [L(`Revision ${version}`, `نسخهٔ ${version.toLocaleString(locale)}`), timestamp, origin].filter(Boolean).join(' · ')
}

export default function NamedQueryHistory({ source, disabled, onRevert, L }: {
  source: NamedQuery
  disabled: boolean
  onRevert: (revision: number) => void
  L: L
}) {
  const [history, setHistory] = useState<History>({ status: 'idle' })
  const [selection, setSelection] = useState<Selection | null>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function begin() {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    return controller.signal
  }

  async function load() {
    if (disabled) return
    const signal = begin()
    setHistory({ status: 'loading' })
    setSelection(null)
    try {
      const result = await requestHistory(source.id, signal)
      const earlier = readHistory(result?.history)
      if (!signal.aborted) setHistory({ status: 'ready', earlier })
    } catch {
      if (!signal.aborted) setHistory({ status: 'failed' })
    }
  }

  async function choose(version: number) {
    if (disabled || history.status !== 'ready') return
    const signal = begin()
    if (!history.earlier.some(entry => entry.version === version)) {
      setSelection(null)
      return
    }
    setSelection({ status: 'loading', version })
    try {
      const result = await requestHistory(source.id, signal, version)
      const query = readNamedQuery(result?.query)
      if (!query || query.id !== source.id || query.type !== source.type) throw new Error('Invalid query revision')
      if (!signal.aborted) setSelection({ status: 'ready', version, query })
    } catch {
      if (!signal.aborted) setSelection({ status: 'failed', version })
    }
  }

  return <details className="bld-query-history"
    onToggle={event => { if (event.currentTarget.open && history.status === 'idle') void load() }}>
    <summary data-query="history">{L('Query history', 'تاریخچهٔ تنظیمات')}</summary>
    <div className="bld-query-history-body">
      {history.status === 'loading' && <p role="status">{L('Loading history…', 'در حال بارگیری تاریخچه…')}</p>}
      {history.status === 'failed' && <p role="alert">{L('Could not load query history.', 'تاریخچهٔ تنظیمات بارگیری نشد.')}</p>}
      {(history.status === 'idle' || history.status === 'failed') && <div className="bld-query-actions">
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => void load()}>
          {history.status === 'idle' ? L('Load history', 'بارگیری تاریخچه') : L('Retry history', 'تلاش دوباره')}
        </button>
      </div>}
      {history.status === 'ready' && !history.earlier.length && <p role="status">
        {L('There are no earlier revisions.', 'نسخهٔ قبلی وجود ندارد.')}
      </p>}
      {history.status === 'ready' && history.earlier.length > 0 && <label className="bld-field">
        <span>{L('Preview an earlier revision', 'پیش‌نمایش نسخهٔ قبلی')}</span>
        <select className="select" data-query="revision" value={selection?.version ?? ''} disabled={disabled}
          onChange={event => void choose(Number(event.currentTarget.value))}>
          <option value="">{L('Select a revision', 'یک نسخه را انتخاب کنید')}</option>
          {history.earlier.map(entry => <option key={entry.version} value={entry.version}>{revisionLabel(entry, L)}</option>)}
        </select>
      </label>}
      {selection?.status === 'loading' && <p role="status">{L('Loading revision…', 'در حال بارگیری نسخه…')}</p>}
      {selection?.status === 'failed' && <div>
        <p role="alert">{L('Could not open this revision.', 'این نسخه باز نشد.')}</p>
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled}
          onClick={() => void choose(selection.version)}>{L('Retry revision', 'تلاش دوباره')}</button>
      </div>}
      {selection?.status === 'ready' && <>
        <div data-query="history-preview">
          <Summary preset={{ id: source.id, type: source.type, title: source.name, titleEn: '', props: selection.query.values }}
            source={source.name} includeNavigation server={selection.query.values.paging === 'server'} L={L} />
        </div>
        <div className="bld-query-actions">
          <button type="button" className="btn btn-ghost btn-sm" data-query="revert" disabled={disabled}
            onClick={() => onRevert(selection.version)}>{L('Restore these settings', 'بازگردانی این تنظیمات')}</button>
        </div>
      </>}
    </div>
  </details>
}
