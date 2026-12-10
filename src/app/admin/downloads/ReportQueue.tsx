'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { DeskFilters, DeskSelect } from '@/components/admin/DeskFilters'
import { Pager, useJson } from '../store/shared'

type Reason = { id: string; label: string }
type QueueEntry = {
  link: { id: number; label: string; quality: string; disabled: boolean; clicks: number; kind: string }
  owner: { title: string; path: string; admin: string }
  count: number
  reports: { id: number; reason: string; note: string; createdAt: string; member: boolean }[]
}
type ReportPage = { queue: QueueEntry[]; total: number; page: number; pages: number }
type Action = 'fixed' | 'enable' | 'disable' | 'dismiss'
const messages: Record<Action, string> = {
  fixed: 'گزارش‌ها «رفع شد» علامت خوردند',
  enable: 'لینک دوباره فعال شد',
  disable: 'لینک از سایت برداشته شد',
  dismiss: 'گزارش‌ها رد شدند',
}
const fa = (n: number) => n.toLocaleString('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export default function ReportQueue({ reasons, busy, probes, onAction, onProbe }: {
  reasons: Reason[]
  busy: boolean
  probes: Record<number, string>
  onAction: (action: Action, id: number, message: string) => Promise<unknown>
  onProbe: (id: number) => void
}) {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({ q: '', reason: '', section: '', state: '', sort: '', page: '1' })
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const { data, error, loading, reload } = useJson<ReportPage>('/api/admin/downloads?' + new URLSearchParams({ view: 'reports', ...filters }))
  const change = async (action: Action, id: number) => {
    if (await onAction(action, id, messages[action])) void reload()
  }
  const results = loading || error ? null : data
  return <section className="xm-section">
    <h2>لینک‌های گزارش‌شده</h2>
    <DeskFilters label="فیلترهای گزارش دانلود" onSubmit={event => { event.preventDefault(); filter({ q: query.trim() }) }}>
      <label className="sa-field"><span>برچسب یا شناسهٔ لینک</span><input type="search" className="input" value={query} maxLength={150} onChange={event => setQuery(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">جست‌وجو</button>
      <DeskSelect label="علت گزارش" value={filters.reason} onChange={reason => filter({ reason })} options={[['', 'همه'], ...reasons.map(({ id, label }) => [id, label] as const)]} />
      <DeskSelect label="بخش محتوا" value={filters.section} onChange={section => filter({ section })} options={[['', 'همه'], ['cinema', 'سینما'], ['games', 'بازی'], ['software', 'نرم‌افزار']]} />
      <DeskSelect label="وضعیت لینک" value={filters.state} onChange={state => filter({ state })} options={[['', 'همه'], ['active', 'فعال'], ['disabled', 'غیرفعال']]} />
      <DeskSelect label="ترتیب گزارش‌ها" value={filters.sort} onChange={sort => filter({ sort })} options={[['', 'بیشترین گزارش'], ['recent', 'تازه‌ترین گزارش']]} />
      {results && <small className="sa-sub" role="status">{fa(results.total)} لینک</small>}
    </DeskFilters>
    {filters.reason && <small className="sa-sub">اقدام‌های رفع، رد و غیرفعال‌کردن روی همهٔ گزارش‌های باز همان لینک اعمال می‌شوند.</small>}
    {error && <div role="alert" className="xm-notice is-error">{error} <button type="button" className="btn btn-secondary btn-sm" onClick={() => void reload()}>تلاش دوباره</button></div>}
    {!results && !error && <p role="status">در حال دریافت گزارش‌ها…</p>}
    <div className="fa-list" aria-busy={loading}>
      {results?.queue.map(entry => <article key={entry.link.id} className="card fa-flag">
        <header>
          <div><b>{entry.owner.title}</b> <small className="muted">— {entry.link.label || (entry.link.kind === 'STREAM' ? 'پخش آنلاین' : 'دانلود مستقیم')} {entry.link.quality}{entry.link.disabled ? ' · غیرفعال' : ''} · {fa(entry.link.clicks)} کلیک</small></div>
          <span className="badge">{fa(entry.count)} گزارش</span>
        </header>
        <small>شناسهٔ لینک <bdi>{fa(entry.link.id)}</bdi></small>
        <ul className="fa-reasons">{entry.reports.map(report => <li key={report.id}><b>{reasons.find(reason => reason.id === report.reason)?.label || report.reason}</b> · {date.format(new Date(report.createdAt))}{report.member ? ' · کاربر عضو' : ' · مهمان'}{report.note && <> · «{report.note}»</>}</li>)}</ul>
        {probes[entry.link.id] && <p className="muted" role="status">{probes[entry.link.id]}</p>}
        <div className="fa-inline fa-wrap">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onProbe(entry.link.id)}>بررسی لینک</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void change('fixed', entry.link.id)}>رفع شد</button>
          {entry.link.disabled
            ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void change('enable', entry.link.id)}>فعال‌کردن لینک</button>
            : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void change('disable', entry.link.id)}>غیرفعال‌کردن لینک</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void change('dismiss', entry.link.id)}>رد گزارش</button>
          <Link className="btn btn-ghost btn-sm" href={entry.owner.admin}>ویرایش لینک‌ها</Link>
          <Link className="btn btn-ghost btn-sm" href={entry.owner.path} target="_blank">مشاهده ↗</Link>
        </div>
      </article>)}
      {results && !results.queue.length && <div className="tb-empty">گزارش بازی با این فیلترها پیدا نشد.</div>}
    </div>
    {results && <Pager page={results.page} pages={results.pages} onPage={page => filter({ page: String(page) })} />}
  </section>
}
