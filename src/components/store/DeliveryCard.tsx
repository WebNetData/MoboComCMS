'use client'

import { useEffect, useRef, useState } from 'react'
import { placeOf, type DeliveryItem } from '@/modules/store/domain/delivery-details'
import { CARD_PRESETS, presetOf, type DeliveryCardData } from '@/modules/store/domain/card-designs'
import { expertServiceCopy, type ServiceLocale } from '@/modules/store/domain/expert-service-copy'
import { orderLineDeliveryCopy } from '@/modules/store/domain/order-line-delivery-copy'
import { inputAmendmentCopy } from '@/modules/store/domain/input-amendment-copy'
import { deliveryRows } from './delivery-rows'
import CardFace from '@/components/store/card/CardFace'
import { drawCard, saveBlob } from '@/components/store/card/drawCard'

function revealLabel(locale: ServiceLocale, shown: boolean, scratch: boolean) {
  const labels = orderLineDeliveryCopy(locale)
  if (shown) return locale === 'fa' ? 'پنهان کردن رمز و کد' : labels.hide
  if (scratch) return expertServiceCopy(locale).withoutScratch
  return locale === 'fa' ? 'نمایش رمز و کد' : labels.reveal
}

function isRevealed(items: DeliveryItem[], revealed: DeliveryItem[] | null) {
  return revealed?.length === items.length && items.every((item, index) => {
    const old = revealed[index]
    return item.value === old.value && item.label === old.label && item.secret === old.secret && placeOf(item) === placeOf(old)
  })
}

function usePhotoUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) { setUrl(null); return }
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return file ? url : null
}

/**
 * What a specialist delivered, as a card (owner 2026-11-12: «like an Apple ID card», gift cards with their own look).
 * The product's design first; the buyer may pick another face or a photo of their own (it stays in their browser).
 * Rows placed beside the card (security questions) sit next to it. Saves as an image, or the whole delivery as text.
 */
export default function DeliveryCard({ orderId, items, card, text, locale = 'fa' }: { locale?: ServiceLocale; orderId: number; items: DeliveryItem[]; card: DeliveryCardData; text: string }) {
  const ui = expertServiceCopy(locale)
  const labels = orderLineDeliveryCopy(locale)
  const aside = items.filter((item) => placeOf(item) === 'aside'), onCard = items.filter((item) => placeOf(item) !== 'aside')
  const [face, setFace] = useState<string>('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const photo = usePhotoUrl(photoFile)
  const [revealed, setRevealed] = useState<DeliveryItem[] | null>(null)
  const shown = isRevealed(items, revealed)
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const hasSecret = items.some((item) => item.secret)

  const flash = (what: string) => { setDone(what); setTimeout(() => setDone((current) => current === what ? '' : current), 1600) }
  const copy = async (value: string, what: string) => { try { await navigator.clipboard.writeText(value); flash(what) } catch { /* clipboard blocked: the value is on screen */ } }
  async function image() {
    const face = stage.current?.querySelector<HTMLElement>('[data-card-face]')
    if (!face) return
    setBusy(true)
    try { saveBlob(await drawCard(face), `order-${orderId}-card.png`); flash('image') } catch { flash('image-failed') } finally { setBusy(false) }
  }

  return <div className="sx-dcard-wrap">
    <div className="sx-dcard-stage" ref={stage}>
      <div className="sx-dcard-main">
        <CardFace key={shown ? 'open' : 'masked'} locale={locale} design={card.design} brand={card.brand} product={card.product} items={onCard} shown={shown} face={face || undefined} photo={photo} copied={done} onCopy={(item, key) => void copy(item.value, key)} onReveal={() => undefined} />
        {hasSecret && <button type="button" className="sx-dcard-eye" aria-pressed={shown} onClick={() => setRevealed(shown ? null : items)}>{revealLabel(locale, shown, card.design.reveal === 'scratch')}</button>}
      </div>
      {aside.length > 0 && <dl className="sx-dcard-aside">{deliveryRows(aside).map(({ row: item, key }) => <div key={key}>
        <dt><bdi>{item.label}</bdi></dt>
        <dd><button type="button" dir="ltr" aria-label={`${locale === 'fa' ? 'کپی پاسخ' : labels.copy} ${item.label}`} onClick={() => void copy(item.value, key)}>{item.secret && !shown ? '••••••••' : item.value}</button>{done === key && <span className="sx-dcard-copied" role="status">{labels.copied}</span>}</dd>
      </div>)}</dl>}
    </div>

    <div className="sx-dcard-tools">
      <FacePicker locale={locale} card={card} photo={photo} face={face} setPhotoFile={setPhotoFile} setFace={setFace} />
      <small className="sx-dcard-private">{ui.privacy}</small>
      <div className="sx-dcard-actions">
        <button type="button" onClick={() => void copy(text, 'text')}>{done === 'text' ? labels.copied : ui.copyText}</button>
        <button type="button" onClick={() => { saveBlob(new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' }), `order-${orderId}.txt`); flash('file') }}>{done === 'file' ? ui.saved : ui.textFile}</button>
        <button type="button" className="is-primary" disabled={busy} onClick={() => void image()}>{busy ? (locale === 'fa' ? 'در حال ساخت…' : inputAmendmentCopy(locale).saving) : done === 'image' ? ui.saved : done === 'image-failed' ? ui.imageFailed : ui.saveImage}</button>
      </div>
    </div>
  </div>
}

function FacePicker({ locale, card, photo, face, setPhotoFile, setFace }: {
  locale: ServiceLocale
  card: DeliveryCardData
  photo: string | null
  face: string
  setPhotoFile: (value: File | null) => void
  setFace: (value: string) => void
}) {
  const ui = expertServiceCopy(locale)
  const own = presetOf(card.design.preset)
  return <div className="sx-dcard-faces" role="radiogroup" aria-label={ui.design}>
    <button type="button" role="radio" aria-checked={!photo && !face} className="sx-dcard-face is-own" title={locale === 'fa' ? `طرح محصول: ${own.label}` : ui.original} aria-label={locale === 'fa' ? `طرح محصول: ${own.label}` : ui.original} style={{ background: own.bg === 'site' ? undefined : own.bg }} onClick={() => { setPhotoFile(null); setFace('') }}><span>{ui.original}</span></button>
    {CARD_PRESETS.filter((preset) => preset.id !== card.design.preset).map((preset) => <button key={preset.id} type="button" role="radio" aria-checked={!photo && face === preset.id} aria-label={preset.label} title={preset.label} className="sx-dcard-face" style={{ background: preset.bg === 'site' ? undefined : preset.bg }} data-site={preset.bg === 'site' ? '1' : undefined} onClick={() => { setPhotoFile(null); setFace(preset.id) }} />)}
    <label className={`sx-dcard-photo${photo ? ' is-on' : ''}`}>
      <input type="file" accept="image/*" aria-label={locale === 'fa' ? 'تصویر زمینهٔ دلخواه' : ui.photo} onChange={(event) => { const file = event.target.files?.[0]; if (file) setPhotoFile(file); event.target.value = '' }} />
      {ui.photo}
    </label>
  </div>
}
