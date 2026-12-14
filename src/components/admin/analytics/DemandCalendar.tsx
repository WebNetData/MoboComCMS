'use client'

import { useState } from 'react'
import { editorialCalendar, editorialPlan, type Topic } from '@/modules/analytics/domain/editorial-plan'
import s from '@/components/Growth.module.css'

export default function DemandCalendar({ rows }: { rows: Topic[] }) {
  const [capacity, setCapacity] = useState(1)
  const [now, stamp] = useState<Date | null>(null)
  const plan = now ? editorialPlan(rows, now, capacity) : []
  return (
    <details
      className={s.desk}
      onToggle={(e) => {
        if (e.currentTarget.open) stamp(new Date())
      }}
    >
      <summary>برنامهٔ هفت‌روزهٔ تولید محتوا</summary>
      <p>
        از فردا به وقت تهران، ابتدا درخواست‌های مشابه و سپس فراوانی جست‌وجو. موضوع‌های این فهرست برای بازبینی‌اند و
        خودکار منتشر نمی‌شوند.
      </p>
      <div className={s.tools}>
        <label>
          تعداد موضوع روزانه
          <select value={capacity} onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 1)}>
            {[1, 2, 3].map((n) => (
              <option value={n} key={n}>
                {n.toLocaleString('fa-IR')}
              </option>
            ))}
          </select>
        </label>
        {now && !!plan.length && (
          <a
            className={s.link}
            download="mobocom-editorial.ics"
            href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(editorialCalendar(plan, now))}
          >
            دریافت تقویم
          </a>
        )}
      </div>
      <ol>
        {plan.map((row) => (
          <li key={row.value}>
            <time dateTime={row.date}>
              {new Date(row.date).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' })}
            </time>
            {' · '}
            <bdi>{row.value}</bdi>
            {' · '}
            {row.count.toLocaleString('fa-IR')} جست‌وجو
            {row.match && ' · ' + row.match.count.toLocaleString('fa-IR') + ' حامی'}
          </li>
        ))}
      </ol>
    </details>
  )
}
