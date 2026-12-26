'use client'

import { useEffect, useState } from 'react'
import { giftReleaseLabel, type ReceivedGiftDetail, type ReceivedGiftView } from '@/modules/store/domain/digital-gift'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import { receivedDigitalGiftCopy } from '@/modules/store/domain/received-digital-gift-copy'
import delivery from './OrderLineDeliveries.module.css'

type Language = 'fa' | TranslationLocale

export default function ReceivedDigitalGifts({ locale = 'fa' }: { locale?: Language }) {
  const copy = receivedDigitalGiftCopy(locale)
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
      if (!controller.signal.aborted) setError(copy.error)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [attempt, before, copy.error])
  if (!error && !gifts.length && !next) return null
  return <section id="digital-gifts" aria-labelledby="digital-gifts-title" className={delivery.group} lang={languageTag(locale)} dir={directionOfLanguage(locale)}>
    <h2 id="digital-gifts-title">{copy.title}</h2>
    {error && <div className={delivery.feedback}><p role="alert">{error}</p><button type="button" onClick={() => { setError(''); setLoading(true); setAttempt(value => value + 1) }}>{copy.retry}</button></div>}
    {gifts.map(gift => <ReceivedGift key={gift.id} gift={gift} locale={locale} copy={copy} />)}
    {next && !error && <button className={delivery.reveal} type="button" disabled={loading} onClick={() => { setLoading(true); setBefore(next) }}>{copy.older}</button>}
  </section>
}

function ReceivedGift({ gift, locale, copy: labels }: { gift: ReceivedGiftView; locale: Language; copy: ReturnType<typeof receivedDigitalGiftCopy> }) {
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
      setError(locale === 'fa' && reason instanceof Error ? reason.message : labels.error)
    } finally {
      setBusy(false)
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopyStatus(locale === 'fa' ? 'کد کپی شد.' : labels.copied)
    } catch {
      setCopyStatus(locale === 'fa' ? 'کپی در دسترس نیست.' : labels.copyFailed)
    }
  }

  return <article className={delivery.line} aria-busy={busy}>
    <header className={delivery.head}>
      <div><h3 dir="auto">{gift.name}</h3>{gift.variant && <small dir="auto">{gift.variant}</small>}</div>
      <time dateTime={gift.releaseAt}>{giftReleaseLabel(gift.releaseAt, locale)}</time>
    </header>
    {gift.message && <p className={delivery.note} dir="auto">{gift.message}</p>}
    <button className={delivery.reveal} type="button" aria-expanded={!!detail} disabled={busy} onClick={() => void toggleGift()}>{detail ? labels.close : busy ? (locale === 'fa' ? 'در حال باز کردن…' : labels.loading) : labels.open}</button>
    {error && <p role="alert">{error}</p>}
    {detail && <div className={delivery.details}>
      {!!detail.codes.length && <ul className={delivery.rows} aria-label={labels.code}>{detail.codes.map(code => <li key={code}><b>{labels.code}</b><code dir="ltr">{code}</code><button type="button" onClick={() => void copy(code)}>{locale === 'fa' ? 'کپی کد' : labels.copy}</button></li>)}</ul>}
      {!!detail.files.length && <ul className={delivery.files} aria-label={locale === 'fa' ? 'فایل‌های هدیه' : labels.files}>{detail.files.map(file => <li key={file.id}><bdi>{file.label}</bdi><a href={`${endpoint}?file=${file.id}`} download aria-label={locale === 'fa' ? `دریافت ${file.label}` : labels.download + ' · ' + file.label}>{labels.download}</a></li>)}</ul>}
      {copyStatus && <span role="status">{copyStatus}</span>}
    </div>}
  </article>
}
