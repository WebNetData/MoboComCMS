'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { RatingChip, RatingMeter } from '@/components/engage/RatingMeter'
import { ITEM_LABEL, REVIEWABLE } from '@/modules/content/domain/items'

type Review = { id: number; rating: number; body: string; status: string; verified: string; scores: { label: string; score: number }[]; createdAt: string; user: { id: number; name: string; email: string }; item: { key: string; title: string; url: string; label: string } }
type Data = { total: number; page: number; pages: number; counts: Record<string, number>; reviews: Review[] }
const VERIFIED: Record<string, string> = { PURCHASE: 'خریدار', DOWNLOAD: 'دانلود کرده', WATCH: 'تماشا کرده', LISTEN: 'شنیده' }
const STATUSES = [{ key: 'PENDING', label: 'در انتظار تأیید' }, { key: 'APPROVED', label: 'منتشرشده' }, { key: 'REJECTED', label: 'ردشده' }, { key: 'ALL', label: 'همهٔ نظرهای متنی' }]

/** Moderation queue for item reviews (software, games, films, music). */
export default function AdminReviewsPage() {
  const [status, setStatus] = useState('PENDING')
  const [page, setPage] = useState(1)
  const [kind, setKind] = useState('')
  const [rating, setRating] = useState('')
  const [sort, setSort] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<Data | null>(null)
  const [busy, setBusy] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  const query = new URLSearchParams({ status, page: String(page), kind, rating, q, sort }).toString()
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(`/api/admin/reviews?${query}`, { cache: 'no-store', signal: controller.signal }).catch(() => null)
      const body = await response?.json().catch(() => null)
      if (controller.signal.aborted) return
      setLoadError(response?.ok && body ? '' : body?.error || 'دریافت اطلاعات ناموفق بود')
      setData(response?.ok && body ? body : null)
    }
    void load()
    return () => controller.abort()
  }, [query, revision])

  async function act(id: number, action: 'approve' | 'reject' | 'delete') {
    if (action === 'delete' && !window.confirm('این نظر و امتیاز آن کاملاً حذف شود؟')) return
    setBusy(id); setMessage(null)
    const response = await fetch('/api/admin/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    setBusy(0)
    if (!response?.ok) { setMessage({ text: body?.error || 'انجام نشد', error: true }); return }
    setMessage({ text: action === 'approve' ? 'نظر منتشر شد و به نویسنده اطلاع داده شد' : action === 'reject' ? 'نظر رد شد (امتیاز آن هم حساب نمی‌شود)' : 'نظر حذف شد', error: false })
    setRevision((value) => value + 1)
  }

  return <div className="xm-page" dir="rtl">
    <header className="tb-hero"><div><span className="tb-eyebrow">نظرها و امتیازها</span><h1>امتیازها و نظرهای کاربران</h1><p>امتیاز بدون متن فوراً ثبت می‌شود؛ نظرهای متنی (اگر در تنظیمات ماژول فعال باشد) پیش از نمایش اینجا تأیید می‌شوند. نظر ردشده در میانگین امتیاز حساب نمی‌شود.</p></div></header>
    <nav className="tb-tabs" aria-label="وضعیت">
      {STATUSES.map((item) => <button key={item.key} type="button" aria-pressed={status === item.key} className={status === item.key ? 'is-active' : ''} onClick={() => { setStatus(item.key); setPage(1) }}>{item.label}{data && <span>{(data.counts[item.key] ?? 0).toLocaleString('fa-IR')}</span>}</button>)}
    </nav>
    <form className="fa-inline fa-wrap" role="search" aria-label="فیلترهای نظر" onSubmit={(event) => { event.preventDefault(); setQ(search.trim()); setPage(1) }}>
      <label className="studio-field"><span>متن یا شناسهٔ نظر</span><input className="input" type="search" value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">جست‌وجو</button>
      <label className="studio-field"><span>بخش</span><select className="select" value={kind} onChange={(event) => { setKind(event.target.value); setPage(1) }}><option value="">همهٔ بخش‌ها</option>{REVIEWABLE.filter((type) => type !== 'business').map((type) => <option key={type} value={type}>{ITEM_LABEL[type].many}</option>)}</select></label>
      <label className="studio-field"><span>امتیاز نظر</span><select className="select" value={rating} onChange={(event) => { setRating(event.target.value); setPage(1) }}><option value="">همهٔ امتیازها</option>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value.toLocaleString('fa-IR')}</option>)}</select></label>
      <label className="studio-field"><span>ترتیب</span><select className="select" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1) }}><option value="">جدیدترین</option><option value="oldest">قدیمی‌ترین</option></select></label>
    </form>
    {message && <div className={`xm-notice${message.error ? ' is-error' : ''}`} role="status">{message.text}</div>}
    {loadError && <div className="xm-notice is-error" role="alert">{loadError} <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRevision((value) => value + 1)}>تلاش دوباره</button></div>}
    <div className="fa-list">
      {data?.reviews.map((review) => <article key={review.id} className="card fa-flag">
        <header>
          <div><span className="badge">{review.item.label}</span> {review.item.url ? <Link href={review.item.url} target="_blank"><b>{review.item.title}</b></Link> : <b>{review.item.title}</b>}</div>
          <span className="rv-inline"><RatingChip value={review.rating} /><RatingMeter size="sm" value={review.rating} label={`${review.rating} از ۵`} /></span>
        </header>
        <p className="fa-excerpt" dir="auto">{review.body || <span className="muted">(فقط امتیاز)</span>}</p>
        {(review.verified || review.scores.length > 0) && <ul className="rv-scores">
          {review.verified && <li><span className="rv-badge">✓ {VERIFIED[review.verified] || 'تجربهٔ تأییدشده'}</span></li>}
          {review.scores.map((score) => <li key={score.label}>{score.label} <b>{score.score.toLocaleString('fa-IR')}</b></li>)}
        </ul>}
        <small className="muted">{review.user.name || 'بی‌نام'} · <bdi>{review.user.email}</bdi> · {new Date(review.createdAt).toLocaleString('fa-IR')} · {review.status === 'PENDING' ? 'در انتظار' : review.status === 'APPROVED' ? 'منتشرشده' : 'ردشده'}</small>
        <div className="fa-inline fa-wrap">
          {review.status !== 'APPROVED' && <button type="button" className="btn btn-primary btn-sm" disabled={busy === review.id} onClick={() => void act(review.id, 'approve')}>✓ انتشار</button>}
          {review.status !== 'REJECTED' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy === review.id} onClick={() => void act(review.id, 'reject')}>رد</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy === review.id} onClick={() => void act(review.id, 'delete')}>حذف</button>
        </div>
      </article>)}
      {data && !data.reviews.length && <div className="tb-empty">نظری با این فیلترها پیدا نشد.</div>}
      {!data && !loadError && <div className="tb-empty">در حال بارگذاری…</div>}
    </div>
    {data && data.pages > 1 && <div className="fa-inline" style={{ justifyContent: 'center', marginTop: 16 }}>
      <button type="button" className="btn btn-ghost btn-sm" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>قبلی</button>
      <span>صفحهٔ {data.page.toLocaleString('fa-IR')} از {data.pages.toLocaleString('fa-IR')}</span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>بعدی</button>
    </div>}
  </div>
}
