'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import { Icon } from '@/components/media/PortalIcons'
import { useRouter } from '@/platform/routing/navigation'
import { useI18n } from '@/i18n/LocaleProvider'
import styles from './EditorialCollections.module.css'

type Row = {
  id: number
  title: string
  visibility: string
  publishAt?: string | null
  staffAuthored: boolean
  owner: { name: string }
  _count: { items: number; reactions: number }
}
type Listing = { items: Row[]; page: number; pages: number; total: number }

function CollectionRow({ row, fa, busy, onCurate }: {
  row: Row
  fa: boolean
  busy: number | null
  onCurate: (row: Row) => void
}) {
  const featured = row.visibility === 'EDITORIAL'
  const href = row.staffAuthored ? `/admin/collections/${row.id}` : `/collections/${row.id}`
  const number = (value: number) => value.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const status = row.staffAuthored
    ? featured ? (fa ? 'منتشرشده' : 'Published') : row.publishAt ? (fa ? 'زمان‌بندی‌شده' : 'Scheduled') : (fa ? 'پیش‌نویس' : 'Draft')
    : featured ? (fa ? 'منتخب' : 'Featured') : (fa ? 'عمومی' : 'Public')
  const action = featured ? (fa ? 'حذف از منتخب‌ها' : 'Unfeature') : (fa ? 'انتخاب تحریریه' : 'Feature')
  const pending = busy === row.id

  return <li className={styles.row}>
    <Link href={href} className={styles.identity}>
      <span className={styles.tile} aria-hidden="true"><Icon name={row.staffAuthored ? 'folder' : 'grid'} size={18} /></span>
      <span className={styles.details}>
        <strong dir="auto">{row.title}</strong>
        <span className={styles.metadata}>
          {!row.staffAuthored && <bdi>{row.owner.name || (fa ? 'کاربر' : 'Member')}</bdi>}
          <span>{number(row._count.items)} {fa ? 'مورد' : 'items'}</span>
          <span>{number(row._count.reactions)} {fa ? 'پسند' : 'likes'}</span>
        </span>
      </span>
    </Link>
    <div className={styles.rowActions}>
      <span className={styles.badge} data-featured={featured}>{status}</span>
      {row.staffAuthored ? <Link className="btn btn-ghost btn-sm" href={href}>{fa ? 'ویرایش' : 'Edit'}</Link> :
        <button className="btn btn-ghost btn-sm" type="button" disabled={busy !== null} onClick={() => onCurate(row)}>
          {pending ? (fa ? 'در حال ذخیره…' : 'Saving…') : action}
        </button>}
    </div>
  </li>
}

function EmptyCollections({ members, fa, filtered }: { members?: boolean; fa: boolean; filtered: boolean }) {
  const message = filtered ? (fa ? 'مجموعه‌ای با این فیلترها پیدا نشد.' : 'No collections match these filters.') : members
    ? (fa ? 'مجموعهٔ عمومی برای انتخاب پیدا نشد.' : 'No public collections found.')
    : (fa ? 'هنوز مجموعه‌ای برای سایت نساخته‌اید.' : 'No collection written for the site yet.')
  return <div className={styles.empty}>
    <span className={styles.tile} aria-hidden="true"><Icon name={members ? 'grid' : 'folder'} size={20} /></span>
    <p>{message}</p>
  </div>
}

export default function AdminCollectionsPage() {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const router = useRouter()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ q: '', source: '', state: '', sort: '' })
  const [listing, setListing] = useState<Listing | null>(null)
  const [retry, setRetry] = useState(0)
  const [listFailed, setListFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const createRunning = useRef(false)
  const query = new URLSearchParams({ desk: '1', page: String(page), ...filters }).toString()

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/admin/collections?${query}`, { cache: 'no-store', signal })
      if (!response.ok) throw new Error()
      const next = await response.json() as Listing
      if (!Array.isArray(next.items)) throw new Error()
      if (!signal?.aborted) setListing(next)
    } catch {
      if (!signal?.aborted) setListFailed(true)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load, retry])

  function changePage(next: number) {
    setListFailed(false)
    setLoading(true)
    setPage(next)
  }

  function filter(patch: Partial<typeof filters>) {
    if (Object.entries(patch).every(([key, value]) => filters[key as keyof typeof filters] === value) && page === 1) return
    changePage(1)
    setFilters(current => ({ ...current, ...patch }))
  }

  async function curate(row: Row) {
    setBusy(row.id)
    setError('')
    const on = row.visibility !== 'EDITORIAL'
    const fallback = fa ? 'تغییر وضعیت انجام نشد.' : 'Could not change status.'
    try {
      const response = await fetch(`/api/admin/collections/${row.id}/feature`, { method: on ? 'PUT' : 'DELETE' })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        setError(result.error || fallback)
        return
      }
      setListFailed(false)
      await load()
    } catch {
      setError(fallback)
    } finally {
      setBusy(null)
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy !== null || createRunning.current || !title.trim()) return
    createRunning.current = true
    setBusy(-1)
    setError('')
    const fallback = fa ? 'ساخت مجموعه انجام نشد.' : 'Could not create the collection.'
    try {
      const response = await fetch('/api/admin/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      })
      const result = await response.json()
      if (!response.ok || !Number.isSafeInteger(result.id)) {
        setError(result.error || fallback)
        return
      }
      router.push(`/admin/collections/${result.id}`)
    } catch {
      setError(fallback)
    } finally {
      createRunning.current = false
      setBusy(null)
    }
  }

  const own = listing?.items.filter((row) => row.staffAuthored) || []
  const members = listing?.items.filter((row) => !row.staffAuthored) || []
  const createPending = busy === -1
  const canShowLists = !loading && !listFailed && listing
  const filtered = Boolean(filters.q || filters.source || filters.state)

  return <div className={styles.page} data-workspace-collections="editorial">
    <header className={styles.header}>
      <div>
        <h1>{fa ? 'مجموعه‌های منتخب' : 'Editorial collections'}</h1>
        <p>{fa ? 'مجموعه‌های سایت را بسازید و از میان مجموعه‌های عمومی کاربران، منتخب‌های تحریریه را تعیین کنید.' : 'Create the site’s collections and feature public collections from members.'}</p>
      </div>
      <Link className="btn btn-ghost" href="/collections"><Icon name="eye" size={18} />{fa ? 'نمای عمومی' : 'Public view'}</Link>
    </header>

    {error && <p role="alert" className={styles.error}>{error}</p>}
    <form className="sa-card sa-toolbar" role="search" aria-label={fa ? 'فیلترهای مجموعه‌های منتخب' : 'Editorial collection filters'} onSubmit={event => { event.preventDefault(); filter({ q: search.trim() }) }}>
      <label className="sa-field"><span>{fa ? 'متن یا شناسهٔ مجموعه' : 'Collection text or ID'}</span><input type="search" className="input" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary" disabled={busy !== null}>{fa ? 'جست‌وجو' : 'Search'}</button>
      <label className="sa-field"><span>{fa ? 'منبع مجموعه' : 'Collection source'}</span><select className="select" value={filters.source} disabled={busy !== null} onChange={event => filter({ source: event.target.value })}><option value="">{fa ? 'همه' : 'All'}</option><option value="staff">{fa ? 'تحریریه' : 'Editorial'}</option><option value="member">{fa ? 'کاربران' : 'Members'}</option></select></label>
      <label className="sa-field"><span>{fa ? 'وضعیت مجموعه' : 'Collection status'}</span><select className="select" value={filters.state} disabled={busy !== null} onChange={event => filter({ state: event.target.value })}><option value="">{fa ? 'همه' : 'All'}</option><option value="draft">{fa ? 'پیش‌نویس' : 'Draft'}</option><option value="scheduled">{fa ? 'زمان‌بندی‌شده' : 'Scheduled'}</option><option value="public">{fa ? 'منتشرشده یا عمومی' : 'Published or public'}</option><option value="featured">{fa ? 'منتخب کاربران' : 'Featured member lists'}</option></select></label>
      <label className="sa-field"><span>{fa ? 'ترتیب مجموعه‌ها' : 'Collection order'}</span><select className="select" value={filters.sort} disabled={busy !== null} onChange={event => filter({ sort: event.target.value })}><option value="">{fa ? 'ترتیب تحریریه' : 'Editorial order'}</option><option value="liked">{fa ? 'بیشترین پسند' : 'Most liked'}</option></select></label>
      {canShowLists && <small className="sa-sub" role="status">{canShowLists.total.toLocaleString(fa ? 'fa-IR' : 'en-US')} {fa ? 'مجموعه' : 'collections'}</small>}
    </form>
    <section className={`sa-card ${styles.section}`} aria-labelledby="editorial-collections">
      <header className={styles.sectionHeader}>
        <span className={styles.tile} aria-hidden="true"><Icon name="folder" size={20} /></span>
        <h2 id="editorial-collections">{fa ? 'مجموعه‌های سایت' : 'The site’s collections'}</h2>
      </header>
      <form className={styles.form} onSubmit={create} aria-busy={createPending}>
        <label htmlFor="editorial-collection-title">{fa ? 'عنوان مجموعهٔ تازه' : 'New collection title'}</label>
        <input id="editorial-collection-title" className="input" dir="auto" value={title} maxLength={120} required onChange={(event) => setTitle(event.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={busy !== null || !title.trim()}>
          {createPending ? (fa ? 'در حال ساخت…' : 'Creating…') : (fa ? 'ساخت پیش‌نویس' : 'Create draft')}
        </button>
      </form>
      {loading && <p className={styles.notice} role="status">{fa ? 'در حال بارگذاری…' : 'Loading…'}</p>}
      {listFailed && <div className={styles.notice}>
        <p role="alert">{fa ? 'فهرست مجموعه‌ها بارگذاری نشد.' : 'Could not load collections.'}</p>
        <button type="button" className="btn btn-ghost" disabled={busy !== null} onClick={() => {
          setListFailed(false)
          setLoading(true)
          setRetry((value) => value + 1)
        }}><Icon name="refresh" size={16} />{fa ? 'تلاش دوباره' : 'Retry'}</button>
      </div>}
      {canShowLists && (own.length > 0 ? <ul role="list" className={`collections-admin-list ${styles.list}`}>
        {own.map((row) => <CollectionRow key={row.id} row={row} fa={fa} busy={busy} onCurate={curate} />)}
      </ul> : <EmptyCollections fa={fa} filtered={filtered} />)}
    </section>

    <section className={`sa-card ${styles.section}`} aria-labelledby="member-collections">
      <header className={styles.sectionHeader}>
        <span className={styles.tile} aria-hidden="true"><Icon name="grid" size={20} /></span>
        <h2 id="member-collections">{fa ? 'مجموعه‌های عمومی کاربران' : 'Members’ public collections'}</h2>
      </header>
      {canShowLists && (members.length > 0 ? <ul role="list" className={`collections-admin-list ${styles.list}`}>
        {members.map((row) => <CollectionRow key={row.id} row={row} fa={fa} busy={busy} onCurate={curate} />)}
      </ul> : <EmptyCollections members fa={fa} filtered={filtered} />)}
    </section>

    {canShowLists && canShowLists.pages > 1 && <nav className="collections-pages" aria-label={fa ? 'صفحه‌بندی' : 'Pagination'}>
      <button className="btn btn-ghost btn-sm" type="button" disabled={canShowLists.page <= 1 || busy !== null} onClick={() => changePage(canShowLists.page - 1)}>{fa ? 'قبلی' : 'Previous'}</button>
      <bdi>{canShowLists.page} / {canShowLists.pages}</bdi>
      <button className="btn btn-ghost btn-sm" type="button" disabled={canShowLists.page >= canShowLists.pages || busy !== null} onClick={() => changePage(canShowLists.page + 1)}>{fa ? 'بعدی' : 'Next'}</button>
    </nav>}
  </div>
}
