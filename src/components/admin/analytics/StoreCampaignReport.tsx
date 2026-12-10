'use client'

import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import { formatMoney, normalizeCurrency } from '@/shared/money'
import type { storeCampaignReport } from '@/modules/analytics/server/store-campaign-report'

type Report = Awaited<ReturnType<typeof storeCampaignReport>>

export default function StoreCampaignReport({ days }: { days: number }) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = (persian: string, english: string) => fa ? persian : english
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<{ report: Report } | { error: true } | null>(null)
  useEffect(() => {
    const request = new AbortController()
    fetch(`/api/admin/analytics?campaigns=1&days=${days}&page=${page}`, { cache: 'no-store', signal: request.signal })
      .then(async response => { if (!response.ok) throw new Error('campaign report'); return response.json() as Promise<Report> })
      .then(report => { if (!request.signal.aborted) setResult({ report }) })
      .catch(() => { if (!request.signal.aborted) setResult({ error: true }) })
    return () => request.abort()
  }, [days, page])

  function navigate(next: number) {
    setResult(null)
    setPage(next)
  }

  return <section className="card mb-6" aria-labelledby="campaign-sales-title">
    <h2 className="font-bold mb-2" id="campaign-sales-title">{L('فروش کمپین‌ها', 'Campaign sales')}</h2>
    <p className="muted text-sm mb-3">{L('سفارش‌های دارای برچسب کمپین بر اساس روز پرداخت فاکتور، به تفکیک ارز. خالص پس از کسر بازپرداخت ثبت‌شده تا امروز است.', 'Tagged orders by invoice payment day and currency. Net deducts refunds recorded to date.')}</p>
    {!result && <p role="status">{L('در حال دریافت…', 'Loading…')}</p>}
    {result && 'error' in result && <p role="alert">{L('گزارش فروش کمپین در دسترس نیست.', 'The campaign sales report is unavailable.')}</p>}
    {result && 'report' in result && (result.report.rows.length ? <>
      <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={L('جدول فروش کمپین‌ها', 'Campaign sales table')}>
        <table className="data"><thead><tr>{[L('منبع و کمپین', 'Source and campaign'), L('سفارش', 'Orders'), L('فروش', 'Gross'), L('بازپرداخت', 'Refunds'), L('خالص', 'Net')].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{result.report.rows.map(row => <tr key={`${row.campaign}:${row.currency}`}>
            <th scope="row"><bdi>{row.campaign}</bdi></th><td>{row.orders.toLocaleString(fa ? 'fa-IR' : 'en-US')}</td>
            {[row.grossMinor, row.refundMinor, row.netMinor].map((amount, index) => <td key={['gross', 'refund', 'net'][index]}>{formatMoney(BigInt(amount), normalizeCurrency(row.currency), fa ? 'fa-IR' : 'en-US')}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </> : <p>{L('برای این بازه فروش دارای برچسب کمپین ثبت نشده است.', 'No tagged sales were recorded in this period.')}</p>)}
    {result && 'report' in result && (page > 1 || result.report.hasMore) && <nav className="flex gap-2 mt-3" aria-label={L('صفحه‌بندی کمپین‌ها', 'Campaign pagination')}>
      <button className="btn btn-ghost" type="button" disabled={page === 1} onClick={() => navigate(page - 1)}>{L('قبلی', 'Previous')}</button>
      <button className="btn btn-ghost" type="button" disabled={!result.report.hasMore} onClick={() => navigate(page + 1)}>{L('بعدی', 'Next')}</button>
    </nav>}
  </section>
}
