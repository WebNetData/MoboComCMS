'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { SectionShell } from '../cms/SectionAdmin'
import CoverField from '../cms/CoverField'
import { Notice, Pager, fa, send, useJson } from '../store/shared'

type Studio = { id: number; name: string; logo: string; summary: string; website: string }
type StudioRow = Studio & { _count: { gamesDeveloped: number; gamesPublished: number; softwareDeveloped: number; softwarePublished: number } }

export default function AdminStudiosPage() {
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState('')
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ info: '', catalog: '', sort: '' })
  const [editing, setEditing] = useState<Studio | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  useEffect(() => { const timer = setTimeout(() => { setSearched(query.trim()); setPage(1) }, 250); return () => clearTimeout(timer) }, [query])
  const list = useJson<{ studios: StudioRow[]; total: number; page: number; pages: number }>(`/api/admin/studios?${new URLSearchParams({ q: searched, page: String(page), desk: '1', ...filters })}`)
  const filter = (key: keyof typeof filters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1) }
  const data = list.loading || list.error ? null : list.data
  const set = (patch: Partial<Studio>) => setEditing((current) => current ? { ...current, ...patch } : current)
  async function save() {
    if (!editing) return
    setBusy(true)
    const result = await send('/api/admin/studios', 'PATCH', editing)
    setBusy(false)
    if (!result.ok) { setMessage({ tone: 'error', text: result.error }); return }
    setEditing(null)
    setMessage({ tone: 'ok', text: 'پروفایل ذخیره شد.' })
    void list.reload()
  }
  const tabs = [{ href: '/admin/studios', label: 'سازندگان و ناشران', exact: true }, { href: '/admin/games/titles', label: 'بازی‌ها' }, { href: '/admin/software/titles', label: 'نرم‌افزارها' }]
  return <SectionShell tabs={tabs} label="مدیریت سازندگان و ناشران" title="سازندگان و ناشران">
    <section className="sa-card sa-stack"><header className="sa-card-head"><h2>پروفایل‌های مشترک</h2><small>نام‌ها با ذخیرهٔ محصول از بخش بازی یا نرم‌افزار به این فهرست افزوده می‌شوند.</small></header>
      <search className="sa-toolbar" aria-label="فیلترهای سازندگان و ناشران">
        <label className="sa-field"><span>نام یا شناسهٔ پروفایل</span><input type="search" className="input" maxLength={80} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="sa-field"><span>اطلاعات پروفایل</span><select className="select" value={filters.info} onChange={event => filter('info', event.target.value)}><option value="">همه</option><option value="complete">کامل</option><option value="logo">بدون نشان</option><option value="summary">بدون معرفی</option><option value="website">بدون وب‌سایت</option></select></label>
        <label className="sa-field"><span>عناوین عمومی مرتبط</span><select className="select" value={filters.catalog} onChange={event => filter('catalog', event.target.value)}><option value="">همه</option><option value="games">بازی</option><option value="software">نرم‌افزار</option><option value="unlinked">بدون عنوان عمومی</option></select></label>
        <label className="sa-field"><span>ترتیب پروفایل‌ها</span><select className="select" value={filters.sort} onChange={event => filter('sort', event.target.value)}><option value="">نام</option><option value="recent">آخرین ویرایش</option></select></label>
        {data && <small className="sa-sub" role="status">{fa(data.total)} پروفایل</small>}
      </search>
      {list.error && <Notice tone="error">{list.error}</Notice>}{message && <Notice tone={message.tone}>{message.text}</Notice>}
      {list.loading && <p className="sa-hint" role="status">در حال دریافت پروفایل‌ها…</p>}
      {data && !data.studios.length && <p className="sa-hint">پروفایلی با این فیلترها پیدا نشد.</p>}
      {data?.studios.map(({ _count, ...row }) => <div className="sa-row sa-repeat" key={row.id}>
        <div><strong>{row.name}</strong><small className="sa-sub">بازی: {fa(_count.gamesDeveloped + _count.gamesPublished)} نقش · نرم‌افزار: {fa(_count.softwareDeveloped + _count.softwarePublished)} نقش</small></div>
        <span className="sa-row-actions"><button type="button" className="sa-link" onClick={() => { setEditing(row); setMessage(null) }}>ویرایش</button><Link className="sa-link" href={`/studios/${row.id}`}>نمایش عمومی</Link></span>
      </div>)}
      {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
    </section>
    {editing && <section className="sa-card sa-stack" aria-label="ویرایش پروفایل"><header className="sa-card-head"><h2>{editing.name}</h2><small>نام از اطلاعات محصولات مدیریت می‌شود؛ اینجا معرفی و هویت بصری آن را تکمیل کنید.</small></header>
      <div className="sa-field"><span>نشان مجموعه</span><CoverField value={editing.logo} title={editing.name} onChange={(logo) => set({ logo })} onBusy={setUploading} mode="square" /></div>
      <label className="sa-field"><span>معرفی</span><textarea className="input" rows={5} value={editing.summary} onChange={(event) => set({ summary: event.target.value })} /></label>
      <label className="sa-field"><span>وب‌سایت رسمی</span><input className="input" type="url" dir="ltr" value={editing.website} onChange={(event) => set({ website: event.target.value })} placeholder="https://example.com" /></label>
      <div className="sa-row"><button type="button" className="btn btn-primary" disabled={busy || uploading} onClick={() => void save()}>{busy ? 'در حال ذخیره…' : 'ذخیرهٔ پروفایل'}</button><button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>انصراف</button></div>
    </section>}
  </SectionShell>
}
