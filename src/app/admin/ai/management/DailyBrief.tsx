'use client'

import { useState } from 'react'
import type { ManagementSection, ManagementAdvice } from '@/modules/ai/domain/management'
import s from '@/components/Growth.module.css'

const dateFormat = new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'})

export default function DailyBrief({
  sections,
  checkedAt,
  advice = [],
}: {
  sections: ManagementSection[]
  checkedAt: string
  advice?: ManagementAdvice[]
}) {
  const [urgent, setUrgent] = useState(false)
  const [copied, setCopied] = useState('')
  const signals = sections
    .flatMap((section) => section.signals.filter((item) => item.count > 0).map((signal) => ({ signal, section })))
    .sort(
      (a, b) =>
        Number(b.signal.tone === 'urgent') - Number(a.signal.tone === 'urgent') || b.signal.count - a.signal.count,
    )
  const blocked = sections.filter((section) => section.state === 'unavailable')
  const critical = signals.filter((row) => row.signal.tone === 'urgent')
  const visible = urgent ? critical : signals
  const recommendations = new Map(advice.map((item) => [item.signalId, item.text]))
  const brief = [
    'گزارش مدیریت موبوکام · ' + dateFormat.format(new Date(checkedAt)),
    urgent ? 'فقط موارد فوری' : 'تمام موارد در محدودهٔ انتخابی',
    ...visible.map(
      ({ signal, section }) =>
        section.label +
        ' · ' +
        signal.label +
        ' (' +
        signal.count.toLocaleString('fa-IR') +
        ') — ' +
        signal.recommendation +
        (recommendations.has(signal.id)
          ? ' · پیشنهاد هوش مصنوعی برای بازبینی: ' + recommendations.get(signal.id)
          : ''),
    ),
    ...blocked.map((section) => section.label + ' · اطلاعات در دسترس نیست'),
  ].join('\n')
  return (
    <section className={s.desk} data-hue="iris">
      <div className={s.head}>
        <h2>اولویت‌های امروز</h2>
        <small>بر اساس گزارش فعلی بخش‌های انتخابی</small>
      </div>
      <div className={s.grid}>
        {[
          [critical.length, 'هشدار فوری'],
          [signals.length - critical.length, 'نیازمند توجه'],
          [blocked.length, 'بخش بدون داده'],
        ].map(([count, label]) => (
          <div key={label} className={s.metric}>
            <small>{label}</small>
            <strong>{count.toLocaleString('fa-IR')}</strong>
          </div>
        ))}
      </div>
      <div className={s.tools}>
        <button
          type="button"
          aria-pressed={urgent}
          onClick={() => {
            setUrgent(!urgent)
            setCopied('')
          }}
        >
          گزارش فقط فوری‌ها
        </button>
        <button
          type="button"
          disabled={!visible.length && !blocked.length}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(brief)
              setCopied('گزارش کپی شد')
            } catch {
              setCopied('از بخش متن گزارش، دستی کپی کنید')
            }
          }}
        >
          کپی گزارش مدیریت
        </button>
        <span role="status">{copied}</span>
      </div>
      <details>
        <summary>متن کامل گزارش</summary>
        <textarea readOnly aria-label="متن گزارش" rows={6} value={brief} />
      </details>
    </section>
  )
}
