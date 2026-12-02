'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CustomerLineDelivery } from '@/modules/store/server/line-delivery'
import DeliveryDetailsEditor, { EMPTY_DELIVERY, type DeliveryDraft } from '@/components/admin/store/DeliveryDetailsEditor'
import styles from './OrderLineDeliveryPanel.module.css'

type AdminLine = Pick<CustomerLineDelivery, 'lineId' | 'line' | 'name' | 'variantName' | 'quantity' | 'mode' | 'status' | 'statusLabel' | 'version'> & { canComplete: boolean }
type ListResponse = { editable: boolean; lines: AdminLine[] }
const STATUS: Record<string, string> = { PENDING: 'در انتظار تحویل', PROCESSING: 'در حال آماده‌سازی', DELIVERED: 'تحویل شده', PARTIAL: 'بخشی تحویل شده', EXPIRED: 'اعتبار پایان یافته', RETURNED: 'برگشت‌خورده', UNAVAILABLE: 'در دسترس نیست' }

export default function OrderLineDeliveryPanel({ orderId, onChanged }: { orderId: number; onChanged?: () => void }) {
  const [data, setData] = useState<ListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState<DeliveryDraft>(EMPTY_DELIVERY)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const requestRef = useRef<{ fingerprint: string; key: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    fetch(`/api/admin/store/orders/${orderId}/lines`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error || 'فهرست تحویل بارگذاری نشد') }
        const body = await response.json().catch(() => null)
        if (controller.signal.aborted) return
        if (!Array.isArray(body?.lines)) throw new Error('فهرست تحویل بارگذاری نشد')
        setData({ editable: body.editable === true, lines: body.lines as AdminLine[] })
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [orderId, attempt])

  const begin = (line: AdminLine) => { setEditing(line.lineId); setDraft(EMPTY_DELIVERY); requestRef.current = null; setResult(null) }
  const cancel = () => { setEditing(null); setDraft(EMPTY_DELIVERY); requestRef.current = null }
  const save = useCallback(async (line: AdminLine) => {
    setBusy(true); setResult(null)
    try {
      const details = { items: draft.items.map(({ id: _id, ...item }) => item), note: draft.note }
      const fingerprint = JSON.stringify({ lineId: line.lineId, version: 0, details })
      if (!requestRef.current || requestRef.current.fingerprint !== fingerprint) requestRef.current = { fingerprint, key: crypto.randomUUID() }
      const response = await fetch(`/api/admin/store/orders/${orderId}/lines/${line.lineId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestKey: requestRef.current!.key, version: 0, details }),
      })
      if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error || 'تحویل ثبت نشد') }
      setResult({ tone: 'ok', text: `تحویل «${line.name}» ثبت شد و برای خریدار قابل مشاهده است.` })
      requestRef.current = null; setEditing(null); setDraft(EMPTY_DELIVERY); setAttempt(value => value + 1); onChanged?.()
    } catch (reason) { setResult({ tone: 'error', text: reason instanceof Error ? reason.message : 'ارتباط برقرار نشد' }) }
    finally { setBusy(false) }
  }, [draft, onChanged, orderId])

  if (loading && !data) return <section className={styles.panel} aria-busy="true"><h2>تحویل هر کالا</h2><p>در حال دریافت فهرست…</p></section>
  if (error && !data) return <section className={styles.panel}><h2>تحویل هر کالا</h2><p role="alert">{error}</p><button className="btn btn-ghost" type="button" onClick={() => setAttempt(value => value + 1)}>تلاش دوباره</button></section>
  const lines = (data?.lines || []).filter(line => line.mode !== 'PHYSICAL')
  if (!lines.length) return null
  return <section className={styles.panel} aria-labelledby="line-delivery-title">
    <header className={styles.head}><div><h2 id="line-delivery-title">تحویل هر کالای مجازی</h2><p>وضعیت و نتیجهٔ تحویل برای هر ردیف سفارش جداگانه ثبت می‌شود.</p></div><span className={styles.count}>{lines.length.toLocaleString('fa-IR')} ردیف</span></header>
    {result && <p className={`${styles.feedback} ${result.tone === 'error' ? styles.error : styles.success}`} role={result.tone === 'error' ? 'alert' : 'status'}>{result.text}</p>}
    {data?.editable === false && <p className={styles.feedback}>برای تغییر تحویل این سفارش دسترسی ندارید.</p>}
    <ul className={styles.list}>{lines.map(line => <li key={line.lineId}>
      <div className={styles.lineHead}><div><b>{line.name}</b>{line.variantName && <small>{line.variantName}</small>}<small>ردیف {line.line + 1} · تعداد {line.quantity}</small></div><span className={`${styles.state} ${line.status === 'DELIVERED' ? styles.done : ''}`}>{STATUS[line.status] || line.statusLabel}</span></div>
      {line.status === 'DELIVERED' && <p className={styles.immutable}>نتیجهٔ ثبت‌شده برای این کالا تغییرپذیر نیست.</p>}
      {line.canComplete && data?.editable && editing !== line.lineId && <button className="btn btn-ghost" type="button" onClick={() => begin(line)}>ثبت تحویل این کالا</button>}
      {editing === line.lineId && <div className={styles.form}>
        <DeliveryDetailsEditor orderId={orderId} lineId={line.lineId} value={draft} onChange={setDraft} title={`نتیجهٔ تحویل: ${line.name}`} hint="این اطلاعات فقط برای خریدار همین سفارش نمایش داده می‌شود." />
        <div className={styles.actions}><button className="btn btn-primary" type="button" disabled={busy} onClick={() => void save(line)}>{busy ? 'در حال ثبت…' : 'ثبت نهایی تحویل'}</button><button className="btn btn-ghost" type="button" disabled={busy} onClick={cancel}>انصراف</button></div>
      </div>}
      {!line.canComplete && line.status !== 'DELIVERED' && <p className={styles.immutable}>ثبت نتیجه برای این ردیف در حال حاضر در دسترس نیست.</p>}
    </li>)}</ul>
  </section>
}
