'use client'

import { useEffect, useState } from 'react'
import { giftReleaseLabel, type ReceivedGiftDetail, type ReceivedGiftView } from '@/modules/store/domain/digital-gift'
import styles from './DigitalGifts.module.css'
import delivery from './OrderLineDeliveries.module.css'

export default function ReceivedDigitalGifts() {
  const [gifts, setGifts] = useState<ReceivedGiftView[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [before, setBefore] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/me/store-gifts${before ? `?before=${before}` : ''}`, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      if (controller.signal.aborted) return
      const received: ReceivedGiftView[] = body.gifts
      setGifts(items => before ? [...items, ...received.filter(gift => !items.some(item => item.id === gift.id))] : received)
      setNext(body.next)
    }).catch(() => {
      if (!controller.signal.aborted) setError('هدیه‌ها بارگذاری نشدند.')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [attempt, before])
  if (!error && !gifts.length && !next) return null
  return <section id="digital-gifts" aria-labelledby="digital-gifts-title" className={delivery.group}>
    <h2 id="digital-gifts-title">هدیه‌های دیجیتال من</h2>
    {error && <div className={delivery.feedback}><p role="alert">{error}</p><button type="button" onClick={() => { setError(''); setLoading(true); setAttempt(value => value + 1) }}>تلاش دوباره</button></div>}
    {gifts.map(gift => <ReceivedGift key={gift.id} gift={gift} />)}
    {next && !error && <button className={delivery.reveal} type="button" disabled={loading} onClick={() => { setLoading(true); setBefore(next) }}>هدیه‌های قبلی</button>}
  </section>
}

function ReceivedGift({ gift }: { gift: ReceivedGiftView }) {
  const [detail, setDetail] = useState<ReceivedGiftDetail | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const endpoint = `/api/me/store-gifts/${gift.id}`

  async function toggleGift() {
    if (detail) {
      setDetail(null)
      setCopyStatus('')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch(endpoint, { cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'هدیه باز نشد')
      setDetail(body.gift)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد')
    } finally {
      setBusy(false)
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopyStatus('کد کپی شد.')
    } catch {
      setCopyStatus('کپی در دسترس نیست.')
    }
  }

  return <article className={delivery.line} aria-busy={busy}>
    <header className={delivery.head}>
      <div><h3>{gift.name}</h3>{gift.variant && <small>{gift.variant}</small>}</div>
      <time dateTime={gift.releaseAt}>{giftReleaseLabel(gift.releaseAt)}</time>
    </header>
    {gift.message && <p className={delivery.note}>{gift.message}</p>}
    <button className={delivery.reveal} type="button" aria-expanded={!!detail} disabled={busy} onClick={() => void toggleGift()}>{detail ? 'بستن جزئیات هدیه' : busy ? 'در حال باز کردن…' : 'باز کردن هدیه'}</button>
    {error && <p role="alert">{error}</p>}
    {detail && <div className={delivery.details}>
      {!!detail.codes.length && <ul className={delivery.rows} aria-label="کد هدیه">{detail.codes.map(code => <li key={code}><b>کد هدیه</b><code dir="ltr">{code}</code><button type="button" onClick={() => void copy(code)}>کپی کد</button></li>)}</ul>}
      {!!detail.files.length && <ul className={delivery.files} aria-label="فایل‌های هدیه">{detail.files.map(file => <li key={file.id}><span>{file.label}</span><a href={`${endpoint}?file=${file.id}`} download aria-label={`دریافت ${file.label}`}>دریافت فایل</a></li>)}</ul>}
      {copyStatus && <span role="status">{copyStatus}</span>}
    </div>}
  </article>
}
