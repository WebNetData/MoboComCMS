'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { pagePublicationChecklist } from '@/modules/site/server/page-publication-checklist'
import { publicationFindingGroup } from '@/modules/site/domain/page-publication'

type Report = Awaited<ReturnType<typeof pagePublicationChecklist>>
const groups = { metadata: 'عنوان و توضیح', links: 'پیوندها', images: 'تصویر و رسانه', review: 'بررسی دستی' } as const

function PublicationFindings({ issues }: { issues: Report['rows'][number]['issues'] }) {
  if (!issues.length) return <small>در این بررسی موردی ثبت نشد.</small>
  return <details>
    <summary>{issues.length.toLocaleString('fa-IR')} مورد برای بازبینی</summary>
    <dl>{(Object.entries(groups) as [keyof typeof groups, string][]).map(([group, label]) => {
      const entries = issues.filter(issue => publicationFindingGroup(issue.key) === group)
      return entries.length ? <div key={group}><dt><strong>{label}</strong></dt><dd><ul>{entries.map(issue => <li key={issue.key}>{issue.label}</li>)}</ul></dd></div> : null
    })}</dl>
  </details>
}

function SharePreview({ row }: { row: Report['rows'][number] }) {
  const [message, setMessage] = useState('')
  const [showImage, setShowImage] = useState(false)
  const { share } = row
  async function copyCanonical() {
    try { await navigator.clipboard.writeText(share.canonical); setMessage('نشانی اشتراک‌گذاری کپی شد.') }
    catch { setMessage('کپی نشانی ممکن نشد.') }
  }
  return <details className="py-2">
    <summary>پیش‌نمایش اشتراک‌گذاری</summary>
    <p><strong>{share.title}</strong></p><p>{share.description}</p>
    <p className="break-all" dir="ltr">{share.canonical}</p>
    {share.canonical && <button className="btn btn-ghost" type="button" onClick={() => void copyCanonical()}>کپی نشانی اشتراک‌گذاری</button>}
    {message && <small role="status">{message}</small>}
    {share.previewImage ? <>
      <button className="btn btn-ghost" type="button" aria-expanded={showImage} onClick={() => setShowImage(value => !value)}>تصویر اشتراک‌گذاری</button>
      {showImage && <img src={share.previewImage} alt={share.title} width={480} height={252} className="max-w-full h-auto" loading="lazy"
        onError={() => { setShowImage(false); setMessage('بارگذاری تصویر اشتراک‌گذاری ممکن نشد.') }} />}
    </> : share.image && <p className="break-all">نشانی تصویر اشتراک‌گذاری <bdi dir="ltr">{share.image}</bdi></p>}
    {row.builderDraft && <small>پیوندها و تصاویر پیش‌نویس صفحه‌ساز بررسی شدند. پیش‌نمایش اشتراک‌گذاری از طراحی ثبت‌شده برای انتشار استفاده می‌کند.</small>}
  </details>
}

export default function PagePublicationChecklist() {
  const [report, setReport] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [activeQuery, setActiveQuery] = useState('')
  async function load(query: string, page = 1) {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      const params = new URLSearchParams({ type: 'pages', publicationChecklist: '1', draftQuery: query, draftPage: String(page) })
      const response = await fetch('/api/admin/cms?' + params, { cache: 'no-store' })
      if (!response.ok) throw new Error('checklist unavailable')
      setReport(await response.json())
      setActiveQuery(query)
    } catch { setError(true) } finally { setBusy(false) }
  }
  return <section className="sa-card mb-4" aria-labelledby="page-publish-checklist">
    <h2 className="font-bold" id="page-publish-checklist">بازبینی پیش از انتشار صفحه</h2>
    <form className="sa-cols" onSubmit={event => {
      event.preventDefault()
      void load(String(new FormData(event.currentTarget).get('query') ?? '').trim())
    }}>
      <label className="sa-field">عنوان یا نامک پیش‌نویس<input className="input" type="search" name="query" maxLength={100} /></label>
      <button className="btn btn-ghost" type="submit" disabled={busy}>{busy ? 'در حال بررسی…' : 'بررسی پیش‌نویس‌ها'}</button>
    </form>
    {error && <p role="alert">نتیجهٔ بازبینی در دسترس نیست.</p>}
    {report && <>{report.rows.length ? <ul className="sa-rows">{report.rows.map(row => <li key={row.id}><Link href={`/admin/pages?edit=${row.id}`}>
        <span className="sa-grow"><b>{row.title}</b></span><span className="sa-link">بازبینی</span>
      </Link><PublicationFindings issues={row.issues} /><SharePreview row={row} /></li>)}</ul> : <p>پیش‌نویسی مطابق فیلتر پیدا نشد.</p>}
      {(report.hasMore || report.page > 1) && <nav aria-label="صفحه‌های بازبینی پیش‌نویس" className="flex flex-wrap gap-2">
        <button className="btn btn-ghost" type="button" disabled={busy || report.page <= 1} onClick={() => void load(activeQuery, report.page - 1)}>صفحهٔ قبل</button>
        <span>{report.page.toLocaleString('fa-IR')}</span>
        <button className="btn btn-ghost" type="button" disabled={busy || !report.hasMore || report.page >= 1000} onClick={() => void load(activeQuery, report.page + 1)}>صفحهٔ بعد</button>
      </nav>}
    </>}
  </section>
}
