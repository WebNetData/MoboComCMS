'use client'

import { useState } from 'react'
import { AdsShell, Notice, Pager, fa, send, useJson } from '../shared'

type Advertiser = { id: number; userId: number | null; name: string; company: string; email: string; phone: string; website: string; notes: string; status: string; campaigns: number; active: number; impressions: number; clicks: number; spent: string }
type Draft = { id?: number; userId?: number | null; name: string; company: string; email: string; phone: string; website: string; notes: string; status: string }
const EMPTY: Draft = { name: '', company: '', email: '', phone: '', website: '', notes: '', status: 'ACTIVE' }

export default function AdvertisersPage() {
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState({ q: '', status: '', account: '', campaign: '', page: '1' })
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const { data, error, reload, loading } = useJson<{ advertisers: Advertiser[]; page: number; pages: number; total: number }>(`/api/admin/ads?${new URLSearchParams({ view: 'advertisers', desk: '1', ...filters })}`)
  const results = loading || error ? null : data
  const [draft, setDraft] = useState<(Draft & { userId?: number | null }) | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d))

  async function save() {
    if (!draft) return
    const result = await send('/api/admin/ads', 'POST', { op: 'advertiser.save', ...draft })
    if (!result.ok) { setNotice({ tone: 'error', text: result.error }); return }
    setNotice({ tone: 'ok', text: 'ذخیره شد.' }); setDraft(null); void reload()
  }

  return <AdsShell title="تبلیغ‌دهنده‌ها" actions={<button type="button" className="btn btn-primary" onClick={() => setDraft({ ...EMPTY })}>+ تبلیغ‌دهندهٔ تازه</button>}>
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    {draft && <section className="sa-card ad-form" aria-label="ویرایش تبلیغ‌دهنده">
      <header className="sa-card-head"><h2>{draft.id ? 'ویرایش' : 'تبلیغ‌دهندهٔ تازه'}</h2></header>
      <div className="ad-fields">
        <label className="sa-field"><span>نام</span><input className="input" value={draft.name} onChange={(e) => set('name', e.target.value)} maxLength={100} /></label>
        <label className="sa-field"><span>شرکت / برند</span><input className="input" value={draft.company} onChange={(e) => set('company', e.target.value)} maxLength={100} /></label>
        <label className="sa-field"><span>ایمیل</span><input className="input" dir="ltr" type="email" value={draft.email} onChange={(e) => set('email', e.target.value)} /></label>
        <label className="sa-field"><span>تلفن</span><input className="input" dir="ltr" value={draft.phone} onChange={(e) => set('phone', e.target.value)} /></label>
        <label className="sa-field"><span>وب‌سایت</span><input className="input" dir="ltr" value={draft.website} onChange={(e) => set('website', e.target.value)} /></label>
        {!draft.id && <label className="sa-field"><span>شناسهٔ کاربر (اختیاری)</span><input className="input" dir="ltr" type="number" min={1} value={draft.userId ?? ''} onChange={(e) => set('userId', e.target.value ? Number(e.target.value) : null)} /><small className="sa-hint">با اتصال به حساب کاربری، خودش از پنل کاربری کمپین‌هایش را می‌بیند.</small></label>}
        <label className="sa-field"><span>وضعیت</span><select className="input" value={draft.status} onChange={(e) => set('status', e.target.value)}><option value="ACTIVE">فعال</option><option value="BLOCKED">مسدود</option></select></label>
      </div>
      <label className="sa-field"><span>یادداشت داخلی</span><textarea className="input" rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} /></label>
      <div className="sa-row-actions"><button type="button" className="btn btn-primary" onClick={() => void save()}>ذخیره</button><button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>انصراف</button></div>
    </section>}
    <form className="sa-card sa-toolbar" role="search" aria-label="فیلترهای تبلیغ‌دهنده‌ها" onSubmit={event => { event.preventDefault(); filter({ q: q.trim() }) }}>
      <label className="sa-field"><span>نام، شرکت، ایمیل یا شناسه</span><input className="input" type="search" maxLength={120} value={q} onChange={event => setQ(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">جست‌وجو</button>
      <label className="sa-field"><span>وضعیت تبلیغ‌دهنده</span><select className="select" value={filters.status} onChange={event => filter({ status: event.target.value })}><option value="">همه</option><option value="ACTIVE">فعال</option><option value="BLOCKED">مسدود</option></select></label>
      <label className="sa-field"><span>اتصال به حساب</span><select className="select" value={filters.account} onChange={event => filter({ account: event.target.value })}><option value="">همه</option><option value="linked">متصل</option><option value="unlinked">بدون حساب متصل</option></select></label>
      <label className="sa-field"><span>کمپین‌های ثبت‌شده</span><select className="select" value={filters.campaign} onChange={event => filter({ campaign: event.target.value })}><option value="">همه</option><option value="active">دارای وضعیت فعال</option><option value="any">دارای کمپین</option><option value="none">بدون کمپین</option></select></label>
      {results && <small className="sa-sub" role="status">{fa(results.total)} تبلیغ‌دهنده</small>}
    </form>
    <section className="sa-card sa-table-wrap" tabIndex={0} aria-label="فهرست تبلیغ‌دهندگان" aria-busy={loading}>
      <table className="data sa-table" style={{ minWidth: 760 }}><thead><tr><th>تبلیغ‌دهنده</th><th>تماس</th><th>کمپین</th><th>نمایش</th><th>کلیک</th><th>هزینه‌کرد</th><th /></tr></thead><tbody>
        {results?.advertisers.map((row) => <tr key={row.id}>
          <td><b>{row.company || row.name}</b> {row.status === 'BLOCKED' && <span className="sa-state is-bad">مسدود</span>}<small className="sa-sub">{row.company ? row.name : ''}{row.userId ? ` · کاربر ${fa(row.userId)}` : ''}</small></td>
          <td className="sa-sub" dir="ltr">{row.email || row.phone || '—'}</td>
          <td className="num">{fa(row.campaigns)}{row.active ? <small> ({fa(row.active)} فعال)</small> : null}</td>
          <td className="num">{fa(row.impressions)}</td><td className="num">{fa(row.clicks)}</td><td>{row.spent}</td>
          <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft({ ...row })}>ویرایش</button></td>
        </tr>)}
        {results && !results.advertisers.length && <tr><td colSpan={7} className="sa-empty">تبلیغ‌دهنده‌ای با این فیلترها پیدا نشد.</td></tr>}
      </tbody></table>
    </section>
    {results && <Pager page={results.page} pages={results.pages} onPage={page => filter({ page: String(page) })} />}
  </AdsShell>
}
