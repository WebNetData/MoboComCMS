'use client'
import { useEffect, useId, useState } from 'react'
import Link from '@/components/AppLink'
import styles from './demand-desk.module.css'
import { DEMAND_SECTIONS, DEMAND_STATUS } from '@/modules/support/domain/demand'
type Row = { id: number; section: string; title: string; status: string; version?: number; count?: number; notes?: string[]; note?: string; decisionNote: string; target: { title: string; href: string } | null }
export default function DemandDesk({ admin = false, initialSection, initialId = '' }: { admin?: boolean; initialSection?: string; initialId?: string }) {
  const sectionId = useId()
  const [section, setSection] = useState(''), [rows, setRows] = useState<Row[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [busy, setBusy] = useState(0)
  const [sections, setSections] = useState<string[] | null>(null)
  const [scopeError, setScopeError] = useState('')
  const [status, setStatus] = useState(''), [sort, setSort] = useState('recent'), [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(initialId)
  const [hasMore, setHasMore] = useState(false)
  useEffect(() => {
    if (!admin) return
    const controller = new AbortController()
    fetch('/api/support/requests?admin=1&sections=1', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error()
      const { sections: next } = await response.json() as { sections: string[] }
      if (controller.signal.aborted) return
      setSections(next)
      setSection(current => next.includes(current) ? current : initialSection && next.includes(initialSection) ? initialSection : next[0] ?? '')
      setScopeError('')
    }).catch(() => { if (!controller.signal.aborted) setScopeError('دریافت بخش‌های در دسترس ناموفق بود.') })
    return () => controller.abort()
  }, [admin, initialSection, attempt])
  useEffect(() => {
    if (admin && !section) return
    const controller = new AbortController(); setLoading(true); setError('')
    const filters = new URLSearchParams({ admin: '1', section, status, sort, q: query })
    if (selectedId) filters.set('id', selectedId)
    fetch(`/api/support/requests${admin ? '?' + filters : ''}`, { cache: 'no-store', signal: controller.signal }).then(async response => { const data = await response.json(); if (!response.ok) throw Error(data.error); if (!controller.signal.aborted) { setRows(data.requests); setHasMore(!!data.hasMore) } }).catch(cause => { if (!controller.signal.aborted) { setRows([]); setError(cause instanceof Error ? cause.message : 'دریافت نشد') } }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [section, attempt, admin, status, sort, query, selectedId])
  async function decide(row: Row, form: HTMLFormElement) {
    const fields = new FormData(form), targetType = String(fields.get('targetType') || '')
    setBusy(row.id); setError('')
    try { const response = await fetch('/api/support/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'decide', id: row.id, section, version: row.version, status: fields.get('status'), note: fields.get('note'), ...(targetType ? { [targetType]: fields.get('targetId') } : {}) }) }), data = await response.json(); if (!response.ok) throw Error(data.error); setAttempt(value => value + 1) } catch (cause) { setError(cause instanceof Error ? cause.message : 'ثبت نشد') } finally { setBusy(0) }
  }
  const targetTypes: Record<string, string[]> = { store: ['productId'], cinema: ['cinemaTitleId'], games: ['gameId'], software: ['softwareId'], music: ['trackId', 'albumId'], magazine: ['postId'], forum: ['threadId'] }
  return <section className={`dt-page ${styles.desk}`} aria-label={admin ? 'میزکار درخواست کالا و محتوا' : 'پیگیری درخواست کالا و محتوا'}>
    <header className="dt-head"><div><h1>{admin ? 'درخواست‌های کالا و محتوا' : 'درخواست‌های کالا و محتوای من'}</h1><p>{admin ? 'تقاضای مشترک کاربران، در محدودهٔ دسترسی مدیر همان بخش' : 'نتیجهٔ بررسی و لینک موردی که برای شما آماده شده است'}</p></div><Link className="btn btn-ghost" href={admin ? '/admin' : '/dashboard/requests'}>{admin ? 'پیشخوان مدیریت' : 'درخواست‌های خدمات و فرم‌ها'}</Link></header>
    {admin && !!sections?.length && <div className={styles.row}>
      <label>بخش<select className="select" value={section} onChange={event => { setSection(event.target.value); setSelectedId('') }}>{DEMAND_SECTIONS.filter(item => sections.includes(item.id)).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <label>وضعیت درخواست<select className="select" value={status} onChange={event => { setStatus(event.target.value); setSelectedId('') }}><option value="">همه</option>{Object.entries(DEMAND_STATUS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>ترتیب<select className="select" value={sort} onChange={event => setSort(event.target.value)}><option value="recent">تازه‌ترین تغییر</option><option value="supporters">تعداد درخواست‌کنندگان</option></select></label>
      <form className={styles.row} onSubmit={event => { event.preventDefault(); setQuery(String(new FormData(event.currentTarget).get('q') ?? '')); setSelectedId('') }}>
        <label>عنوان درخواست<input className="input" type="search" name="q" maxLength={160} /></label><button type="submit" className="btn btn-ghost">جست‌وجو</button>
      </form>
      {selectedId && <button type="button" className="btn btn-ghost" onClick={() => setSelectedId('')}>نمایش همهٔ درخواست‌های بخش</button>}
    </div>}
    {scopeError && <p role="alert">{scopeError}</p>}
    {error && <p role="alert">{error}</p>}<button type="button" className="btn btn-ghost" onClick={() => setAttempt(value => value + 1)} disabled={loading && (!admin || !!section)}>تازه‌سازی</button>
    {admin && sections?.length === 0 ? <p>بخشی برای رسیدگی در دسترس شما نیست.</p> : scopeError && sections === null ? null :
      loading ? <p role="status">در حال دریافت…</p> : !rows.length && !error ? <p>درخواستی مطابق انتخاب‌ها پیدا نشد.</p> : <div className={styles.stack}>{rows.map(row => <article key={row.id} className={styles.card} id={`demand-${row.id}`}>
      <h2>{row.title}</h2><p>{DEMAND_STATUS[row.status]}{admin && ` · ${row.count?.toLocaleString('fa-IR')} درخواست‌کننده`}</p>
      {row.note && <p>{row.note}</p>}{row.decisionNote && <p>پاسخ تیم: {row.decisionNote}</p>}
      {row.target ? <Link className="btn btn-primary" href={row.target.href}>مشاهدهٔ {row.target.title}</Link> : row.status === 'FULFILLED' ? <p>لینک این مورد فعلاً در دسترس عمومی نیست؛ از پشتیبانی پیگیری کنید.</p> : null}
      {admin && <>{!!row.notes?.length && <details><summary>جزئیات درخواست‌کنندگان</summary><ul>{row.notes.map((note, i) => <li key={i}>{note}</li>)}</ul></details>}{['OPEN', 'REVIEWING'].includes(row.status) && <form className={styles.stack} onSubmit={event => { event.preventDefault(); void decide(row, event.currentTarget) }}>
        <div><label htmlFor={`${sectionId}-${row.id}-status`}>تصمیم</label><select id={`${sectionId}-${row.id}-status`} className="select" name="status" defaultValue="REVIEWING"><option value="REVIEWING">در حال بررسی</option><option value="FULFILLED">آماده شده؛ اتصال به مورد عمومی</option><option value="DECLINED">فعلاً قابل انجام نیست</option></select></div>
        <label>پاسخ به درخواست‌کنندگان<textarea name="note" className="input" rows={2} maxLength={1500} /></label>
        <div className={styles.row}><div><label htmlFor={`${sectionId}-${row.id}-target`}>نوع مقصد</label><select id={`${sectionId}-${row.id}-target`} name="targetType" className="select">{targetTypes[section].map(type => <option key={type} value={type}>{type === 'trackId' ? 'آهنگ' : type === 'albumId' ? 'آلبوم' : DEMAND_SECTIONS.find(item => item.id === section)?.label}</option>)}</select></div><label>شناسهٔ مورد آماده‌شده<input name="targetId" className="input" inputMode="numeric" pattern="[0-9]+" /></label></div>
        <small>برای «آماده شده» شناسهٔ همان کالا یا محتوای منتشرشده را از مدیریت وارد کنید؛ عمومی‌بودن آن روی سرور بررسی می‌شود. سایر تصمیم‌ها به شناسه نیاز ندارند.</small><button type="submit" className="btn btn-primary" disabled={busy !== 0}>{busy === row.id ? 'در حال ثبت…' : 'ثبت تصمیم'}</button>
      </form>}</>}
    </article>)}</div>}
    {hasMore && !loading && <p>۱۰۰ مورد اول نمایش داده شده‌اند. برای دیدن موردهای دیگر فیلترها را دقیق‌تر کنید.</p>}
  </section>
}
