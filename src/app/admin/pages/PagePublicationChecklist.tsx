'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { pagePublicationChecklist } from '@/modules/site/server/page-publication-checklist'

type Report = Awaited<ReturnType<typeof pagePublicationChecklist>>

export default function PagePublicationChecklist() {
  const [report, setReport] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function load() {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      const response = await fetch('/api/admin/cms?type=pages&publicationChecklist=1', { cache: 'no-store' })
      if (!response.ok) throw new Error('checklist unavailable')
      setReport(await response.json())
    } catch { setError(true) } finally { setBusy(false) }
  }
  return <section className="sa-card mb-4" aria-labelledby="page-publish-checklist">
    <h2 className="font-bold" id="page-publish-checklist">بازبینی پیش از انتشار صفحه</h2>
    <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void load()}>{busy ? 'در حال بررسی…' : 'بررسی پیش‌نویس‌ها'}</button>
    {error && <p role="alert">نتیجهٔ بازبینی در دسترس نیست.</p>}
    {report && <>{report.rows.length ? <ul className="sa-rows">{report.rows.map(row => <li key={row.id}><Link href={`/admin/pages?edit=${row.id}`}>
        <span className="sa-grow"><b>{row.title}</b><small>{row.issues.length ? row.issues.map(issue => issue.label).join('، ') : 'در این بررسی موردی ثبت نشد.'}</small></span><span className="sa-link">بازبینی</span>
      </Link><details className="py-2">
        <summary>پیش‌نمایش اشتراک‌گذاری</summary>
        <p><strong>{row.share.title}</strong></p><p>{row.share.description}</p>
        <p className="break-all" dir="ltr">{row.share.canonical}</p>
        {row.share.image && <p className="break-all">تصویر اشتراک‌گذاری <bdi dir="ltr">{row.share.image}</bdi></p>}
        {row.builderDraft && <small>پیوندها و تصاویر پیش‌نویس صفحه‌ساز بررسی شدند. پیش‌نمایش اشتراک‌گذاری از طراحی ثبت‌شده برای انتشار استفاده می‌کند.</small>}
      </details></li>)}</ul> : <p>صفحهٔ پیش‌نویس وجود ندارد.</p>}
      {report.hasMore && <small>۳۰ پیش‌نویس با تازه‌ترین تغییر نمایش داده شده‌اند.</small>}
    </>}
  </section>
}
