'use client'

import { useEffect, useRef, useState } from 'react'
import { feedAuthorIds, MAX_FEED_AUTHORS } from '@/modules/site/domain/builder-authors'
import './journal-authors.css'

type L = (en: string, fa: string) => string
type Author = { id: number; name: string }
type SearchQuery = { q: string; after: number }
type SearchResults = { authors: Author[]; next: number | null; q: string }
const validId = (id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2147483647

function readAuthors(value: unknown): Author[] {
  if (!Array.isArray(value)) throw new Error('Invalid author list')
  const authors = new Map<number, Author>()
  for (const row of value) {
    if (row && validId(row.id) && typeof row.name === 'string' && row.name.trim()) {
      authors.set(row.id, { id: row.id, name: row.name })
    }
  }
  return [...authors.values()]
}

async function requestAuthors(pageId: string, signal: AbortSignal, options: Partial<SearchQuery> & { selected?: string }) {
  const params = new URLSearchParams({
    pageId, options: 'journal-authors', q: options.q ?? '', selected: options.selected ?? '', after: String(options.after ?? 0),
  })
  const response = await fetch('/api/admin/builder/templates?' + params, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Could not load authors')
  const result = await response.json()
  return {
    authors: readAuthors(result.authors),
    selected: readAuthors(result.selected),
    next: validId(result.next) ? result.next : null,
  }
}

function useSelectedAuthors(pageId: string, ids: number[]) {
  const [names, setNames] = useState<Record<number, string | null>>({})
  const [failed, setFailed] = useState('')
  const [attempt, setAttempt] = useState(0)
  const unresolved = ids.filter(id => !Object.hasOwn(names, id)).join(',')

  useEffect(() => {
    if (!unresolved) return
    const controller = new AbortController()
    const { signal } = controller
    void requestAuthors(pageId, signal, { selected: unresolved }).then(result => {
      if (signal.aborted) return
      const resolved = new Map(result.selected.map(author => [author.id, author.name]))
      const namesById = Object.fromEntries(feedAuthorIds(unresolved).map(id => [id, resolved.get(id) ?? null]))
      setNames(current => ({ ...current, ...namesById }))
    }).catch(() => { if (!signal.aborted) setFailed(unresolved) })
    return () => controller.abort()
  }, [pageId, unresolved, attempt])

  const remember = (author: Author) => setNames(current => ({ ...current, [author.id]: author.name }))
  const retry = () => { setFailed(''); setAttempt(value => value + 1) }
  return { names, failed: !!unresolved && unresolved === failed, remember, retry }
}

function useAuthorSearch(pageId: string) {
  const [results, setResults] = useState<SearchResults | null>(null)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<SearchQuery | null>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function search(q: string, after = 0) {
    request.current?.abort()
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setPending(true)
    setFailure(null)
    if (!after) setResults(null)
    try {
      const result = await requestAuthors(pageId, signal, { q, after })
      if (signal.aborted) return
      setResults(current => {
        const prior = after && current?.q === q ? current.authors : []
        const authors = new Map([...prior, ...result.authors].map(author => [author.id, author]))
        const next = result.next !== null && result.next > after ? result.next : null
        return { authors: [...authors.values()], next, q }
      })
    } catch {
      if (!signal.aborted) setFailure({ q, after })
    } finally {
      if (!signal.aborted) setPending(false)
    }
  }

  return { results, pending, failure, search }
}

function AuthorFinder({ pageId, ids, onChange, L }: {
  pageId: string
  ids: number[]
  onChange: (ids: number[]) => void
  L: L
}) {
  const number = (value: number) => value.toLocaleString(L('en-US', 'fa-IR'))
  const { names, failed: lookupFailed, remember, retry } = useSelectedAuthors(pageId, ids)
  const { results, pending, failure, search } = useAuthorSearch(pageId)
  const [term, setTerm] = useState('')
  const searchInput = useRef<HTMLInputElement | null>(null)
  const full = ids.length >= MAX_FEED_AUTHORS

  function add(author: Author) {
    if (full || ids.includes(author.id)) return
    remember(author)
    onChange([...ids, author.id].sort((a, b) => a - b))
  }

  const authorName = (id: number) => {
    const display = number(id)
    if (names[id] === null) return L(`Unavailable author (${display})`, `نویسندهٔ غیرقابل دسترس (${display})`)
    return names[id] ? names[id] + ' · ' + display : L(`Author ${display}`, `نویسندهٔ ${display}`)
  }
  const submit = () => { if (!pending) void search(term.trim()) }

  return <div className="bld-journal-author-finder">
    {ids.length > 0 && <ul className="bld-journal-author-list" aria-label={L('Selected authors', 'نویسندگان انتخاب‌شده')}>
      {ids.map(id => <li key={id}>
        <bdi>{authorName(id)}</bdi>
        <button type="button" className="btn btn-ghost btn-sm" data-journal-author-remove={id}
          aria-label={L('Remove ', 'حذف ') + authorName(id)}
          onClick={() => {
            searchInput.current?.focus()
            onChange(ids.filter(selected => selected !== id))
          }}>{L('Remove', 'حذف')}</button>
      </li>)}
    </ul>}
    {lookupFailed && <div>
      <p role="alert">{L('Could not load selected author names.', 'نام نویسندگان انتخاب‌شده بارگیری نشد.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-journal-author-retry-names="" onClick={retry}>
        {L('Retry', 'تلاش دوباره')}
      </button>
    </div>}
    <div className="bld-journal-author-search">
      <label className="bld-field">
        <span>{L('Author name', 'نام نویسنده')}</span>
        <input ref={searchInput} type="search" dir="auto" className="input" value={term} maxLength={80}
          data-journal-author-search="" onChange={event => setTerm(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            submit()
          }} />
      </label>
      <button type="button" className="btn btn-ghost btn-sm" data-journal-author-submit="" aria-disabled={pending}
        onClick={submit}>{L('Search authors', 'جست‌وجوی نویسندگان')}</button>
    </div>
    <p className="muted" role="status">{full
      ? L('Author limit reached. Remove one to add another.', 'به سقف انتخاب رسیدید. برای افزودن نویسنده‌ای دیگر، یکی را حذف کنید.')
      : L(`${number(ids.length)} of ${number(MAX_FEED_AUTHORS)} authors selected`, `${number(ids.length)} از ${number(MAX_FEED_AUTHORS)} نویسنده انتخاب شده`)}</p>
    {pending && <p role="status">{L('Searching…', 'در حال جست‌وجو…')}</p>}
    {failure && <div>
      <p role="alert">{L('Could not search authors.', 'جست‌وجوی نویسندگان انجام نشد.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-journal-author-retry=""
        onClick={() => void search(failure.q, failure.after)}>{L('Retry', 'تلاش دوباره')}</button>
    </div>}
    {results && (results.authors.length === 0
      ? <p role="status">{results.next ? L('No matches on this page.', 'در این صفحه نویسنده‌ای پیدا نشد.') : L('No authors found.', 'نویسنده‌ای پیدا نشد.')}</p>
      : <ul className="bld-journal-author-list bld-journal-author-results" aria-label={L('Matching authors', 'نتیجهٔ جست‌وجوی نویسندگان')}>
        {results.authors.map(author => {
          const selected = ids.includes(author.id)
          return <li key={author.id}>
            <bdi>{author.name} · {number(author.id)}</bdi>
            <button type="button" className="btn btn-ghost btn-sm" data-journal-author-add={author.id}
              aria-disabled={selected || full} aria-label={(selected ? L('Selected ', 'انتخاب‌شده ') : L('Add ', 'افزودن ')) + author.name + ' · ' + number(author.id)}
              onClick={() => add(author)}>{selected ? L('Selected', 'انتخاب شده') : L('Add', 'افزودن')}</button>
          </li>
        })}
      </ul>)}
    {results?.next && !failure && <button type="button" className="btn btn-ghost btn-sm"
      data-journal-author-more="" aria-disabled={pending}
      onClick={() => { if (!pending && results.next !== null) void search(results.q, results.next) }}>
      {L('More authors', 'نویسندگان بیشتر')}
    </button>}
  </div>
}

export default function JournalAuthors({ pageId, authors, authorMode, onAuthors, onMode, L }: {
  pageId: string
  authors: string
  authorMode: string
  onAuthors: (value: string) => void
  onMode: (value: 'include' | 'exclude') => void
  L: L
}) {
  const [choosing, setChoosing] = useState(false)
  const ids = feedAuthorIds(authors)
  const current = authors === '@current'
  const missing = !current && !!authors && ids.length === 0
  const scope = missing ? 'missing' : current ? 'current' : (ids.length || choosing ? 'choose' : 'all')
  return <fieldset className="bld-journal-authors">
    <legend>{L('Authors', 'نویسندگان')}</legend>
    <label className="bld-field">
      <span>{L('Author filter', 'فیلتر نویسنده')}</span>
      <select className="select" data-journal-author-scope="" value={scope}
        onChange={event => {
          const next = event.currentTarget.value
          setChoosing(next === 'choose')
          if (next === 'current') onAuthors('@current')
          else if (next === 'all' || current || missing) onAuthors('')
        }}>
        <option value="all">{L('All authors', 'همهٔ نویسندگان')}</option>
        <option value="current">{L('Current article’s author', 'نویسندهٔ مقالهٔ فعلی')}</option>
        <option value="choose">{L('Choose authors', 'انتخاب نویسندگان')}</option>
        {missing && <option value="missing" disabled>{L('Unavailable selection', 'انتخاب در دسترس نیست')}</option>}
      </select>
    </label>
    {current && <p className="muted">{L(
      'Uses the author of the article being viewed. This filter returns no results on pages without an article.',
      'از نویسندهٔ مقاله‌ای که در حال نمایش است استفاده می‌کند. در صفحه‌ای که مقاله‌ای ندارد، این فیلتر نتیجه‌ای برنمی‌گرداند.',
    )}</p>}
    {missing && <div>
      <p role="alert">{L('The saved author selection is invalid. Choose authors or clear the filter.', 'انتخاب ذخیره‌شدهٔ نویسندگان معتبر نیست. نویسنده انتخاب کنید یا فیلتر را پاک کنید.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-journal-author-reset=""
        onClick={() => { setChoosing(false); onAuthors('') }}>{L('Clear author filter', 'پاک کردن فیلتر نویسنده')}</button>
    </div>}
    {scope === 'choose' && <AuthorFinder pageId={pageId} ids={ids} L={L} onChange={values => {
      setChoosing(true)
      onAuthors(values.join(','))
    }} />}
    {(current || ids.length > 0) && <label className="bld-field">
      <span>{L('Author matching', 'روش تطبیق نویسندگان')}</span>
      <select className="select" data-journal-author-mode="" value={authorMode === 'exclude' ? 'exclude' : 'include'}
        onChange={event => onMode(event.currentTarget.value === 'exclude' ? 'exclude' : 'include')}>
        <option value="include">{L('Show these authors', 'نمایش مطالب این نویسندگان')}</option>
        <option value="exclude">{L('Exclude these authors', 'حذف مطالب این نویسندگان از نتایج')}</option>
      </select>
    </label>}
  </fieldset>
}
