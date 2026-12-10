'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import { JournalShell } from '../journal/shared'
import { useJson } from '../store/shared'

type Comment = { id: number; body: string; status: string; createdAt: string; parentId: number | null; post: { slug: string; title: string; titleEn: string }; user: { name: string; email: string } }

export default function AdminCommentsPage() {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = (en: string, persian: string) => fa ? persian : en
  const [status, setStatus] = useState('PENDING')
  const [draft, setDraft] = useState({ q: '', article: '' })
  const [filters, setFilters] = useState({ q: '', article: '', thread: '', sort: '' })
  const [page, setPage] = useState(1)
  const { data, error: loadError, loading, reload } = useJson<{ comments: Comment[]; total: number; page: number; pages: number }>(`/api/admin/comments?${new URLSearchParams({ status, ...filters, page: String(page) })}`)
  const { comments = [], total = 0, page: actualPage = 1, pages = 1 } = data ?? {}
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')

  const filter = (patch: Partial<typeof filters>) => { setFilters(current => ({ ...current, ...patch })); setPage(1) }

  async function moderate(id: number, nextStatus: string) {
    setBusy(id); setError('')
    try {
      const response = await fetch('/api/admin/comments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: nextStatus }) })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw Error(data?.error || L('Could not update comment.', 'تغییر وضعیت دیدگاه ممکن نشد.'))
      await reload()
    } catch (cause) { setError(cause instanceof Error ? cause.message : L('Could not update comment.', 'تغییر وضعیت دیدگاه ممکن نشد.')) }
    finally { setBusy(null) }
  }

  return <JournalShell><section className="admin-comments"><header><span className="ticket-eyebrow">مجله</span><h1>{L('Comment moderation', 'مدیریت دیدگاه‌ها')}</h1><p>{L('Review reader comments before they appear under articles.', 'دیدگاه‌های خوانندگان را پیش از نمایش زیر نوشته‌ها بررسی کنید.')}</p></header>
    <div className="admin-comments-filters" role="group" aria-label={L('Filter comments', 'فیلتر دیدگاه‌ها')}>{[['PENDING', L('Pending', 'در انتظار')], ['APPROVED', L('Approved', 'تأییدشده')], ['REJECTED', L('Rejected', 'ردشده')], ['ALL', L('All', 'همه')]].map(([value, label]) => <button type="button" key={value} aria-pressed={status === value} className={status === value ? 'is-active' : ''} onClick={() => { setStatus(value); setPage(1) }}>{label}</button>)}</div>
    <form className="sa-toolbar" role="search" aria-label={L('Search comments', 'جست‌وجوی دیدگاه‌ها')} onSubmit={(event) => { event.preventDefault(); filter({ q: draft.q.trim(), article: draft.article.trim() }) }}>
      <label className="sa-field"><span>{L('Comment text or ID', 'متن یا شناسهٔ دیدگاه')}</span><input type="search" className="input" maxLength={100} value={draft.q} onChange={(event) => setDraft({ ...draft, q: event.target.value })} /></label>
      <label className="sa-field"><span>{L('Article title or slug', 'عنوان یا نامک مطلب')}</span><input type="search" className="input" maxLength={100} value={draft.article} onChange={(event) => setDraft({ ...draft, article: event.target.value })} /></label>
      <button type="submit" className="btn btn-primary">{L('Search', 'جست‌وجو')}</button>
      <label className="sa-field"><span>{L('Thread type', 'نوع دیدگاه')}</span><select className="select" value={filters.thread} onChange={(event) => filter({ thread: event.target.value })}><option value="">{L('All', 'همه')}</option><option value="root">{L('Top-level', 'دیدگاه اصلی')}</option><option value="reply">{L('Replies', 'پاسخ')}</option></select></label>
      <label className="sa-field"><span>{L('Order', 'ترتیب دیدگاه‌ها')}</span><select className="select" value={filters.sort} onChange={(event) => filter({ sort: event.target.value })}><option value="">{L('Newest', 'جدیدترین')}</option><option value="oldest">{L('Oldest', 'قدیمی‌ترین')}</option></select></label>
      {data && !loadError && <small className="sa-sub" role="status">{total.toLocaleString(fa ? 'fa-IR' : 'en')} {L('comments', 'دیدگاه')}</small>}
    </form>
    {(error || loadError) && <p className="ticket-alert" role="alert">{error || loadError}</p>}
    {loading ? <p className="muted">{L('Loading…', 'در حال دریافت…')}</p> : comments.length === 0 ? <p className="muted">{L('No comments in this view.', 'دیدگاهی در این بخش نیست.')}</p> : <div className="admin-comments-list">{comments.map(comment => <article key={comment.id} className="admin-comment"><div className="admin-comment-top"><div><strong>{comment.user.name || comment.user.email}</strong><span>{new Date(comment.createdAt).toLocaleString(fa ? 'fa-IR' : 'en-US')}</span></div><span className="badge badge-gray">{comment.status}</span></div><Link href={`/blog/${comment.post.slug}`} target="_blank">{fa ? comment.post.title : comment.post.titleEn || comment.post.title} ↗</Link>{comment.parentId && <small>{L('Reply to', 'پاسخ به')} #{comment.parentId}</small>}<p>{comment.body}</p><div className="admin-comment-actions"><button type="button" disabled={busy === comment.id || comment.status === 'APPROVED'} onClick={() => void moderate(comment.id, 'APPROVED')}>{L('Approve', 'تأیید')}</button><button type="button" disabled={busy === comment.id || comment.status === 'REJECTED'} onClick={() => void moderate(comment.id, 'REJECTED')}>{L('Reject', 'رد')}</button>{comment.status !== 'PENDING' && <button type="button" disabled={busy === comment.id} onClick={() => void moderate(comment.id, 'PENDING')}>{L('Return to review', 'بازگشت به بررسی')}</button>}</div></article>)}</div>}
    {pages > 1 && <nav className="post-comment-pagination" aria-label={L('Pages', 'صفحه‌بندی دیدگاه‌ها')}><button type="button" disabled={actualPage <= 1} onClick={() => setPage(actualPage - 1)}>{L('Previous', 'قبلی')}</button><span>{actualPage} / {pages}</span><button type="button" disabled={actualPage >= pages} onClick={() => setPage(actualPage + 1)}>{L('Next', 'بعدی')}</button></nav>}
  </section></JournalShell>
}
