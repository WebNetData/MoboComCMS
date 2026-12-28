'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { kitCss } from '@/modules/site/domain/builder-kit'
import { readStyle, sharedValues, type LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { advancedCss, styleClass } from '@/modules/site/domain/builder-style'
import { useKit } from './kit-panel'

type L = (en: string, fa: string) => string
type Revision = { version: number; at: string; source: string }
type List = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; earlier: Revision[] }
type Selection = { status: 'loading' | 'failed'; revision: number } | { status: 'ready'; revision: number; style: LinkedStyle }

const sourceNames: Record<string, [string, string]> = {
  baseline: ['Starting point', 'نسخهٔ اولیه'],
  edit: ['Edit', 'ویرایش'],
  restore: ['Restore', 'بازگردانی'],
  import: ['Import', 'درون‌ریزی'],
}

function readHistory(value: unknown): Revision[] {
  if (!Array.isArray(value)) throw new Error('Invalid style history')
  const found = new Map<number, Revision>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const { version, at, source } = raw
    if (!Number.isSafeInteger(version) || version < 1 || typeof at !== 'string' || typeof source !== 'string') continue
    found.set(version, { version, at, source })
  }
  // The head is already represented by the current style passed to the panel.
  return [...found.values()].sort((a, b) => b.version - a.version).slice(1)
}

async function requestHistory(id: string, signal: AbortSignal, revision?: number) {
  const query = new URLSearchParams({ styleHistory: id })
  if (revision !== undefined) query.set('revision', String(revision))
  const response = await fetch('/api/admin/builder/kit?' + query, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Could not load style history')
  return response.json()
}

function StyleComparison({ current, previous, L }: { current: LinkedStyle; previous: LinkedStyle; L: L }) {
  const id = 'style-sample-' + useId().replace(/[^a-zA-Z0-9_-]/g, '-')
  const kit = useKit()
  const css = (kit && !kit.unavailable ? kitCss(kit).replaceAll(':is(.br-doc, .br-page)', '.' + id) : '') +
    advancedCss(id + '-current', sharedValues(current.values)) +
    advancedCss(id + '-previous', sharedValues(previous.values))
  return <div className={`bld-style-comparison ${id}`}>
    <style>{css}</style>
    {([
      ['current', current.name, L('Current style', 'سبک فعلی')],
      ['previous', previous.name, L('Earlier style', 'سبک قبلی')],
    ] as const).map(([key, name, label]) => <figure key={key}>
      <figcaption>{label}<small dir="auto">{name}</small></figcaption>
      <div className="bld-style-sample-window" aria-hidden="true">
        <div className={`bld-style-sample ${styleClass(id + '-' + key)}`}>
          {L('Sample heading', 'تیتر نمونه')}
        </div>
      </div>
    </figure>)}
  </div>
}

export default function LinkedStyleHistory({ source, disabled, onRestore, L }: {
  source: LinkedStyle
  disabled: boolean
  onRestore: (revision: number) => void
  L: L
}) {
  const [list, setList] = useState<List>({ status: 'idle' })
  const [selection, setSelection] = useState<Selection | null>(null)
  const request = useRef<AbortController | null>(null)
  const dateLocale = L('en-US', 'fa-IR')
  useEffect(() => () => request.current?.abort(), [])

  const begin = () => {
    request.current?.abort()
    request.current = new AbortController()
    return request.current.signal
  }
  const load = async () => {
    const signal = begin()
    setList({ status: 'loading' })
    setSelection(null)
    try {
      const result = await requestHistory(source.id, signal)
      const earlier = readHistory(result?.history)
      if (!signal.aborted) setList({ status: 'ready', earlier })
    } catch {
      if (!signal.aborted) setList({ status: 'failed' })
    }
  }
  const choose = async (revision: number) => {
    const signal = begin()
    if (!revision) {
      setSelection(null)
      return
    }
    setSelection({ status: 'loading', revision })
    try {
      const result = await requestHistory(source.id, signal, revision)
      const style = readStyle(result?.style)
      if (!style || style.id !== source.id) throw new Error('Invalid style revision')
      if (!signal.aborted) setSelection({ status: 'ready', revision, style })
    } catch {
      if (!signal.aborted) setSelection({ status: 'failed', revision })
    }
  }

  return <section className="bld-style-history" aria-label={L('Shared style history', 'تاریخچهٔ سبک سراسری')}>
    <div className="bld-linked-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-style-history disabled={disabled || list.status === 'loading'}
        onClick={() => void load()}>{list.status === 'ready' ? L('Refresh history', 'تازه‌کردن تاریخچه') : L('Load style history', 'نمایش تاریخچهٔ سبک')}</button>
    </div>
    {list.status === 'loading' && <p role="status">{L('Loading style history…', 'در حال بارگیری تاریخچهٔ سبک…')}</p>}
    {list.status === 'failed' && <p role="alert">{L('Could not load history. Try loading it again.', 'تاریخچه بارگیری نشد. دوباره تلاش کنید.')}</p>}
    {list.status === 'ready' && !list.earlier.length && <p role="status">{L('There are no earlier revisions to compare.', 'نسخهٔ قبلی برای مقایسه وجود ندارد.')}</p>}
    {list.status === 'ready' && list.earlier.length > 0 && <label className="bld-field">
      <span>{L('Compare with revision', 'مقایسه با نسخهٔ قبلی')}</span>
      <select className="select" data-style-revision value={selection?.revision ?? ''} disabled={disabled}
        onChange={event => void choose(Number(event.currentTarget.value))}>
        <option value="">{L('Select a revision', 'یک نسخه را انتخاب کنید')}</option>
        {list.earlier.map(entry => {
          const date = new Date(entry.at)
          const timestamp = Number.isFinite(date.getTime()) ? date.toLocaleString(dateLocale, { dateStyle: 'short', timeStyle: 'short' }) : ''
          const origin = sourceNames[entry.source]
          const version = L(`Revision ${entry.version}`, `نسخهٔ ${entry.version.toLocaleString(dateLocale)}`)
          return <option key={entry.version} value={entry.version}>{[version, timestamp, origin && L(...origin)].filter(Boolean).join(' · ')}</option>
        })}
      </select>
    </label>}
    {selection?.status === 'loading' && <p role="status">{L('Loading the earlier style…', 'در حال بارگیری سبک قبلی…')}</p>}
    {selection?.status === 'failed' && <div>
      <p role="alert">{L('Could not open this revision.', 'این نسخه باز نشد.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled}
        onClick={() => void choose(selection.revision)}>{L('Retry revision', 'تلاش دوباره')}</button>
    </div>}
    {selection?.status === 'ready' && <>
      <StyleComparison current={source} previous={selection.style} L={L} />
      <p>{L('Samples use the current window width and site palette.', 'نمونه‌ها با عرض همین پنجره و رنگ‌های فعلی سایت نمایش داده می‌شوند.')}</p>
      <div className="bld-linked-actions">
        <button type="button" className="btn btn-ghost btn-sm" data-style-revert disabled={disabled}
          onClick={() => onRestore(selection.revision)}>{L('Restore this revision', 'بازگردانی این نسخه')}</button>
      </div>
    </>}
  </section>
}
