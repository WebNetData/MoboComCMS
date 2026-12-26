'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { giftReleaseLabel, MAX_DIGITAL_GIFT_MESSAGE, type ScheduledGiftView } from '@/modules/store/domain/digital-gift'
import { digitalGiftScheduleCopy } from '@/modules/store/domain/digital-gift-schedule-copy'
import styles from './DigitalGifts.module.css'

function writeError(response: Response, original: unknown, locale: 'fa' | TranslationLocale, copy: ReturnType<typeof digitalGiftScheduleCopy>) {
  if (locale === 'fa' && typeof original === 'string' && original) return original
  if (response.status === 404 && original === 'گیرندهٔ مجاز برای این هدیه پیدا نشد') return copy.recipientUnavailable
  if (response.status === 400 && [
    'تاریخ و ساعت دریافت هدیه را وارد کنید',
    'این ساعت در تقویم تهران معتبر نیست',
    'زمان هدیه باید در ۹۰ روز آینده و پیش از پایان اعتبار خرید باشد',
  ].some(message => message === original)) return copy.invalidSchedule
  if (response.status === 409) return copy.conflict
  if (response.status === 429) return copy.rateLimited
  return copy.saveFailed
}

export default function DigitalGiftSchedule({ orderId, lineId, locale = 'fa' }: {
  orderId: number
  lineId: number
  locale?: 'fa' | TranslationLocale
}) {
  const copy = digitalGiftScheduleCopy(locale)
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
        setError(copy.loadError)
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [endpoint, lineId, open, attempt, copy.loadError])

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
      if (!response.ok) { setError(writeError(response, body.error, locale, copy)); return }
      setGift(body.gift ?? null)
      setStatus(action === 'cancel' ? copy.cancelled : copy.saved)
      request.current = null
      if (action === 'schedule') {
        setUsername('')
        setReleaseAt('')
        setMessage('')
      }
    } catch {
      setError(copy.networkError)
    } finally {
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (releaseAt) void change('schedule')
  }

  const accessLabel = (iso: string) => giftReleaseLabel(iso, locale)

  return <details className={styles.schedule} lang={languageTag(locale)} dir={directionOfLanguage(locale)} onToggle={event => {
    if (event.currentTarget.open) {
      setLoading(true)
      setLoadFailed(false)
      setError('')
    }
    setOpen(event.currentTarget.open)
  }}>
    <summary>{copy.title}</summary>
    <div className={styles.body}>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {loading ? <p role="status">{copy.loading}</p> : loadFailed ? <button type="button" onClick={() => { setError(''); setLoadFailed(false); setLoading(true); setAttempt(value => value + 1) }}>{copy.retry}</button> : gift ? <div className={styles.body}>
        <p>{copy.recipient} <bdi dir="ltr">@{gift.username}</bdi></p>
        <p>{copy.accessAt} <time dateTime={gift.releaseAt}>{accessLabel(gift.releaseAt)}</time></p>
        {gift.canCancel ? <button type="button" disabled={saving} onClick={() => void change('cancel')}>{copy.cancel}</button> : <p>{copy.released}</p>}
      </div> : <form onSubmit={submit} className={styles.body} aria-busy={saving}>
        <p>{copy.terms}</p>
        <label>{copy.username}
          <input required minLength={3} maxLength={20} autoComplete="off" dir="ltr" value={username} disabled={saving} onChange={event => setUsername(event.target.value)} />
        </label>
        <label>{copy.receiveAt}
          {locale === 'fa'
            ? <JalaliDateInput withTime required aria-label={copy.receiveAt} value={releaseAt} disabled={saving} onChange={setReleaseAt} />
            : <input type="datetime-local" className="input" required value={releaseAt} disabled={saving} onChange={event => setReleaseAt(event.target.value)} />}
        </label>
        <label>{copy.message}
          <textarea maxLength={MAX_DIGITAL_GIFT_MESSAGE} value={message} disabled={saving} dir="auto" onChange={event => setMessage(event.target.value)} rows={2} />
        </label>
        <button type="submit" className={styles.primary} disabled={saving || !releaseAt}>{saving ? copy.saving : copy.save}</button>
      </form>}
    </div>
  </details>
}
