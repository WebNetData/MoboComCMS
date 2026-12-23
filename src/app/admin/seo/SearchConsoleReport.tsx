import { useEffect, useRef, useState } from 'react'
import type { SearchConsoleResult, SearchConsoleReport as Report } from '@/modules/seo/domain/search-console'
import styles from './EditionAudit.module.css'

const number = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 1 })
const metrics = [
  { key: 'clicks', title: 'کلیک', number },
  { key: 'impressions', title: 'نمایش', number },
  { key: 'ctr', title: 'نرخ کلیک', number: percent },
  { key: 'position', title: 'میانگین جایگاه', number },
] as const
const notices = {
  'not-configured': 'حساب سرویس Search Console در تنظیمات سرور ثبت نشده است.',
  'invalid-config': 'تنظیمات حساب سرویس یا ملک با نشانی اصلی سایت سازگار نیست.',
  'access-denied': 'Google دسترسی خواندن به این ملک را تأیید نکرد. دسترسی حساب سرویس و فعال بودن API را بررسی کنید.',
  'rate-limited': 'سقف درخواست گزارش پر شده است. بعداً دوباره تلاش کنید.',
  unavailable: 'گزارش از Search Console دریافت نشد.',
} satisfies Record<Exclude<SearchConsoleResult['status'], 'ready'>, string>

function PerformanceData({ report }: { report: Report }) {
  const { totals, days } = report
  return <>
    <p className="muted"><bdi dir="ltr">{report.property}</bdi> · <bdi>{report.startDate}</bdi> تا <bdi>{report.endDate}</bdi> به وقت اقیانوس آرام</p>
    {!totals ? <p role="status">در این بازه دادهٔ نهایی برای جست‌وجوی وب ثبت نشده است.</p> : <>
      <dl className="seo-form">{metrics.map(metric => <div key={metric.key}>
        <dt>{metric.title}</dt><dd>{metric.number.format(totals[metric.key])}</dd>
      </div>)}</dl>
      {days.length > 0 && <details>
        <summary>دادهٔ روزانهٔ نهایی</summary>
        <div className={`table-wrap ${styles.tableRegion}`} role="region" aria-label="عملکرد روزانهٔ جست‌وجوی وب" tabIndex={0}>
          <table className="table">
            <thead><tr><th scope="col">روز</th>{metrics.map(metric => <th key={metric.key} scope="col">{metric.title}</th>)}</tr></thead>
            <tbody>{days.map(day => <tr key={day.date}>
              <th scope="row"><bdi>{day.date}</bdi></th>
              {metrics.map(metric => <td key={metric.key}>{metric.number.format(day[metric.key])}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </details>}
    </>}
  </>
}

export function SearchConsoleReport() {
  const [report, setReport] = useState<SearchConsoleResult | { status: 'loading' }>()
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function load() {
    if (pending.current) return
    const request = new AbortController()
    pending.current = request
    setReport({ status: 'loading' })
    try {
      const response = await fetch('/api/admin/seo', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'read-search-console' }), signal: request.signal, cache: 'no-store',
      })
      const result = response.ok ? (await response.json()).searchConsole as SearchConsoleResult
        : { status: response.status === 429 ? 'rate-limited' : 'unavailable' } as const
      if (!request.signal.aborted) setReport(result)
    } catch {
      if (!request.signal.aborted) setReport({ status: 'unavailable' })
    } finally {
      pending.current = null
    }
  }

  return <section className="xm-section" aria-labelledby="search-console-report-title">
    <h2 id="search-console-report-title">عملکرد جست‌وجو در Google Search Console</h2>
    <div className="card">
      <button type="button" className="btn btn-ghost btn-sm" disabled={report?.status === 'loading'} onClick={() => void load()}>دریافت گزارش ۲۸ روزه</button>
      {report?.status === 'ready' ? <PerformanceData report={report} />
        : report && <p role="status">{report.status === 'loading' ? 'در حال دریافت گزارش…' : notices[report.status]}</p>}
    </div>
  </section>
}
