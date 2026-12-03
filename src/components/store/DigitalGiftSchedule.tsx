'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import { giftReleaseLabel, MAX_DIGITAL_GIFT_MESSAGE, type ScheduledGiftView } from '@/modules/store/domain/digital-gift'
import styles from './DigitalGifts.module.css'

export default function DigitalGiftSchedule({ orderId, lineId }: { orderId: number; lineId: number }) {
  const [open, setOpen] = useState(false)
  const [gift, setGift] = useState<ScheduledGiftView | null>(null)
  const [username, setUsername] = useState('')
  const [releaseAt, setReleaseAt] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [attempt, setAttempt] = useState(0)
  const request = useRef<{ key: string; input: string } | null>(null)
  const endpoint = `/api/store/orders/${orderId}/digital-gifts`

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    fetch(endpoint, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      if (controller.signal.aborted) return
      setGift((body.gifts as ScheduledGiftView[]).find(item => item.lineId === lineId) ?? null)
    }).catch(() => {
      if (!controller.signal.aborted) {
        setLoadFailed(true)
        setError('وضعیت هدیه دریافت نشد')
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [endpoint, lineId, open, attempt])

  async function change(action: 'schedule' | 'cancel') {
    if (saving) return
    setSaving(true)
    setError('')
    setStatus('')
    try {
      const signature = JSON.stringify({ username, releaseAt, message })
      if (action === 'schedule' && request.current?.input !== signature) request.current = { input: signature, key: crypto.randomUUID() }
      const command = action === 'cancel'
        ? { action, id: gift?.id }
        : { action, lineId, username, releaseAt, message, requestKey: request.current?.key }
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'تغییر هدیه ثبت نشد')
      setGift(body.gift ?? null)
      setStatus(action === 'cancel' ? 'زمان‌بندی هدیه لغو شد.' : 'زمان‌بندی هدیه ثبت شد.')
      request.current = null
      if (action === 'schedule') {
        setUsername('')
        setReleaseAt('')
        setMessage('')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط با فروشگاه برقرار نشد')
    } finally {
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (releaseAt) void change('schedule')
  }

  return <details className={styles.schedule} onToggle={event => {
    if (event.currentTarget.open) {
      setLoading(true)
      setLoadFailed(false)
      setError('')
    }
    setOpen(event.currentTarget.open)
  }}>
    <summary>زمان‌بندی هدیهٔ دیجیتال</summary>
    <div className={styles.body}>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {loading ? <p role="status">در حال دریافت وضعیت هدیه…</p> : loadFailed ? <button type="button" onClick={() => { setError(''); setLoadFailed(false); setLoading(true); setAttempt(value => value + 1) }}>دریافت دوبارهٔ وضعیت</button> : gift ? <div className={styles.body}>
        <p>گیرنده <bdi dir="ltr">@{gift.username}</bdi></p>
        <p>زمان دسترسی <time dateTime={gift.releaseAt}>{giftReleaseLabel(gift.releaseAt)}</time></p>
        {gift.canCancel ? <button type="button" disabled={saving} onClick={() => void change('cancel')}>لغو زمان‌بندی</button> : <p>زمان دسترسی گیرنده رسیده است.</p>}
      </div> : <form onSubmit={submit} className={styles.body} aria-busy={saving}>
        <p>گیرنده از زمان انتخابی به کد یا فایل این ردیف دسترسی دارد. دسترسی خرید در حساب شما هم باقی می‌ماند.</p>
        <label>نام کاربری گیرنده
          <input required minLength={3} maxLength={20} autoComplete="off" dir="ltr" value={username} disabled={saving} onChange={event => setUsername(event.target.value)} />
        </label>
        <label>زمان دریافت به وقت تهران
          <JalaliDateInput withTime required aria-label="زمان دریافت به وقت تهران" value={releaseAt} disabled={saving} onChange={setReleaseAt} />
        </label>
        <label>پیام هدیه (اختیاری)
          <textarea maxLength={MAX_DIGITAL_GIFT_MESSAGE} value={message} disabled={saving} onChange={event => setMessage(event.target.value)} rows={2} />
        </label>
        <button type="submit" className={styles.primary} disabled={saving || !releaseAt}>{saving ? 'در حال ثبت…' : 'ثبت زمان‌بندی'}</button>
      </form>}
    </div>
  </details>
}
