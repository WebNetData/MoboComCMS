'use client'

import { useState } from 'react'
import { CommunityShell, Notice, Pager, Who, fa, faDate, send, useJson, type Person } from '../shared'
import { REPORT_REASONS } from '@/modules/community/domain/community'

type Report = { id: number; reason: string; reasonLabel: string; note: string; status: string; createdAt: string; reporter: Person | null; target: { kind: string; id: number; text: string; status: string; author: Person | null; href: string } | null }

export default function CommunityReportsPage() {
  const [status, setStatus] = useState('OPEN')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ q: '', reason: '', target: '', sort: '', page: '1' })
  const { data, error, loading, reload } = useJson<{ counts: Record<string, number>; reports: Report[]; page: number; pages: number; total: number }>(`/api/admin/community?${new URLSearchParams({ section: 'reports', status, ...filters })}`)
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  async function act(report: Report, action: 'resolve' | 'dismiss', hide = false) {
    const result = await send('/api/admin/community', 'POST', { action, id: report.id, hide })
    setMessage(result.ok ? { tone: 'ok', text: hide ? `${report.target?.kind === 'comment' ? 'دیدگاه' : 'پست'} پنهان و گزارش بسته شد` : action === 'dismiss' ? 'گزارش رد شد' : 'گزارش بسته شد' } : { tone: 'error', text: result.error })
    void reload()
  }
  return <CommunityShell title="گزارش‌های جامعه">
    <nav className="sa-subtabs" aria-label="وضعیت">{([['OPEN', 'باز'], ['RESOLVED', 'رسیدگی‌شده'], ['DISMISSED', 'ردشده']] as const).map(([key, label]) => <button key={key} type="button" className={status === key ? 'is-active' : ''} aria-pressed={status === key} onClick={() => { setStatus(key); filter({}) }}>{label}{data ? <span className="num">{fa(data.counts[key] || 0)}</span> : null}</button>)}</nav>
    <form className="sa-toolbar" role="search" aria-label="فیلترهای گزارش جامعه" onSubmit={(event) => { event.preventDefault(); filter({ q: search.trim() }) }}>
      <label className="sa-field"><span>متن، یادداشت یا شناسهٔ گزارش</span><input type="search" className="input" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">جست‌وجو</button>
      <label className="sa-field"><span>دلیل گزارش</span><select className="select" value={filters.reason} onChange={(event) => filter({ reason: event.target.value })}><option value="">همه</option>{Object.entries(REPORT_REASONS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="sa-field"><span>مورد گزارش‌شده</span><select className="select" value={filters.target} onChange={(event) => filter({ target: event.target.value })}><option value="">همه</option><option value="post">پست</option><option value="comment">دیدگاه</option></select></label>
      <label className="sa-field"><span>ترتیب گزارش‌ها</span><select className="select" value={filters.sort} onChange={(event) => filter({ sort: event.target.value })}><option value="">جدیدترین</option><option value="oldest">قدیمی‌ترین</option></select></label>
      {data && !error && <small className="sa-sub" role="status">{fa(data.total)} گزارش</small>}
    </form>
    {error && <Notice tone="error">{error}</Notice>}
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    {loading ? <div className="sa-skeleton" aria-busy="true" /> : data && !data.reports.length ? <div className="sa-card sa-empty">گزارشی با این فیلترها پیدا نشد.</div>
      : data?.reports.map((r) => <article key={r.id} className="sa-card ca-report">
        <header className="sa-row"><span className="sa-state is-warn">{r.reasonLabel}</span><small className="sa-sub">گزارش‌دهنده: {r.reporter?.name || '—'} · {faDate(r.createdAt, true)}</small></header>
        {r.note && <p className="sa-hint">«{r.note}»</p>}
        {r.target ? <div className="ca-target"><Who person={r.target.author} /><p dir="auto">{r.target.text || '(تصویر)'}</p><small className="sa-sub">{r.target.kind === 'comment' ? 'دیدگاه' : 'پست'} · {r.target.status === 'VISIBLE' ? 'نمایش' : r.target.status === 'DELETED' ? 'حذف‌شده توسط نویسنده' : 'پنهان‌شده'} · <a href={r.target.href} target="_blank" rel="noreferrer" className="sa-link">مشاهده</a></small></div> : <p className="sa-hint">مورد گزارش‌شده حذف شده است.</p>}
        {r.status === 'OPEN' && <div className="sa-actions">
          {r.target && r.target.status === 'VISIBLE' && <button type="button" className="sa-action is-danger" onClick={() => void act(r, 'resolve', true)}>پنهان کردن و بستن گزارش</button>}
          <button type="button" className="sa-action" onClick={() => void act(r, 'resolve')}>بستن بدون تغییر</button>
          <button type="button" className="sa-action" onClick={() => void act(r, 'dismiss')}>رد گزارش</button>
        </div>}
      </article>)}
    {data && <Pager page={data.page} pages={data.pages} onPage={(page) => filter({ page: String(page) })} />}
  </CommunityShell>
}
