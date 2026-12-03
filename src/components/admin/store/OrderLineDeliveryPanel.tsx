'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CustomerLineDelivery } from '@/modules/store/server/line-delivery'
import type { LinePrerequisiteView } from '@/modules/store/domain/line-prerequisite'
import LinePrerequisiteEditor from './LinePrerequisiteEditor'
import DeliveryDetailsEditor, { EMPTY_DELIVERY, draftFromItems, type DeliveryDraft } from '@/components/admin/store/DeliveryDetailsEditor'
import styles from './OrderLineDeliveryPanel.module.css'
import { DELIVERY_CORRECTION_REASONS, type DeliveryCorrectionReason } from '@/modules/store/domain/delivery-revisions'

type AdminLine = Pick<CustomerLineDelivery, 'accountLabel' | 'alternative' | 'lineId' | 'line' | 'name' | 'variantName' | 'quantity' | 'mode' | 'status' | 'statusLabel' | 'version'> & { canComplete: boolean; canRevise: boolean }
type ListResponse = { editable: boolean; lines: AdminLine[]; prerequisites: LinePrerequisiteView[] }
const STATUS: Record<string, string> = { PENDING: 'در انتظار تحویل', PROCESSING: 'در حال آماده‌سازی', DELIVERED: 'تحویل شده', PARTIAL: 'بخشی تحویل شده', EXPIRED: 'اعتبار پایان یافته', RETURNED: 'برگشت‌خورده', UNAVAILABLE: 'در دسترس نیست' }

export default function OrderLineDeliveryPanel({ orderId, workRevision, onChanged }: { orderId: number; workRevision?: number; onChanged?: () => void }) {
  const [data, setData] = useState<ListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState<DeliveryDraft>(EMPTY_DELIVERY)
  const [busy, setBusy] = useState(false)
  const [filesBusy, setFilesBusy] = useState(false)
  const [reason, setReason] = useState<DeliveryCorrectionReason>('INCORRECT_VALUE')
  const [keepPreviousFiles, setKeepPreviousFiles] = useState(true)
  const [confirmedAlternativeId, setConfirmedAlternativeId] = useState<number | null>(null)
  const inFlight = useRef(false)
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
        setData({ editable: body.editable === true, lines: body.lines as AdminLine[], prerequisites: Array.isArray(body.prerequisites) ? body.prerequisites : [] })
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [orderId, attempt, workRevision])

  const begin = (line: AdminLine) => { setReason('INCORRECT_VALUE'); setKeepPreviousFiles(true); setFilesBusy(false); setEditing(line.lineId); setDraft(EMPTY_DELIVERY); setConfirmedAlternativeId(null); requestRef.current = null; setResult(null) }
  const cancel = () => { setEditing(null); setDraft(EMPTY_DELIVERY); requestRef.current = null }
  const save = useCallback(async (line: AdminLine) => {
    const correcting = line.version > 0
    if (inFlight.current || filesBusy || (!correcting && line.alternative && confirmedAlternativeId !== line.alternative.id)) return
    inFlight.current = true
    setBusy(true); setResult(null)
    try {
      const details = { items: draft.items.map(({ id: _id, ...item }) => item), note: draft.note }
      const payload = {
        version: correcting ? line.version : 0, details,
        ...(correcting ? { reason, keepPreviousFiles } : line.alternative ? { alternativeId: line.alternative.id } : {}),
      }
      const fingerprint = JSON.stringify({ lineId: line.lineId, ...payload })
      if (!requestRef.current || requestRef.current.fingerprint !== fingerprint) requestRef.current = { fingerprint, key: crypto.randomUUID() }
      const response = await fetch(`/api/admin/store/orders/${orderId}/lines/${line.lineId}`, {
        method: correcting ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestKey: requestRef.current!.key, ...payload }),
      })
      if (!response.ok) { const body = await response.json().catch(() => null); if (response.status === 409) { setEditing(null); setAttempt(value => value + 1) }; throw new Error(body?.error || 'تحویل ثبت نشد') }
      setResult({ tone: 'ok', text: `${correcting ? 'اصلاحیهٔ تحویل' : 'تحویل'} «${line.alternative?.title || line.name}» ثبت شد و برای خریدار قابل مشاهده است.` })
      requestRef.current = null; setEditing(null); setDraft(EMPTY_DELIVERY); setAttempt(value => value + 1); onChanged?.()
    } catch (reason) { setResult({ tone: 'error', text: reason instanceof Error ? reason.message : 'ارتباط برقرار نشد' }) }
    finally { inFlight.current = false; setBusy(false) }
  }, [confirmedAlternativeId, draft, filesBusy, reason, keepPreviousFiles, onChanged, orderId])

  async function loadCurrent(line: AdminLine) {
    if (busy || filesBusy) return
    setBusy(true); setResult(null)
    try {
      const response = await fetch(`/api/admin/store/orders/${orderId}/lines/${line.lineId}`, { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.line || body.line.version !== line.version) throw Error(body?.error || 'نسخهٔ تحویل تغییر کرده است؛ فهرست را تازه کنید')
      setDraft(draftFromItems(body.line.details?.items || [], body.line.details?.note || ''))
    } catch (error) { setResult({ tone: 'error', text: error instanceof Error ? error.message : 'دریافت انجام نشد' }) }
    finally { setBusy(false) }
  }

  if (loading && !data) return <section className={styles.panel} aria-busy="true"><h2>تحویل هر کالا</h2><p>در حال دریافت فهرست…</p></section>
  if (error && !data) return <section className={styles.panel}><h2>تحویل هر کالا</h2><p role="alert">{error}</p><button className="btn btn-ghost" type="button" onClick={() => setAttempt(value => value + 1)}>تلاش دوباره</button></section>
  const lines = (data?.lines || []).filter(line => line.mode !== 'PHYSICAL')
  if (!lines.length) return null
  return <section className={styles.panel} aria-labelledby="line-delivery-title">
    <header className={styles.head}><div><h2 id="line-delivery-title">تحویل هر کالای مجازی</h2><p>وضعیت و نتیجهٔ تحویل برای هر ردیف سفارش جداگانه ثبت می‌شود.</p></div><span className={styles.count}>{lines.length.toLocaleString('fa-IR')} ردیف</span></header>
    {result && <p className={`${styles.feedback} ${result.tone === 'error' ? styles.error : styles.success}`} role={result.tone === 'error' ? 'alert' : 'status'}>{result.text}</p>}
    {data?.editable === false && <p className={styles.feedback}>برای تغییر تحویل این سفارش دسترسی ندارید.</p>}
    <ul className={styles.list}>{lines.map(line => {
      const gate = data?.prerequisites.find(item => item.lineId === line.lineId)
      const alternative = line.version === 0 ? line.alternative : null
      return <li key={line.lineId}>
      <div className={styles.lineHead}><div><b>{line.name}</b>{line.accountLabel && <small>{line.accountLabel}</small>}{line.variantName && <small>{line.variantName}</small>}<small>ردیف {line.line + 1} · تعداد {line.quantity}</small></div><span className={`${styles.state} ${line.status === 'DELIVERED' ? styles.done : ''}`}>{STATUS[line.status] || line.statusLabel}</span></div>
      {line.alternative && <p className={styles.immutable}>جایگزین انتخاب‌شدهٔ خریدار <b>{line.alternative.title}</b></p>}
      {line.status === 'DELIVERED' && <p className={styles.immutable}>نسخهٔ نخست محفوظ است؛ اصلاحیه به‌صورت نسخهٔ جداگانه ثبت می‌شود. نسخهٔ فعلی: {line.version.toLocaleString('fa-IR')}</p>}
      {gate && (gate.editable || gate.stepKey || gate.dependsOn) && <LinePrerequisiteEditor key={gate.version} orderId={orderId} gate={gate} onChanged={() => setAttempt(value => value + 1)} />}
      {line.canComplete && data?.editable && editing !== line.lineId && <button className="btn btn-ghost" type="button" disabled={!!gate?.blocked} onClick={() => begin(line)}>ثبت تحویل این کالا</button>}
      {line.canRevise && data?.editable && editing !== line.lineId && <button className="btn btn-ghost" type="button" disabled={busy || filesBusy} onClick={() => begin(line)}>ثبت اصلاحیهٔ تحویل</button>}
      {editing === line.lineId && <div className={styles.form}>
        {alternative && <label><input type="checkbox" checked={confirmedAlternativeId === alternative.id} onChange={event => setConfirmedAlternativeId(event.target.checked ? alternative.id : null)} disabled={busy || filesBusy} />این نتیجه برای «{alternative.title}» است</label>}
        {line.version > 0 && <><p className={styles.immutable}>این نسخه جایگزین جزئیات فعلی می‌شود؛ سابقهٔ نسخه‌های پیشین باقی می‌ماند و تأیید مشتری لازم نیست. اعتبار خرید تمدید نمی‌شود.</p><label>دلیل اصلاحیه<select value={reason} onChange={event => setReason(event.target.value as DeliveryCorrectionReason)} disabled={busy || filesBusy}>{Object.entries(DELIVERY_CORRECTION_REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label><input type="checkbox" checked={keepPreviousFiles} onChange={event => setKeepPreviousFiles(event.target.checked)} disabled={busy || filesBusy} />فایل‌های نسخهٔ قبل در نسخهٔ تازه هم باقی بمانند</label><button className="btn btn-ghost" type="button" disabled={busy || filesBusy} onClick={() => void loadCurrent(line)}>بارگذاری جزئیات نسخهٔ فعلی برای اصلاح</button></>}
        <DeliveryDetailsEditor key={`${line.lineId}:${line.version}`} orderId={orderId} lineId={line.lineId} deliveryVersion={line.version > 0 ? line.version + 1 : undefined} onFilesBusy={setFilesBusy} value={draft} onChange={setDraft} title={`نتیجهٔ تحویل: ${line.alternative?.title || line.name}${line.accountLabel ? ` · ${line.accountLabel}` : ''}`} hint="این اطلاعات فقط برای خریدار همین سفارش نمایش داده می‌شود؛ رمز یا اطلاعات ورود را در دلیل اصلاحیه ننویسید." />
        <div className={styles.actions}><button className="btn btn-primary" type="button" disabled={busy || filesBusy || (!!alternative && confirmedAlternativeId !== alternative.id)} onClick={() => void save(line)}>{busy ? 'در حال ثبت…' : line.version > 0 ? 'ثبت نهایی اصلاحیه' : 'ثبت نهایی تحویل'}</button><button className="btn btn-ghost" type="button" disabled={busy || filesBusy} onClick={cancel}>انصراف</button></div>
      </div>}
      {!line.canComplete && line.status !== 'DELIVERED' && <p className={styles.immutable}>ثبت نتیجه برای این ردیف در حال حاضر در دسترس نیست.</p>}
    </li>})}</ul>
  </section>
}
