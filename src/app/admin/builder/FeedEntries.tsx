'use client'

import { useEffect, useRef, useState } from 'react'
import { feedEntryIds, MAX_FEED_ENTRIES } from '@/modules/site/domain/builder-entries'
import ChosenEntries from './ChosenFeedEntries'
import './feed-entries.css'

type Props = {
  pageId: string
  type: 'posts' | 'products'
  entries: string
  entryMode: string
  onEntries: (value: string) => void
  onMode: (value: string) => void
  L: L
}

type Endpoint = Pick<Props, 'pageId' | 'type'> & { locale: string }
type L = (en: string, fa: string) => string
type Entry = { id: number; title: string }
type SearchQuery = { q: string; after: number }
type SearchResults = { entries: Entry[]; next: number | null; q: string }
const validId = (id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2147483647

function readEntries(value: unknown): Entry[] {
  if (!Array.isArray(value)) throw new Error('Invalid entry list')
  const entries = new Map<number, Entry>()
  for (const row of value) {
    if (row && validId(row.id) && typeof row.title === 'string' && row.title.trim()) {
      entries.set(row.id, { id: row.id, title: row.title })
    }
  }
  return [...entries.values()]
}

async function requestEntries({ pageId, type, locale }: Endpoint, signal: AbortSignal, options: Partial<SearchQuery> & { selected?: string }) {
  const params = new URLSearchParams({
    pageId, options: 'feed-entries', type, locale, q: options.q ?? '', selected: options.selected ?? '', after: String(options.after ?? 0),
  })
  const response = await fetch('/api/admin/builder/templates?' + params, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Could not load entries')
  const result = await response.json()
  return {
    entries: readEntries(result.entries),
    selected: readEntries(result.selected),
    next: validId(result.next) ? result.next : null,
  }
}

function useSelectedEntries({ pageId, type, locale }: Endpoint, ids: number[]) {
  const [titles, setTitles] = useState<Record<number, string | null>>({})
  const [failed, setFailed] = useState('')
  const [attempt, setAttempt] = useState(0)
  const unresolved = ids.filter(id => !Object.hasOwn(titles, id)).join(',')

  useEffect(() => {
    if (!unresolved) return
    const controller = new AbortController()
    const { signal } = controller
    void requestEntries({ pageId, type, locale }, signal, { selected: unresolved }).then(result => {
      if (signal.aborted) return
      const resolved = new Map(result.selected.map(entry => [entry.id, entry.title]))
      const titlesById = Object.fromEntries(feedEntryIds(unresolved).map(id => [id, resolved.get(id) ?? null]))
      setTitles(current => ({ ...current, ...titlesById }))
    }).catch(() => { if (!signal.aborted) setFailed(unresolved) })
    return () => controller.abort()
  }, [pageId, type, locale, unresolved, attempt])

  const remember = (entry: Entry) => setTitles(current => ({ ...current, [entry.id]: entry.title }))
  const retry = () => { setFailed(''); setAttempt(value => value + 1) }
  return { titles, failed: !!unresolved && unresolved === failed, remember, retry }
}

function useEntrySearch(source: Endpoint) {
  const [results, setResults] = useState<SearchResults | null>(null)
  const [state, setState] = useState<{ status: 'idle' | 'pending' } | { status: 'failed'; query: SearchQuery }>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function search(q: string, after = 0) {
    request.current?.abort()
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setState({ status: 'pending' })
    if (!after) setResults(null)
    try {
      const result = await requestEntries(source, signal, { q, after })
      if (signal.aborted) return
      setResults(current => {
        const prior = after && current?.q === q ? current.entries : []
        const entries = new Map([...prior, ...result.entries].map(entry => [entry.id, entry]))
        const next = result.next !== null && result.next !== after ? result.next : null
        return { entries: [...entries.values()], next, q }
      })
      setState({ status: 'idle' })
    } catch {
      if (!signal.aborted) setState({ status: 'failed', query: { q, after } })
    }
  }

  return { results, pending: state.status === 'pending', failure: state.status === 'failed' ? state.query : null, search }
}


function EntryResults({ results, ids, full, add, L }: {
  results: SearchResults
  ids: number[]
  full: boolean
  add: (entry: Entry) => void
  L: L
}) {
  const selectedIds = new Set(ids)
  const number = (value: number) => value.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  if (!results.entries.length) return <p role="status">{results.next
    ? L('No matches on this page.', 'در این صفحه نتیجه‌ای پیدا نشد.')
    : L('No matches.', 'نتیجه‌ای پیدا نشد.')}</p>
  return <>
    <p role="status" className="muted">{L(
      `${number(results.entries.length)} results loaded`, `${number(results.entries.length)} نتیجه بارگیری شد`,
    )}</p>
    <ul className="bld-feed-entry-results" aria-label={L('Matching items', 'نتیجهٔ جست‌وجو')}>
      {results.entries.map(entry => {
        const selected = selectedIds.has(entry.id)
        const label = selected ? L('Selected', 'انتخاب شده') : L('Add', 'افزودن')
        return <li key={entry.id}>
          <bdi>{entry.title} · {number(entry.id)}</bdi>
          <div className="bld-feed-entry-actions">
            <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-add={entry.id}
              aria-disabled={selected || full} aria-label={label + ' ' + entry.title + ' · ' + number(entry.id)}
              onClick={() => add(entry)}>{label}</button>
          </div>
        </li>
      })}
    </ul>
  </>
}

function EntryPicker({ pageId, type, locale, ids, manual, onChange, L }: Endpoint & {
  ids: number[]
  manual: boolean
  onChange: (ids: number[]) => void
  L: L
}) {
  const source = { pageId, type, locale }
  const { titles, failed, retry, remember } = useSelectedEntries(source, ids)
  const { results, pending, failure, search } = useEntrySearch(source)
  const [term, setTerm] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const number = (value: number) => value.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const full = ids.length >= MAX_FEED_ENTRIES
  const submit = () => { if (!pending) void search(term.trim()) }

  function add(entry: Entry) {
    if (full || ids.includes(entry.id)) return
    remember(entry)
    onChange([...ids, entry.id])
  }

  return <div className="bld-feed-entry-picker">
    {ids.length > 0 && <ChosenEntries ids={ids} titles={titles} manual={manual} L={L}
      onChange={onChange} focusSearch={() => field.current?.focus()} />}
    {ids.some(id => titles[id] === undefined) && !failed && <p role="status">{L('Loading selected titles…', 'در حال بارگیری عنوان‌ها…')}</p>}
    {failed && <div>
      <p role="alert">{L('Could not load the selected titles.', 'عنوان موارد انتخابی بارگیری نشد.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-retry-names="" onClick={retry}>
        {L('Retry', 'تلاش دوباره')}
      </button>
    </div>}
    {ids.some(id => titles[id] === null) && <p role="alert">{L(
      'Some saved items are unavailable. Review or remove them before saving.',
      'بعضی از موارد ذخیره‌شده در دسترس نیستند. پیش از ذخیره، آن‌ها را بررسی یا حذف کنید.',
    )}</p>}
    <div className="bld-feed-entry-search">
      <label className="bld-field">
        <span>{type === 'posts' ? L('Post title', 'عنوان مطلب') : L('Product name', 'نام محصول')}</span>
        <input ref={field} type="search" dir="auto" className="input" value={term} data-feed-entry-search="" maxLength={80}
          onChange={event => setTerm(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            submit()
          }} />
      </label>
      <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-submit="" aria-disabled={pending}
        onClick={submit}>{term.trim() ? L('Search', 'جست‌وجو') : L('Browse items', 'نمایش فهرست')}</button>
    </div>
    <p className="muted" role="status">{full
      ? L('Selection full. Remove an item to add another.', 'ظرفیت انتخاب تکمیل است. برای افزودن موردی دیگر، یکی را حذف کنید.')
      : L(`${number(ids.length)} of ${number(MAX_FEED_ENTRIES)} selected`, `${number(ids.length)} از ${number(MAX_FEED_ENTRIES)} مورد انتخاب شده`)}</p>
    {pending && <p role="status">{L('Searching…', 'در حال جست‌وجو…')}</p>}
    {failure && <div>
      <p role="alert">{L('Search failed. Please try again.', 'جست‌وجو انجام نشد. دوباره تلاش کنید.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-retry=""
        onClick={() => void search(failure.q, failure.after)}>{L('Retry', 'تلاش دوباره')}</button>
    </div>}
    {results && <EntryResults results={results} ids={ids} full={full} add={add} L={L} />}
    {results?.next && !failure && <button type="button" className="btn btn-ghost btn-sm"
      data-feed-entry-more="" aria-disabled={pending}
      onClick={() => { if (!pending && results.next !== null) void search(results.q, results.next) }}>
      {L('Load more', 'بارگیری بیشتر')}
    </button>}
  </div>
}

export default function FeedEntries({ pageId, type, entries, entryMode, onEntries, onMode, L }: Props) {
  const [choosingFrom, setChoosingFrom] = useState<string | null>(null)
  const ids = feedEntryIds(entries)
  const missing = !!entries && ids.length === 0
  const choosing = choosingFrom === entries
  const scope = choosing || ids.length ? 'choose' : missing ? 'missing' : 'all'
  const manual = entryMode === 'manual'
  const all = type === 'posts' ? L('All posts', 'همهٔ مطالب') : L('All products', 'همهٔ محصولات')
  const choose = type === 'posts' ? L('Choose posts', 'انتخاب مطالب') : L('Choose products', 'انتخاب محصولات')

  return <fieldset className="bld-feed-entries">
    <legend>{type === 'posts' ? L('Post selection', 'گزینش مطالب') : L('Product selection', 'گزینش محصولات')}</legend>
    <label className="bld-field">
      <span>{L('Items in this list', 'موارد این فهرست')}</span>
      <select className="select" data-feed-entry-scope="" value={scope} onChange={event => {
        const next = event.currentTarget.value
        setChoosingFrom(next === 'choose' ? entries : null)
        if (next === 'all') onEntries('')
      }}>
        <option value="all">{all}</option>
        <option value="choose">{choose}</option>
        {missing && <option value="missing" disabled>{L('Unavailable selection', 'انتخاب نامعتبر')}</option>}
      </select>
    </label>
    {missing && <div>
      <p role="alert">{L('The saved selection is invalid. Choose replacements or clear the filter.', 'انتخاب ذخیره‌شده معتبر نیست. موارد دیگری انتخاب کنید یا فیلتر را پاک کنید.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-clear=""
        onClick={() => { setChoosingFrom(null); onEntries('') }}>{L('Clear filter', 'پاک کردن فیلتر')}</button>
    </div>}
    {scope === 'choose' && !entries && <p className="muted">{L(
      'This filter takes effect when you add the first item.',
      'این فیلتر با افزودن اولین مورد فعال می‌شود.',
    )}</p>}
    {scope === 'choose' && <>
      <label className="bld-field">
        <span>{L('Selection mode', 'روش انتخاب')}</span>
        <select className="select" data-feed-entry-mode="" value={manual ? 'manual' : entryMode === 'exclude' ? 'exclude' : 'include'}
          onChange={event => onMode(event.currentTarget.value)}>
          <option value="include">{L('Include in list order', 'نمایش طبق ترتیب فهرست')}</option>
          <option value="exclude">{L('Exclude from results', 'حذف از نتایج')}</option>
          <option value="manual">{L('Show in the chosen order', 'نمایش به ترتیب انتخاب')}</option>
        </select>
      </label>
      <EntryPicker key={[pageId, type, L('en', 'fa')].join(':')} pageId={pageId} type={type} locale={L('en', 'fa')} ids={ids} manual={manual} L={L}
        onChange={next => {
          setChoosingFrom(next.length ? null : '')
          onEntries(next.join(','))
        }} />
    </>}
  </fieldset>
}
