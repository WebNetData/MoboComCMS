'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { EDITORIAL_WINDOWS } from '@/modules/journal/domain/editorial-schedule'
import type { editorialSchedule } from '@/modules/journal/server/editorial-schedule'
import { fa, faDate } from './shared'

type Schedule = Awaited<ReturnType<typeof editorialSchedule>>
const DEFAULT = { days: '14', category: '', author: '', day: '', page: 1 }
const dateLabel = (day: string) => faDate(day + 'T12:00:00Z')

export default function EditorialSchedule({ initial }: { initial: Schedule }) {
  const [filter, setFilter] = useState(DEFAULT)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; data: Schedule | null } | null>(null)
  const query = new URLSearchParams({ days: filter.days, page: String(filter.page) })
  for (const [key, value] of [['category', filter.category], ['author', filter.author], ['day', filter.day]]) {
    if (value) query.set(key, value)
  }
  const search = query.toString()
  const key = `${search}:${retry}`
  const original = filter.days === '14' && !filter.category && !filter.author && !filter.day && filter.page === 1 && retry === 0
  const schedule = original ? initial : result?.key === key ? result.data : null
  const loading = !original && result?.key !== key
  const options = schedule ?? result?.data ?? initial
  useEffect(() => {
    if (original) return
    const request = new AbortController()
    fetch('/api/admin/journal/dashboard?view=schedule&' + search, { cache: 'no-store', signal: request.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Schedule unavailable')
        const data = await response.json() as Schedule
        if (!request.signal.aborted) setResult({ key, data })
      }).catch(() => { if (!request.signal.aborted) setResult({ key, data: null }) })
    return () => request.abort()
  }, [key, original, search])

  return <section className="sa-card" aria-labelledby="editorial-schedule" aria-busy={loading}>
    <header className="sa-card-head"><h2 id="editorial-schedule">تقویم انتشار مجله</h2>
      <Link href="/admin/posts?state=scheduled" className="sa-link">همه زمان‌بندی‌ها</Link>
    </header>
    <div className="sa-cols">
      <label className="sa-field">بازهٔ انتشار<select className="input" value={filter.days} onChange={event => {
        const days = event.target.value
        setFilter(current => ({ ...current, days, day: '', page: 1 }))
      }}>{EDITORIAL_WINDOWS.map(days => <option value={days} key={days}>{fa(days)} روز</option>)}</select></label>
      <label className="sa-field">دستهٔ انتشار<select className="input" value={filter.category} onChange={event => {
        const category = event.target.value
        setFilter(current => ({ ...current, category, page: 1 }))
      }}><option value="">همهٔ دسته‌ها</option>{options.categories.map(entry => <option value={entry.id} key={entry.id}>{entry.name}</option>)}</select></label>
      <label className="sa-field">نویسندهٔ انتشار<select className="input" value={filter.author} onChange={event => {
        const author = event.target.value
        setFilter(current => ({ ...current, author, page: 1 }))
      }}><option value="">همهٔ نویسندگان</option>{options.authors.map(entry => <option value={entry.id} key={entry.id}>{entry.name || `#${entry.id}`}</option>)}</select></label>
      <label className="sa-field">روز انتشار<select className="input" value={filter.day} onChange={event => {
        const day = event.target.value
        setFilter(current => ({ ...current, day, page: 1 }))
      }} disabled={loading}><option value="">همهٔ روزها</option>{options.days.map(entry => <option value={entry.day} key={entry.day}>{dateLabel(entry.day)} · {fa(entry.count)}</option>)}</select></label>
    </div>
    {loading && <p role="status">در حال دریافت تقویم…</p>}
    {!loading && !schedule && <p role="alert">تقویم دریافت نشد. <button className="btn btn-ghost" type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></p>}
    {schedule && (schedule.scheduledCount === 0 ? <p className="sa-hint">انتشار زمان‌بندی‌شده‌ای مطابق فیلترها پیدا نشد.</p> : <>
      <a className="sa-link" href={'/api/admin/journal/dashboard?view=schedule-csv&' + search}>دریافت CSV این صفحهٔ تقویم</a>
      <p className="sa-hint">{fa(schedule.checkedCount)} مطلب در این صفحه از {fa(schedule.scheduledCount)} انتشار مطابق فیلترها</p>
      <div className="sa-stack">{schedule.days.filter(day => day.posts.length).map(day => <section key={day.day}>
        <header className="sa-card-head"><h3>{dateLabel(day.day)}</h3><small>{fa(day.count)} انتشار</small></header>
        <ul className="sa-rows">{day.posts.map(row => <li key={row.id}><Link href={`/admin/posts?edit=${row.id}`}>
          {row.cover ? <img src={row.cover} alt="" className="ga-thumb" /> : <span className="sa-ph" />}
          <span className="sa-grow"><b>{row.title}</b><small>{faDate(row.at, true)}{row.author ? ` · ${row.author}` : ''}</small>
            {row.issues.length > 0 && <small>{row.issues.map(issue => issue.label).join('، ')}</small>}</span>
          <span className="sa-link">ویرایش</span>
        </Link></li>)}</ul>
      </section>)}</div>
      {(schedule.page > 1 || schedule.hasMore) && <nav aria-label="صفحه‌های تقویم انتشار" className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost" disabled={schedule.page <= 1} onClick={() => setFilter(current => ({ ...current, page: schedule.page - 1 }))}>صفحهٔ قبل</button>
        <span>{fa(schedule.page)}</span>
        <button type="button" className="btn btn-ghost" disabled={!schedule.hasMore || schedule.page >= 1000} onClick={() => setFilter(current => ({ ...current, page: schedule.page + 1 }))}>صفحهٔ بعد</button>
      </nav>}
    </>)}
  </section>
}
