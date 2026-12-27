'use client'

import { expertServiceCopy, type ServiceLocale } from '@/modules/store/domain/expert-service-copy'
import { orderLineDeliveryCopy } from '@/modules/store/domain/order-line-delivery-copy'
import { productDownloadCopy } from '@/modules/store/domain/product-download-copy'

import { useState } from 'react'
import type { DeliveryFileView, DeliveryItem, DeliveryNotice } from '@/modules/store/domain/delivery-details'
import { deliveryRows } from './delivery-rows'
import DeliveryCard from '@/components/store/DeliveryCard'
import type { DeliveryCardData } from '@/modules/store/domain/card-designs'
import { formatBytes } from '@/components/media/api'

const MASK = '••••••••••'

/** One delivered value: copied on its own; a secret stays hidden until the buyer asks to see it. */
function Row({ item, locale }: { item: DeliveryItem; locale: ServiceLocale }) {
  const labels = orderLineDeliveryCopy(locale)
  const [revealed, setRevealed] = useState<DeliveryItem | null>(null)
  const shown = !item.secret || (revealed?.value === item.value && revealed.label === item.label)
  const [copied, setCopied] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(item.value); setCopied(true); setTimeout(() => setCopied(false), 1600) } catch { /* clipboard blocked: the value is on screen */ }
  }
  return <li className="sx-dlv-row">
    <span className="sx-dlv-label">{item.label}</span>
    <code className={`sx-dlv-value${shown ? '' : ' is-hidden'}`} dir="ltr" aria-live="polite">{shown ? item.value : MASK}</code>
    <span className="sx-dlv-actions">
      {item.secret && <button type="button" aria-pressed={shown} aria-label={`${shown ? labels.hideValue : labels.showValue} ${item.label}`} onClick={() => setRevealed(shown ? null : item)}>{shown ? labels.hideValue : labels.showValue}</button>}
      <button type="button" className={copied ? 'is-done' : undefined} aria-label={`${labels.copy} ${item.label}`} onClick={() => void copy()}>{copied ? labels.copied : labels.copy}</button>
    </span>
  </li>
}

/**
 * What the specialist delivered, on the buyer's order page (store/domain/delivery-details): the product's notices, then
 * the delivery as a card (when the product asks for one) or as rows, its files and the note.
 */
export default function DeliveredDetails({ orderId, locale = 'fa', items, note, files = [], notices = [], card = null, downloadBase = `/api/store/orders/${orderId}` }: { orderId: number; items: DeliveryItem[]; note: string; files?: DeliveryFileView[]; notices?: DeliveryNotice[]; card?: DeliveryCardData | null; downloadBase?: string; locale?: ServiceLocale }) {
  const labels = orderLineDeliveryCopy(locale)
  const copy = expertServiceCopy(locale)
  const download = productDownloadCopy(locale).download
  const [all, setAll] = useState(false)
  const lines = items.map((item) => `${item.label}: ${item.value}`).join('\n')
  async function copyAll() {
    try { await navigator.clipboard.writeText(lines); setAll(true); setTimeout(() => setAll(false), 1600) } catch { /* clipboard blocked */ }
  }
  const asCard = !!card && items.length > 0
  // The text file and «copy text» of the card: what was bought, every row, the note and the notices.
  const text = [card ? [card.product, card.brand.title].filter(Boolean).join(' — ') : '', lines, note, notices.map((notice) => `• ${notice.text}`).join('\n')].filter(Boolean).join('\n\n')
  return <>
    {notices.length > 0 && <ul className="sx-dlv-notices" aria-label={copy.important}>{deliveryRows(notices).map(({ row: notice, key }) => <li key={key} className={`is-${notice.tone}`}>{notice.text}</li>)}</ul>}
    {asCard && card && <DeliveryCard key={orderId} locale={locale} orderId={orderId} items={items} card={card} text={text} />}
    {!asCard && items.length > 0 && <ul className="sx-dlv-rows">{deliveryRows(items).map(({ row: item, key }) => <Row key={`${orderId}-${key}`} item={item} locale={locale} />)}</ul>}
    {files.length > 0 && <ul className="sx-dlv-files" aria-label={labels.files}>{files.map((file) => <li key={file.id}>
      <span className="sx-dlv-ext" aria-hidden="true">{(file.filename.split('.').pop() || '').slice(0, 4).toUpperCase() || 'FILE'}</span>
      <span className="sx-dlv-file"><b><bdi>{file.label}</bdi></b><small dir="ltr">{formatBytes(Number(file.sizeBytes))}</small></span>
      <a className="sx-dlv-get" href={`${downloadBase}/files/${file.id}`} download aria-label={`${download} ${file.label}`}>{download}</a>
    </li>)}</ul>}
    {note && <p className="sx-dlv-note">{note}</p>}
    {!asCard && items.length > 1 && <button type="button" className={`sx-dlv-all${all ? ' is-done' : ''}`} onClick={() => void copyAll()}>{all ? copy.allCopied : copy.copyAll}</button>}
  </>
}
