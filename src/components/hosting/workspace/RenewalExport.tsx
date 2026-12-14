'use client'

import { useState } from 'react'
import { renewalCalendar } from '@/modules/hosting/domain/renewal-calendar'
import s from '@/components/Growth.module.css'

export default function RenewalExport({ rows }: { rows: Parameters<typeof renewalCalendar>[0] }) {
  const [days, setDays] = useState(3)
  const [notice, setNotice] = useState('')
  function download() {
    const body = renewalCalendar(rows, days)
    if (!body) {
      setNotice('در این فهرست سررسیدی در آینده وجود ندارد.')
      return
    }
    const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'mobocom-cloud.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    setNotice('فایل تقویم آماده شد. برای دریافت یادآوری آن را در تقویم خود وارد کنید.')
  }
  return (
    <details className={s.desk} data-hue="sea">
      <summary>افزودن تمدیدها به تقویم شخصی</summary>
      <p>
        فایل خصوصی شامل نام و موعد سرویس‌های آینده در همین فهرست است. یادآوری فقط برای زمان‌هایی که هنوز نگذشته‌اند
        درج می‌شود.
      </p>
      <div className={s.tools}>
        <label>
          یادآوری
          <select
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value))
              setNotice('')
            }}
          >
            <option value="0">بدون یادآوری</option>
            <option value="1">یک روز قبل</option>
            <option value="3">سه روز قبل</option>
            <option value="7">یک هفته قبل</option>
          </select>
        </label>
        <button type="button" className={s.primary} onClick={download}>
          دریافت تقویم ICS
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
    </details>
  )
}
