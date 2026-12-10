'use client'

import { useId, useRef, useState } from 'react'
import type { HostedDeliveryView } from '@/modules/repository/domain/hosted-delivery'
import { faDate, send } from '../shared'

export default function HostedDelivery({ id, view, refresh }: { id: number; view: HostedDeliveryView; refresh: () => Promise<boolean> }) {
  const label = useId()
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [blocked, setBlocked] = useState(false)
  const lock = useRef(false)
  const { activeSite, activeAt, delivered, canConfirm } = view

  async function refreshView() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      if (await refresh()) {
        setBlocked(false)
        setNotice('')
      } else setNotice('دریافت وضعیت تحویل ممکن نشد. دوباره وضعیت را بخوانید.')
    } finally { lock.current = false; setBusy(false) }
  }

  async function confirm() {
    if (lock.current || blocked || !canConfirm || !activeSite || !activeAt) return
    lock.current = true
    setBusy(true)
    setNotice('')
    try {
      const result = await send('/api/admin/repository', 'POST', { op: 'platform.deliver', id, site: activeSite, activeAt, previousDeliveryAt: delivered?.at ?? null })
      setReview(false)
      const refreshed = await refresh()
      setBlocked(!refreshed)
      if (!result.ok) setNotice('ثبت تحویل تأیید نشد. وضعیت تازهٔ لایسنس را بررسی کنید.')
      else if (!refreshed) setNotice('تحویل ثبت شد. برای دیدن نتیجه، وضعیت را دوباره بخوانید.')
    } finally { lock.current = false; setBusy(false) }
  }

  return <section aria-labelledby={label} aria-busy={busy}>
    <p id={label}><strong>تحویل سایت میزبانی‌شده</strong></p>
    {delivered ? <p>آخرین تحویل <bdi>{delivered.site}</bdi> · {faDate(delivered.at)}</p> : <p>در انتظار ثبت تحویل</p>}
    {notice && <p role="status">{notice}</p>}
    {blocked ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void refreshView()}>خواندن دوبارهٔ وضعیت</button>
      : canConfirm && activeSite && (review ? <>
        <p>تأیید می‌کنید دسترسی به <bdi>{activeSite}</bdi> به مشتری تحویل شده است؟</p>
        <div className="sa-row-actions">
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void confirm()}>تأیید تحویل</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setReview(false)}>انصراف</button>
        </div>
      </> : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setReview(true)}>بررسی ثبت تحویل</button>)}
  </section>
}
