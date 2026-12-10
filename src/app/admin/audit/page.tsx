'use client'

import { Suspense, useState } from 'react'
import Link from '@/components/AppLink'
import { useSearchParams } from '@/platform/routing/navigation'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useJson } from '../store/shared'

interface AuditRow {
  id: number
  actorUserId: number
  actorEmail: string
  action: string
  targetType: string
  targetId: string
  requestId: string
  ip: string
  metadata: Record<string, unknown>
  createdAt: string
}

/** The last part of an action code, in words; the code itself stays beside it for search. */
const VERB: Record<string, string> = {
  create: 'ایجاد', created: 'ایجاد', update: 'ویرایش', updated: 'ویرایش', delete: 'حذف', deleted: 'حذف', restore: 'بازگردانی', restored: 'بازگردانی',
  refund: 'بازپرداخت', approve: 'تأیید', approved: 'تأیید', reject: 'رد', rejected: 'رد', publish: 'انتشار', lookup: 'جست‌وجوی اطلاعات',
  completed: 'پایان', started: 'شروع', dry_run: 'اجرای آزمایشی', mapping_saved: 'ذخیرهٔ نگاشت', file_uploaded: 'بارگذاری فایل',
  login: 'ورود', logout: 'خروج', grant: 'اعطای دسترسی', revoke: 'لغو دسترسی', settings: 'تنظیمات', titles_update: 'ویرایش عنوان‌ها',
}
const verb = (action: string) => VERB[action.split('.').at(-1) || ''] || ''
const when = (value: string) => new Date(value).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const hasMetadata = (value: Record<string, unknown>) => !!value && Object.keys(value).length > 0
const EMPTY_FILTERS = { action: '', targetType: '', targetId: '', actorUserId: '', requestId: '', from: '', to: '' }

function AuditLog() {
  const search = useSearchParams()
  const [draft, setDraft] = useState(() => ({ ...EMPTY_FILTERS, targetType: search.get('targetType') || '', targetId: search.get('targetId') || '', requestId: search.get('requestId') || '', actorUserId: search.get('actorUserId') || '' }))
  const [query, setQuery] = useState(draft)
  const [trail, setTrail] = useState<number[]>([])
  const params = new URLSearchParams({ ...query, cursor: String(trail.at(-1) || '') })
  const { data, loading, error, reload } = useJson<{ items: AuditRow[]; nextCursor: number | null }>(`/api/admin/audit?${params}`)
  const rows = data?.items || []
  const nextCursor = data?.nextCursor
  const filtered = Object.values(query).some(Boolean)
  const activeFilters = Object.values(draft).some(Boolean) || filtered
  const edit = (name: keyof typeof draft, value: string) => setDraft(current => ({ ...current, [name]: value }))
  const apply = (value: typeof draft) => { setQuery(value); setTrail([]) }
  const clear = () => { setDraft(EMPTY_FILTERS); apply(EMPTY_FILTERS) }

  return (
    <div className="sa audit-log" dir="rtl">
      <header className="sa-head"><div><h1>گزارش فعالیت‌ها</h1><p className="sa-sub">هر تغییر حساس با انجام‌دهنده، شناسهٔ درخواست و جزئیات پاک‌سازی‌شده این‌جا ثبت می‌شود.</p></div></header>

      <form className="sa-card audit-filters" aria-label="فیلترهای گزارش فعالیت" onSubmit={(e) => { e.preventDefault(); apply(draft) }}>
        <label className="sa-field"><span>عملیات</span><input className="input" dir="ltr" maxLength={100} value={draft.action} onChange={(e) => edit('action', e.target.value)} placeholder="invoice.refund" /></label>
        <label className="sa-field"><span>نوع مورد</span><input className="input" dir="ltr" maxLength={80} value={draft.targetType} onChange={(e) => edit('targetType', e.target.value)} placeholder="invoice" /></label>
        <label className="sa-field"><span>شناسهٔ مورد</span><input className="input" dir="ltr" maxLength={80} value={draft.targetId} onChange={(e) => edit('targetId', e.target.value)} placeholder="42" /></label>
        <label className="sa-field"><span>شناسهٔ انجام‌دهنده</span><input className="input" dir="ltr" inputMode="numeric" maxLength={10} value={draft.actorUserId} onChange={(e) => edit('actorUserId', e.target.value)} /></label>
        <label className="sa-field"><span>شناسهٔ درخواست</span><input className="input" dir="ltr" maxLength={160} value={draft.requestId} onChange={(e) => edit('requestId', e.target.value)} /></label>
        <label className="sa-field"><span>از روز</span><JalaliDateInput className="input" value={draft.from} onChange={(value) => edit('from', value)} /></label>
        <label className="sa-field"><span>تا روز</span><JalaliDateInput className="input" value={draft.to} onChange={(value) => edit('to', value)} /></label>
        <div className="audit-filter-actions"><button className="btn btn-primary" type="submit" disabled={loading}>اعمال فیلتر</button>{activeFilters && <button className="btn btn-ghost" type="button" onClick={clear}>پاک کردن</button>}</div>
      </form>

      <section className="sa-card audit-list" aria-label="رخدادها" aria-busy={loading}>
        {loading || !data && !error ? <p role="status">در حال دریافت گزارش…</p> : error ? <p className="sa-notice is-error" role="alert">{error} <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reload()}>تلاش دوباره</button></p> : rows.length === 0 ? <p className="sa-empty">{filtered ? 'رخدادی با این فیلتر پیدا نشد.' : 'هنوز رخدادی ثبت نشده است.'}</p> : <ol className="audit-rows">
          {rows.map((row) => <li key={row.id} className="audit-row">
            <div className="audit-main">
              <span className="audit-what">{verb(row.action) && <b>{verb(row.action)}</b>}<bdi dir="ltr" className="audit-code">{row.action}</bdi></span>
              <span className="audit-target">{row.targetType ? <><bdi dir="ltr">{row.targetType}{row.targetId ? ` #${row.targetId}` : ''}</bdi>{['posts', 'pages', 'products'].includes(row.targetType) && /^[1-9]\d*$/.test(row.targetId) && <Link className="sa-link" href={`/admin/history?type=${encodeURIComponent(row.targetType)}&id=${row.targetId}`}>نسخه‌ها</Link>}</> : '—'}</span>
            </div>
            <div className="audit-meta">
              <span><bdi dir="ltr">{row.actorEmail || `#${row.actorUserId}`}</bdi></span>
              <time dateTime={row.createdAt}>{when(row.createdAt)}</time>
              {row.ip && <span>آی‌پی <bdi dir="ltr">{row.ip}</bdi></span>}
            </div>
            {(hasMetadata(row.metadata) || row.requestId) && <details className="audit-details"><summary>جزئیات</summary>
              {row.requestId && <p className="sa-sub">شناسهٔ درخواست: <bdi dir="ltr">{row.requestId}</bdi></p>}
              {hasMetadata(row.metadata) && <pre dir="ltr">{JSON.stringify(row.metadata, null, 2)}</pre>}
            </details>}
          </li>)}
        </ol>}
      </section>

      {(trail.length > 0 || nextCursor) && <nav className="sa-pager" aria-label="صفحه‌های گزارش فعالیت">
        <button className="btn btn-ghost btn-sm" disabled={!trail.length || loading} onClick={() => setTrail([])}>جدیدترین</button>
        <button className="btn btn-ghost btn-sm" disabled={!trail.length || loading} onClick={() => setTrail(current => current.slice(0, -1))}>صفحهٔ پیشین</button>
        <button className="btn btn-ghost btn-sm" disabled={!nextCursor || loading || !!error} onClick={() => { if (nextCursor) setTrail(current => [...current, nextCursor]) }}>قدیمی‌تر</button>
      </nav>}
    </div>
  )
}

export default function AdminAuditPage() {
  return <Suspense fallback={<p role="status">در حال دریافت گزارش…</p>}><AuditLog /></Suspense>
}
