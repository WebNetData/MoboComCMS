'use client'

import { useState } from 'react'
import s from '@/components/Growth.module.css'

type Slow = { model: string; action: string; ms: number }
type ErrorRow = { event: string; path: string }
type Bucket = { label: string; count: number; total: number; max: number }
function summarize(events: { label: string; ms: number }[]) {
  const groups = new Map<string, Bucket>()
  for (const { label, ms } of events) {
    const item = groups.get(label) ?? { label, count: 0, total: 0, max: 0 }
    item.count++
    item.total += ms
    item.max = Math.max(item.max, ms)
    groups.set(label, item)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || b.count - a.count)
}
const number = (value: number) => value.toLocaleString('fa-IR', { maximumFractionDigits: 1 })
export default function Hotspots({ runtime }: { runtime: { errors: ErrorRow[]; slowQueries: Slow[] } }) {
  const [showErrors, setShowErrors] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const groups = summarize(
    showErrors
      ? runtime.errors.map((e) => ({ label: e.event, ms: 0 }))
      : runtime.slowQueries.map((q) => ({ label: q.model + '.' + q.action, ms: q.ms })),
  )
  const rows = groups.filter((row) => !repeat || row.count > 1)
  const total = groups.reduce((sum, row) => sum + (showErrors ? row.count : row.total), 0)
  return (
    <section className={s.desk} data-hue="sea">
      <h2>اولویت رفع کندی و خطا</h2>
      <p>سهم هر گروه در نمونه‌های اخیر همین پردازش، به ترتیب مجموع زمان یا تعداد خطا</p>
      <div className={s.tools}>
        <button type="button" aria-pressed={!showErrors} onClick={() => setShowErrors(false)}>
          کوئری‌های کند
        </button>
        <button type="button" aria-pressed={showErrors} onClick={() => setShowErrors(true)}>
          رویدادهای خطا
        </button>
        <button type="button" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}>
          فقط تکراری‌ها
        </button>
      </div>
      {!rows.length && <p>نمونه‌ای با این شرایط ثبت نشده است.</p>}
      {rows.slice(0, 8).map((row) => (
        <div key={row.label} className={s.row}>
          <div>
            <bdi>{row.label}</bdi>
            <small>
              {number(row.count)} بار
              {!showErrors &&
                ' · میانگین ' + number(row.total / row.count) + ' · بیشینه ' + number(row.max) + ' میلی‌ثانیه'}
            </small>
            {total > 0 && (
              <progress aria-label={row.label} max={total} value={showErrors ? row.count : row.total} />
            )}
          </div>
          <strong>
            {showErrors ? number((100 * row.count) / total) + '٪' : number(row.total) + ' میلی‌ثانیه'}
          </strong>
        </div>
      ))}
    </section>
  )
}
