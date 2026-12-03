'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import { MAX_CONSOLIDATED_ORDERS, type ShipmentConsolidationCandidate, type ShipmentConsolidationView } from '@/modules/shipping/domain/consolidation'
import styles from './ShipmentConsolidationPanel.module.css'

const LABELS = {
  REQUESTED: 'در انتظار بررسی فروشگاه',
  WITHDRAWN: 'پس گرفته شد',
  REJECTED: 'رد شد',
  ISSUED: 'بارنامهٔ مشترک صادر شد',
}
const fa = (count: number) => count.toLocaleString('fa-IR')
type Data = { candidates: ShipmentConsolidationCandidate[]; requests: ShipmentConsolidationView[] }

export default function ShipmentConsolidationPanel({ orderId, base }: { orderId: number; base: '/dashboard/orders' | '/miniapp/orders' }) {
  const [data, setData] = useState<Data | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [refresh, setRefresh] = useState(0)
  const retry = useRef<{ ids: string; key: string } | null>(null)
  const endpoint = `/api/store/orders/${orderId}/shipment-consolidation`
  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('وضعیت ارسال مشترک دریافت نشد')
      const body = await response.json() as Data
      if (!controller.signal.aborted) setData(body)
    }).catch(() => {
      if (!controller.signal.aborted) setError('وضعیت ارسال مشترک دریافت نشد.')
    })
    return () => controller.abort()
  }, [endpoint, refresh])

  async function submit(command: Record<string, unknown>, confirmation: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'درخواست ذخیره نشد')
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
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط با فروشگاه برقرار نشد')
    } finally { setBusy(false) }
  }

  function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected.length || !consent) return
    const ids = [...selected].sort((a, b) => a - b).join(',')
    if (retry.current?.ids !== ids) retry.current = { ids, key: crypto.randomUUID() }
    void submit({ action: 'request', orderIds: selected, acknowledge: consent, requestKey: retry.current.key }, 'درخواست ارسال مشترک ثبت شد.')
  }

  if (!error && !data?.candidates.length && !data?.requests.length) return null
  return <section id="shipment-consolidation" className={styles.card} aria-labelledby="shipment-consolidation-title" aria-busy={busy}>
    <h2 id="shipment-consolidation-title">ارسال مشترک سفارش‌ها</h2>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error} <button type="button" className={styles.action} onClick={() => { setError(''); setRefresh(value => value + 1) }}>تازه‌سازی وضعیت</button></p>}
    {!!data?.requests.length && <ul className={styles.history}>
      {data.requests.map(row => <li key={row.id}>
        <strong>{LABELS[row.state]}</strong>
        <div className={styles.orders}>{row.orderIds.map(id => id === orderId
          ? <span key={id}>همین سفارش ({fa(id)})</span>
          : <Link key={id} href={`${base}/${id}`}>سفارش {fa(id)}</Link>)}</div>
        {row.state === 'REQUESTED' && <button type="button" className={styles.action} disabled={busy} onClick={() => void submit({ action: 'withdraw', id: row.id, version: row.version }, 'درخواست پس گرفته شد.')}>پس گرفتن درخواست</button>}
      </li>)}
    </ul>}
    {!!data?.candidates.length && <form className={styles.form} onSubmit={request}>
      <fieldset disabled={busy} className={styles.form}>
        <legend>سفارش‌های قابل ارسال با همین سفارش را انتخاب کنید</legend>
        {data.candidates.map(item => <label key={item.id} className={styles.choice}>
          <input type="checkbox" checked={selected.includes(item.id)} disabled={selected.length >= MAX_CONSOLIDATED_ORDERS - 1 && !selected.includes(item.id)} onChange={event => {
            setSelected(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))
          }} />
          <span><b>سفارش {fa(item.id)}</b><small>{item.productNames.join('، ')}</small></span>
        </label>)}
        <label className={styles.choice}><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
          <span>سفارش‌ها پس از آماده‌شدن همگی با یک بارنامه ارسال می‌شوند و هزینهٔ پرداخت‌شدهٔ هر سفارش پابرجاست.</span>
        </label>
      </fieldset>
      <button type="submit" className={styles.primary} disabled={busy || !selected.length || !consent}>درخواست ارسال مشترک</button>
    </form>}
  </section>
}
