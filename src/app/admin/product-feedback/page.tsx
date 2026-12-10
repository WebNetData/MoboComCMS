'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import { RatingChip, RatingMeter } from '@/components/engage/RatingMeter'
import styles from './feedback.module.css'

type Kind = 'review' | 'question'
type Item = { id: number; status: string; body: string; title?: string; rating?: number; answer?: string; guestName?: string; product: { name: string; slug: string }; user: { name: string; email: string } | null }
type List = { items: Item[]; total: number; page: number; pages: number }

export default function ProductFeedbackPage() {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const [kind, setKind] = useState<Kind>('review')
  const [status, setStatus] = useState('PENDING')
  const [data, setData] = useState<(List & { url: string }) | null>(null)
  const [search, setSearch] = useState('')
  const [product, setProduct] = useState('')
  const [filters, setFilters] = useState({ q: '', product: '', rating: '', answer: '', sort: '', page: '1' })
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [reload, setReload] = useState(0)
  const url = `/api/admin/product-feedback?${new URLSearchParams({ kind, status, ...filters })}`
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError(''); setData(null)
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: 'no-store' })
        const body = await response.json()
        if (!response.ok) throw new Error(body?.error || 'دریافت اطلاعات انجام نشد')
        if (!controller.signal.aborted) setData({ ...body, url })
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'دریافت اطلاعات انجام نشد')
      } finally { if (!controller.signal.aborted) setLoading(false) }
    }
    void load()
    return () => controller.abort()
  }, [url, reload])
  const result = data?.url === url ? data : null
  const items = result?.items || []
  const number = (value: number) => value.toLocaleString(fa ? 'fa-IR' : 'en-US')
  async function moderate(item: Item, next: string) {
    setBusyId(item.id); setError('')
    try {
      const res = await fetch('/api/admin/product-feedback', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, kind, status: next, answer: answers[item.id] ?? item.answer ?? '' }) })
      if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.error || 'ذخیره نشد') }
      setReload(value => value + 1)
    } catch (error) { setError(error instanceof Error ? error.message : 'ذخیره نشد') }
    finally { setBusyId(null) }
  }
  return <div className={`cms-workspace ${styles.page}`}>
    <header className="mb-6"><span className="content-eyebrow">فروشگاه</span><h1 className="h2 mt-3">{fa ? 'دیدگاه‌ها و پرسش‌های محصولات' : 'Product reviews and questions'}</h1><p className="muted text-sm mt-3">{fa ? 'دیدگاه‌ها فقط از خریداران تأییدشده پذیرفته می‌شوند؛ همه، حتی مهمانان، می‌توانند پرسش ثبت کنند.' : 'Reviews require a verified purchase; everyone, including guests, can ask a question.'}</p></header>
    <form className={styles.filters} role="search" aria-label={fa ? 'فیلتر دیدگاه‌ها و پرسش‌ها' : 'Feedback filters'} onSubmit={event => { event.preventDefault(); filter({ q: search.trim(), product: product.trim() }) }}>
      <label className={styles.field}><span>{fa ? 'نوع محتوا' : 'Kind'}</span><select className={`select ${styles.select}`} value={kind} disabled={busyId !== null} onChange={e => { setKind(e.target.value as Kind); filter({}) }}><option value="review">{fa ? 'دیدگاه‌ها' : 'Reviews'}</option><option value="question">{fa ? 'پرسش‌ها' : 'Questions'}</option></select></label>
      <label className={styles.field}><span>{fa ? 'وضعیت' : 'Status'}</span><select className={`select ${styles.select}`} value={status} disabled={busyId !== null} onChange={e => { setStatus(e.target.value); filter({}) }}><option value="PENDING">{fa ? 'در انتظار بررسی' : 'Pending'}</option><option value="APPROVED">{fa ? 'تأییدشده' : 'Approved'}</option><option value="REJECTED">{fa ? 'ردشده' : 'Rejected'}</option><option value="ALL">{fa ? 'همه' : 'All'}</option></select></label>
      <label className={styles.field}><span>{fa ? 'متن یا شناسهٔ بازخورد' : 'Feedback text or ID'}</span><input type="search" className="input" maxLength={100} value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label className={styles.field}><span>{fa ? 'نامک کالا' : 'Product slug'}</span><input type="search" className="input" dir="ltr" maxLength={160} value={product} onChange={e => setProduct(e.target.value)} /></label>
      {kind === 'review'
        ? <label className={styles.field}><span>{fa ? 'امتیاز دیدگاه' : 'Rating'}</span><select className={`select ${styles.select}`} value={filters.rating} onChange={e => filter({ rating: e.target.value })}><option value="">{fa ? 'همه' : 'All'}</option>{[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{number(value)}</option>)}</select></label>
        : <label className={styles.field}><span>{fa ? 'وضعیت پاسخ' : 'Answer'}</span><select className={`select ${styles.select}`} value={filters.answer} onChange={e => filter({ answer: e.target.value })}><option value="">{fa ? 'همه' : 'All'}</option><option value="yes">{fa ? 'پاسخ‌داده‌شده' : 'Answered'}</option><option value="no">{fa ? 'بدون پاسخ' : 'Unanswered'}</option></select></label>}
      <label className={styles.field}><span>{fa ? 'ترتیب ثبت' : 'Order'}</span><select className={`select ${styles.select}`} value={filters.sort} onChange={e => filter({ sort: e.target.value })}><option value="">{fa ? 'جدیدترین' : 'Newest'}</option><option value="oldest">{fa ? 'قدیمی‌ترین' : 'Oldest'}</option></select></label>
      <div><button type="submit" className="btn btn-primary">{fa ? 'جست‌وجو' : 'Search'}</button></div>
    </form>
    {error && <div role="alert" className={styles.error}><p>{error}</p><button type="button" className="btn btn-ghost" disabled={loading || busyId !== null} onClick={() => setReload(value => value + 1)}>{fa ? 'دریافت دوباره' : 'Retry'}</button></div>}
    <section aria-label={fa ? 'نتایج' : 'Results'} aria-busy={loading}>
      {loading && <p role="status" className="muted">{fa ? 'در حال دریافت…' : 'Loading…'}</p>}
      {result && <p role="status" className="muted text-sm">{number(result.total)} {fa ? 'مورد' : 'results'}</p>}
      {!loading && !error && items.length === 0 && <p className={styles.empty}>{fa ? 'بازخوردی با این فیلترها پیدا نشد.' : 'No feedback matches these filters.'}</p>}
      <div className="store-admin-list">{items.map(item => <article className="card" key={item.id}>
        <Link href={`/products/${item.product.slug}`} target="_blank" rel="noreferrer"><strong>{item.product.name}</strong></Link>
        <p className="muted text-sm">{item.user?.name || item.user?.email || item.guestName || (fa ? 'مهمان' : 'Guest')} · {item.status}</p>
        {item.rating && <div className="rv-inline"><RatingChip value={item.rating} /><RatingMeter size="sm" value={item.rating} label={`${item.rating} از ۵`} /></div>}
        {item.title && <h2>{item.title}</h2>}<p className={styles.body}>{item.body}</p>
        {kind === 'question' && <div className="store-admin-field"><label htmlFor={`product-answer-${item.id}`}>{fa ? 'پاسخ فروشگاه' : 'Store answer'}</label><textarea id={`product-answer-${item.id}`} className="textarea" disabled={busyId === item.id} value={answers[item.id] ?? item.answer ?? ''} onChange={e => setAnswers(old => ({ ...old, [item.id]: e.target.value }))} /></div>}
        <div className={styles.actions}><button type="button" className="btn btn-primary" disabled={busyId !== null} onClick={() => void moderate(item, 'APPROVED')}>{fa ? 'تأیید' : 'Approve'}</button><button type="button" className="btn btn-ghost" disabled={busyId !== null} onClick={() => void moderate(item, 'REJECTED')}>{fa ? 'رد' : 'Reject'}</button></div>
      </article>)}</div>
      {result && result.pages > 1 && <nav className="sa-pager" aria-label={fa ? 'صفحه‌های بازخورد' : 'Feedback pages'}>
        <button type="button" className="btn btn-ghost" disabled={result.page === 1 || busyId !== null} onClick={() => filter({ page: String(result.page - 1) })}>{fa ? 'پیشین' : 'Previous'}</button>
        <span>{number(result.page)} / {number(result.pages)}</span>
        <button type="button" className="btn btn-ghost" disabled={result.page === result.pages || busyId !== null} onClick={() => filter({ page: String(result.page + 1) })}>{fa ? 'بعدی' : 'Next'}</button>
      </nav>}
    </section>
  </div>
}
