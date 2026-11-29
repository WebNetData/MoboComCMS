'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { publicationSections, type PublicationSection, type PublicationStatus, type PublicationQualityView } from '@/modules/content/domain/publication-quality'
import styles from './quality.module.css'

const stateLabels: Record<string, string> = {
  DRAFT: 'پیش‌نویس',
  PENDING: 'در انتظار بررسی',
  SCHEDULED: 'زمان‌بندی‌شده',
  PUBLISHED: 'منتشرشده',
  REJECTED: 'ردشده',
}

type Request = { section: PublicationSection | ''; status: PublicationStatus; cursors: number[]; revision: number }
type Result = { request: Request; view?: PublicationQualityView; error?: string }
const initial: Request = { section: '', status: 'waiting', cursors: [], revision: 0 }
const format = new Intl.NumberFormat('fa-IR')

export default function PublicationQuality() {
  const [request, setRequest] = useState<Request>(initial)
  const [result, setResult] = useState<Result>()

  useEffect(() => {
    const params = new URLSearchParams({ status: request.status })
    if (request.section) params.set('section', request.section)
    const cursor = request.cursors.at(-1)
    if (cursor) params.set('before', String(cursor))
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/admin/publication-quality?' + params, { signal: controller.signal, cache: 'no-store' })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error === 'forbidden' ? 'برای دیدن کنترل کیفیت، با نقش مجاز وارد شوید.' : body?.error || 'گزارش بارگذاری نشد.')
      }
      return await response.json() as PublicationQualityView
    }
    load().then(view => {
      if (!controller.signal.aborted) setResult({ request, view })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setResult({ request, error: error instanceof Error ? error.message : 'گزارش بارگذاری نشد.' })
    })
    return () => controller.abort()
  }, [request])

  const current = result?.request === request ? result : undefined
  const shown = current?.view
  const allowed = result?.view?.allowed ?? []
  const selected = request.section || result?.view?.section

  return <div className={styles.workspace} dir="rtl">
    <header className={styles.hero}>
      <div><h1>کنترل کیفیت انتشار</h1>
        <p>نوشته‌ها، رسانه‌ها و محصولات را مرور کنید و از هر مورد مستقیم به بخش نیازمند اصلاح بروید.</p></div>
      {shown && <div className={styles.metric}><strong>{format.format(shown.items.length)}</strong><span>مورد نیازمند اصلاح از {format.format(shown.checked)} بررسی در این صفحه</span></div>}
    </header>
    {allowed.length > 0 && <section className={styles.controls} aria-label="فیلتر گزارش">
      <nav aria-label="بخش‌های قابل بررسی" className={styles.sections}>
        {publicationSections.filter(section => allowed.includes(section.id)).map(section => <button
          className={styles.sectionButton} key={section.id} type="button" aria-pressed={selected === section.id}
          onClick={() => setRequest(previous => ({ ...previous, section: section.id, cursors: [] }))}
        >{section.title}</button>)}
      </nav>
      <label className={styles.filter}><span>وضعیت انتشار</span>
        <select className="select" value={request.status}
          onChange={event => setRequest(previous => ({ ...previous, status: event.target.value === 'published' ? 'published' : 'waiting', cursors: [] }))}>
          <option value="waiting">آماده‌سازی و انتظار انتشار</option>
          <option value="published">منتشرشده</option>
        </select>
      </label>
    </section>}
    <section className={styles.results} aria-label="نتیجهٔ بررسی" aria-busy={!current}>
      {!current && <p className={styles.message} role="status">در حال بررسی موارد این صفحه…</p>}
      {current?.error && <div className={styles.message}><p role="alert">{current.error}</p>
        <button className="btn btn-secondary" type="button" onClick={() => setRequest(previous => ({ ...previous, revision: previous.revision + 1 }))}>تلاش دوباره</button>
      </div>}
      {shown && shown.items.length === 0 && <p className={styles.message} role="status">
        {shown.checked ? 'در موارد بررسی‌شدهٔ این صفحه نقصی پیدا نشد.' : 'موردی با وضعیت انتخاب‌شده ثبت نشده است.'}
      </p>}
      {shown && shown.items.length > 0 && <ul className={styles.cards}>{shown.items.map(item => <li key={item.id} className={styles.card}>
        <div className={styles.cardHeader}>
          <div><span className={styles.state}>{stateLabels[item.state] ?? item.state}</span><h2 dir="auto">{item.title || 'بدون عنوان'}</h2></div>
          <Link className="btn btn-secondary btn-sm" href={item.editHref}>باز کردن ویرایشگر</Link>
        </div>
        <ul className={styles.issues}>{item.issues.map(issue => <li key={issue.key}>
          <Link className={styles.issue} href={issue.href}>
            <span>{issue.label}</span><span className={issue.required ? styles.required : styles.advisory}>{issue.required ? 'ضروری' : 'پیشنهاد اصلاح'}</span>
          </Link>
        </li>)}</ul>
      </li>)}</ul>}
      {shown && (request.cursors.length > 0 || shown.nextBefore !== null) && <nav aria-label="صفحه‌بندی گزارش" className={styles.pager}>
        <button type="button" className="btn btn-secondary" disabled={request.cursors.length === 0}
          onClick={() => setRequest(previous => ({ ...previous, cursors: previous.cursors.slice(0, -1) }))}>صفحهٔ قبلی</button>
        <span>صفحهٔ {format.format(request.cursors.length + 1)}</span>
        <button type="button" className="btn btn-secondary" disabled={shown.nextBefore === null} onClick={() => {
          if (shown.nextBefore) setRequest(previous => ({ ...previous, cursors: [...previous.cursors, shown.nextBefore as number] }))
        }}>صفحهٔ بعد</button>
      </nav>}
    </section>
  </div>
}
