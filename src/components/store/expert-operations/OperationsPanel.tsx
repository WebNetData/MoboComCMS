'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import s from './expert-operations.module.css'
import { minorToNumber } from '@/shared/money'
import { money } from '@/modules/checkout/ui/client'

type Step = { key: string; label: string; skill: string; index: number; state: 'DONE' | 'CURRENT' | 'WAITING' }
type Work = { orderId: number; version: number; status: 'ACTIVE' | 'HELD' | 'READY_TO_DELIVER' | 'COMPLETED'; steps: Step[]; stepIndex: number; currentStep: Step | null; holdReason: string; holdUntil: string | null; heldAt: string | null; updatedAt: string }
type Candidate = { userId: number; name: string; role?: string; workload: number; capacity: number }
type Express = { deadline: string; status: 'WAITING' | 'STARTED' | 'COMPENSATED'; currency: string; surchargeMinor: string }
type Snapshot = { assigneeId: number | null; work: Work | null; candidates: Candidate[]; manager: boolean; express?: Express | null }
const localHour = () => { const date = new Date(Date.now() + 60 * 60_000); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }
const endpoint = (id: number) => `/api/admin/store/orders/${id}/operations`
const presence: Record<Work['status'], string> = { ACTIVE: 'در حال انجام', HELD: 'متوقف تا پیگیری', READY_TO_DELIVER: 'آمادهٔ تحویل', COMPLETED: 'تکمیل‌شده' }

function ExpressStatus({ value }: { value: Express }) {
  const labels = { WAITING: 'در انتظار شروع کار', STARTED: 'کار در مهلت شروع شد', COMPENSATED: 'هزینهٔ سرویس فوری به کیف پول برگشت' }
  return <section className={s.customerStatus} aria-label="وضعیت سرویس فوری">
    <b>سرویس فوری</b><span>{labels[value.status]}</span>
    <time dateTime={value.deadline}>مهلت شروع {new Date(value.deadline).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium', timeStyle: 'short' })}</time>
    <span>{money(minorToNumber(BigInt(value.surchargeMinor), value.currency), value.currency, 'fa-IR')}</span>
  </section>
}

async function call<T>(url: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const response = await fetch(url, { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'ارتباط با روند سفارش برقرار نشد.')
  return result as T
}

export default function OperationsPanel({ orderId, onChanged, revision = 0, writable = true }: { orderId: number; onChanged?: () => void; revision?: number; writable?: boolean }) {
  const [data, setData] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [targetExpertId, setTargetExpertId] = useState('')
  const [reason, setReason] = useState('')
  const [holdUntil, setHoldUntil] = useState('')
  const [holdOpen, setHoldOpen] = useState(false)
  const [summary, setSummary] = useState('')
  const url = endpoint(orderId)
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setData(await call<Snapshot>(url, 'GET')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'دریافت روند سفارش ممکن نشد.') }
    finally { setLoading(false) }
  }, [url])
  useEffect(() => { void load() }, [load, revision])

  async function act(action: 'initialize' | 'advance' | 'hold' | 'resume', extra: Record<string, unknown> = {}) {
    setBusy(true); setError(''); setNotice('')
    try {
      await call<{ work: Work }>(url, 'POST', { action, ...(data?.work ? { version: data.work.version } : {}), ...(action === 'advance' ? { summary } : {}), ...extra })
      await load()
      setSummary(''); onChanged?.()
      setHoldOpen(false); setReason(''); setNotice(action === 'advance' ? 'مرحلهٔ سفارش به‌روزرسانی شد.' : action === 'hold' ? 'زمان پیگیری ثبت شد.' : action === 'resume' ? 'رسیدگی از سر گرفته شد.' : 'روند کار آغاز شد.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ثبت تغییر ممکن نشد.') }
    finally { setBusy(false) }
  }

  async function autoAssign() {
    setBusy(true); setError(''); setNotice('')
    try { await call<{ assigneeId: number }>('/api/admin/store/expert-operations', 'POST', { action: 'auto-assign', orderId }); await load(); onChanged?.(); setNotice('سفارش به کارشناس واجد شرایط سپرده شد.') }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'واگذاری خودکار انجام نشد.') }
    finally { setBusy(false) }
  }

  function hold(event: FormEvent) {
    event.preventDefault()
    if (!reason.trim() || !holdUntil) return
    void act('hold', { reason: reason.trim(), holdUntil: new Date(holdUntil).toISOString() })
  }

  const work = data?.work
  const nextStepIndex = work ? work.stepIndex + 1 : 0
  const needsHandoff = !!work && nextStepIndex < work.steps.length
  return <section className={`sa-card ${s.panel}`} aria-labelledby={`expert-operations-${orderId}`} aria-busy={loading || busy}>
    <header className="sa-card-head"><div><h2 id={`expert-operations-${orderId}`}>روند و پیگیری کار</h2><small>مراحل کار و زمان بازگشت به سفارش</small></div>{work && <span className="sa-tag">{presence[work.status]}</span>}</header>
    {error && <p className="sa-notice is-error" role="alert">{error}</p>}{notice && <p className="sa-notice is-ok" role="status">{notice}</p>}
    {data?.express && <ExpressStatus value={data.express} />}
    {loading && !data && <p role="status">در حال دریافت روند…</p>}
    {data && !writable && <p className="sa-notice" role="note">ثبت و ادامهٔ مراحل با کارشناس فعلی سفارش است. مدیر می‌تواند از بخش واگذاری یا بررسی درخواست، مسئول سفارش را تغییر دهد.</p>}
    {writable && data && !work && <div className={s.empty}><p>برای محصول این سفارش روند کاری تعریف شده است. با آغاز کار، مرحله‌ها و زمان پیگیری ثبت می‌شوند.</p>{data.assigneeId ? <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void act('initialize')}>{busy ? 'در حال آغاز…' : 'آغاز روند کار'}</button> : <><p>برای شروع، ابتدا سفارش را به کارشناس واجد شرایط بسپارید.</p><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void autoAssign()}>واگذاری خودکار</button></>}</div>}
    {work && <>
      {work.steps.length > 0 && <ol className={s.steps} aria-label="مراحل سفارش">{work.steps.map(step => <li key={step.key} data-state={step.state}><span aria-hidden="true">{step.state === 'DONE' ? '✓' : step.index + 1}</span><div><b>{step.label}</b><small>مهارت: {step.skill}</small></div></li>)}</ol>}
      {work.status === 'HELD' && <div className={s.holdInfo}><b>پیگیری زمان‌دار</b><p>{work.holdReason}</p>{work.holdUntil && <time dateTime={work.holdUntil}>یادآوری: {new Date(work.holdUntil).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}</time>}</div>}
      {work.status === 'READY_TO_DELIVER' && <p className={s.ready} role="status">همهٔ مرحله‌ها کامل است. نتیجه را از بخش گفت‌وگو ثبت کنید تا سفارش تحویل شود.</p>}
      <div className={s.actions}>
        {writable && work.status === 'ACTIVE' && <button className="btn btn-primary" type="button" disabled={busy || needsHandoff && !data.candidates.length} onClick={() => void act('advance', needsHandoff ? { targetExpertId: Number(targetExpertId || data.candidates[0]?.userId) } : {})}>تکمیل مرحلهٔ جاری</button>}
        {writable && work.status === 'HELD' && <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void act('resume')}>ادامهٔ رسیدگی</button>}
        {writable && work.status === 'ACTIVE' && !holdOpen && <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => { setHoldUntil(localHour()); setHoldOpen(true) }}>ثبت زمان پیگیری</button>}
      </div>
      {writable && work.status === 'ACTIVE' && <div className={s.field}><label className={s.field}><span>یادداشت داخلی تحویل مرحله</span><textarea className="input" aria-describedby={`stage-summary-help-${orderId}`} maxLength={1500} value={summary} onChange={event => setSummary(event.target.value)} disabled={busy} rows={2} /></label><small id={`stage-summary-help-${orderId}`}>برای مدیر و کارشناس مرحله بعد؛ فقط توضیح غیرحساس بنویسید.</small></div>}
      {writable && work.status === 'ACTIVE' && needsHandoff && <label className={s.field}><span>کارشناس مرحلهٔ بعد · {work.steps[nextStepIndex]?.skill}</span><select className="input" value={targetExpertId} disabled={busy} onChange={event => setTargetExpertId(event.target.value)}><option value="">انتخاب کارشناس پیشنهادی</option>{data.candidates.map(item => <option key={item.userId} value={item.userId}>{item.name} · {item.workload.toLocaleString('fa-IR')} از {item.capacity.toLocaleString('fa-IR')} کار باز</option>)}</select></label>}
      {holdOpen && writable && work.status === 'ACTIVE' && <form className={s.holdForm} onSubmit={hold}><label className={s.field}><span>علت توقف و زمان پیگیری</span><textarea className="input" rows={2} maxLength={400} value={reason} onChange={event => setReason(event.target.value)} required disabled={busy} /></label><label className={s.field}><span>زمان بازبینی</span><JalaliDateInput aria-label="زمان بازبینی" withTime value={holdUntil} onChange={setHoldUntil} required disabled={busy} /></label><div className={s.actions}><button className="btn btn-primary" type="submit" disabled={busy || !reason.trim() || !holdUntil}>ثبت زمان پیگیری</button><button className="btn btn-ghost" type="button" disabled={busy} onClick={() => setHoldOpen(false)}>انصراف</button></div></form>}
    </>}
  </section>
}

type CustomerWork = { status: Work['status'] | null; stage: string | null; holdReason: string; holdUntil: string | null; express?: Express | null }
export function BuyerOperationsStatus({ orderId }: { orderId: number }) {
  const [work, setWork] = useState<CustomerWork | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    void fetch(`/api/store/orders/${orderId}/operations`, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (response.status === 404) return null
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error || 'روند سفارش دریافت نشد.')
      return body as CustomerWork
    }).then(value => { if (!controller.signal.aborted) setWork(value) }).catch(() => undefined)
    return () => controller.abort()
  }, [orderId])
  if (!work) return null
  return <>{work.express && <ExpressStatus value={work.express} />}{work.status && <section className={s.customerStatus} aria-label="وضعیت روند سفارش"><b>{presence[work.status]}</b>{work.stage && <span>مرحلهٔ فعلی: {work.stage}</span>}{work.status === 'HELD' && <><p>{work.holdReason}</p>{work.holdUntil && <time dateTime={work.holdUntil}>پیگیری تا {new Date(work.holdUntil).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}</time>}</>}</section>}</>
}
