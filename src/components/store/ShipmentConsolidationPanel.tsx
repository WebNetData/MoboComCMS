'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { directionOfLanguage } from '@/i18n/language-direction'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { MAX_CONSOLIDATED_ORDERS, type ShipmentConsolidationCandidate, type ShipmentConsolidationView } from '@/modules/shipping/domain/consolidation'
import { consolidationCopy } from '@/modules/shipping/domain/consolidation-copy'
import styles from './ShipmentConsolidationPanel.module.css'

const STATUS_COPY = { REQUESTED: 'pending', WITHDRAWN: 'withdrawn', REJECTED: 'rejected', ISSUED: 'issued' } as const
type Data = { candidates: ShipmentConsolidationCandidate[]; requests: ShipmentConsolidationView[] }

export default function ShipmentConsolidationPanel({ orderId, base, locale = 'fa' }: {
  orderId: number; base: '/dashboard/orders' | '/miniapp/orders'; locale?: 'fa' | TranslationLocale
}) {
  const copy = consolidationCopy(locale)
  const numberLanguage = locale === 'fa' ? 'fa-IR' : locale
  const productList = new Intl.ListFormat(numberLanguage)
  const labelOrder = (template: string, id: number) => template.replace('{id}', id.toLocaleString(numberLanguage))
  const [data, setData] = useState<Data | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ key: 'loadError' | 'submitError'; original?: string } | null>(null)
  const [status, setStatus] = useState<'requestRecorded' | 'requestWithdrawn' | null>(null)
  const [refresh, setRefresh] = useState(0)
  const retry = useRef<{ ids: string; key: string } | null>(null)
  const endpoint = `/api/store/orders/${orderId}/shipment-consolidation`
  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Combined shipment status unavailable')
      const body = await response.json() as Data
      if (!controller.signal.aborted) setData(body)
    }).catch(() => {
      if (!controller.signal.aborted) setError({ key: 'loadError' })
    })
    return () => controller.abort()
  }, [endpoint, refresh])

  async function submit(command: Record<string, unknown>, confirmation: 'requestRecorded' | 'requestWithdrawn') {
    if (busy) return
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) })
      const body = await response.json()
      if (!response.ok) {
        setError({ key: 'submitError', original: typeof body.error === 'string' ? body.error : undefined })
        return
      }
      const request: ShipmentConsolidationView = body.request
      setData(previous => previous && ({
        candidates: request.state === 'REQUESTED' ? [] : previous.candidates,
        requests: [request, ...previous.requests.filter(row => row.id !== request.id)],
      }))
      retry.current = null
      setConsent(false)
      setSelected([])
      setStatus(confirmation)
      setRefresh(value => value + 1)
    } catch {
      setError({ key: 'submitError' })
    } finally { setBusy(false) }
  }

  function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected.length || !consent) return
    const ids = [...selected].sort((a, b) => a - b).join(',')
    if (retry.current?.ids !== ids) retry.current = { ids, key: crypto.randomUUID() }
    void submit({ action: 'request', orderIds: selected, acknowledge: consent, requestKey: retry.current.key }, 'requestRecorded')
  }

  if (!error && !data?.candidates.length && !data?.requests.length) return null
  return <section id="shipment-consolidation" className={styles.card} aria-labelledby="shipment-consolidation-title" aria-busy={busy} lang={locale} dir={directionOfLanguage(locale)}>
    <h2 id="shipment-consolidation-title">{copy.title}</h2>
    {status && <p role="status">{copy[status]}</p>}
    {error && <p role="alert">{locale === 'fa' && error.original ? error.original : copy[error.key]} <button type="button" className={styles.action} onClick={() => { setError(null); setRefresh(value => value + 1) }}>{copy.refresh}</button></p>}
    {!!data?.requests.length && <ul className={styles.history}>
      {data.requests.map(row => <li key={row.id}>
        <strong>{copy[STATUS_COPY[row.state]]}</strong>
        <div className={styles.orders}>{row.orderIds.map(id => id === orderId
          ? <span key={id}>{labelOrder(copy.currentOrder, id)}</span>
          : <Link key={id} href={storeCheckoutLanguagePath(`${base}/${id}`, locale)}>{labelOrder(copy.order, id)}</Link>)}</div>
        {row.state === 'REQUESTED' && <button type="button" className={styles.action} disabled={busy} onClick={() => void submit({ action: 'withdraw', id: row.id, version: row.version }, 'requestWithdrawn')}>{copy.withdraw}</button>}
      </li>)}
    </ul>}
    {!!data?.candidates.length && <form className={styles.form} onSubmit={request}>
      <fieldset disabled={busy} className={styles.form}>
        <legend>{copy.chooseOrders}</legend>
        {data.candidates.map(item => <label key={item.id} className={styles.choice}>
          <input type="checkbox" checked={selected.includes(item.id)} disabled={selected.length >= MAX_CONSOLIDATED_ORDERS - 1 && !selected.includes(item.id)} onChange={event => {
            setSelected(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))
          }} />
          <span><b>{labelOrder(copy.order, item.id)}</b><small>{productList.formatToParts(item.productNames).map(({ type, value }, index) => type === 'element' ? <bdi key={index}>{value}</bdi> : value)}</small></span>
        </label>)}
        <label className={styles.choice}><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
          <span>{copy.consent}</span>
        </label>
      </fieldset>
      <button type="submit" className={styles.primary} disabled={busy || !selected.length || !consent}>{copy.submit}</button>
    </form>}
  </section>
}
