'use client'

import { useState } from 'react'

export type TimingReport = {
  version: string
  groups: { group: string; count: number; p95: number; failures: number }[]
}

const storageKey = 'mobocom.monitoring.http.v1'
const number = (value: number) => value.toLocaleString('fa-IR')

export default function RequestTiming({ report }: { report: TimingReport }) {
  const [comparison, setComparison] = useState<TimingReport | null>(null)
  const [message, setMessage] = useState('')
  function snapshot(mode: 'save' | 'compare' | 'clear') {
    try {
      if (mode === 'save') {
        localStorage.setItem(storageKey, JSON.stringify(report))
        setComparison(null)
        setMessage('مبنای مقایسه در این مرورگر ذخیره شد.')
      } else if (mode === 'clear') {
        localStorage.removeItem(storageKey)
        setComparison(null)
        setMessage('مبنای مقایسه پاک شد.')
      } else {
        const previous = JSON.parse(localStorage.getItem(storageKey) || 'null')
        if (!previous || typeof previous.version !== 'string' || !Array.isArray(previous.groups)
          || previous.groups.length > 100 || !previous.groups.every((row: TimingReport['groups'][number]) =>
            row && typeof row.group === 'string' && Number.isFinite(row.p95))) {
          setMessage('مبنای معتبری در این مرورگر پیدا نشد.')
          return
        }
        setComparison(previous)
        setMessage('مقایسه با نسخهٔ ' + previous.version)
      }
    } catch { setMessage('دسترسی به حافظهٔ این مرورگر ممکن نیست.') }
  }

  return <section className="sa-card" aria-labelledby="http-timing-title">
    <header className="sa-card-head"><h2 id="http-timing-title">زمان پاسخ صفحه‌ها و API</h2><small className="sa-sub">نسخهٔ {report.version}</small></header>
    <p className="sa-hint">صدک ۹۵ زمان پاسخ سرور، بر پایهٔ حداکثر ۱۲۸ درخواست اخیر هر گروه در این پردازش. برای مقایسه، حجم و نوع درخواست‌ها را هم در نظر بگیرید.</p>
    {!report.groups.length ? <p className="sa-hint">هنوز درخواستی ثبت نشده است.</p> : <>
      <div className="sa-table-wrap" role="region" aria-label="جدول زمان پاسخ به تفکیک گروه مسیر" tabIndex={0}>
        <table className="data sa-table">
          <thead><tr><th>گروه مسیر</th><th>نمونه</th><th>صدک ۹۵ (میلی‌ثانیه)</th><th>خطای سرور</th>{comparison && <th>تغییر (میلی‌ثانیه)</th>}</tr></thead>
          <tbody>{report.groups.slice(0, 12).map(row => {
            const prior = comparison?.groups.find(other => other.group === row.group)
            return <tr key={row.group}><td dir="ltr">{row.group}</td><td>{number(row.count)}</td>
              <td>{number(row.p95)}</td><td>{number(row.failures)}</td>
              {comparison && <td dir="ltr">{prior ? (row.p95 > prior.p95 ? '+' : '') + number(row.p95 - prior.p95) : '—'}</td>}
            </tr>
          })}</tbody>
        </table>
      </div>
      <div className="sa-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => snapshot('save')}>ذخیرهٔ مبنا در مرورگر</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => snapshot('compare')}>مقایسه با مبنا</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => snapshot('clear')}>پاک کردن مبنا</button>
      </div>
      <span role="status" className="sa-sub">{message}</span>
    </>}
  </section>
}
