'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import { StoreIcon } from '@/components/store/StoreIcons'
import { reasonsForGoods } from '@/modules/store/domain/returns'
import { Money } from '@/components/store/Storefront'
import Link from '@/components/AppLink'

type Reason = { key: string; label: string; photos: boolean }
type Line = { line: number; name: string; variantName: string; image: string; kind: string; quantity: number; returnable: number; code: boolean; off: string; unitRefund: number }
type Request = {
  refundMethod?: string; id: number; number: string; kind: 'CANCEL' | 'RETURN'; kindLabel: string; status: string; statusLabel: string; reasonLabel: string; description: string
  photos: string[]; lines: { line: number; quantity: number; name: string }[]; requested: number; refund: number; currency: string; adminNote: string; createdAt: string | Date
  resolution?: 'REFUND' | 'EXCHANGE'; inspectionStatus?: string; replacement?: { id: number; status: string } | null
}
type Info = {
  eligibility: { cancel: boolean; return: boolean; reason: string; returnUntil: string | Date | null }
  policy: string; windowDays: number; requirePhotos: boolean; autoRefundCancel: boolean
  reasons: { CANCEL: Reason[]; RETURN: Reason[] }; cancelRefund: number; currency: string; lines: Line[]; requests: Request[]
}

const TONE: Record<string, string> = { REQUESTED: 'is-warn', APPROVED: 'is-info', REFUNDED: 'is-ok', REJECTED: 'is-bad', WITHDRAWN: '' }
const fa = (value: number) => value.toLocaleString('fa-IR')
const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tehran' })
const persian = (value: string | Date) => dateFormat.format(new Date(value))

/** Cancel (before shipping) or return (after delivery) from the order page, with the request history. */
export default function ReturnPanel({ orderId, initial = null, base = '/dashboard/orders' }: { orderId: number; initial?: Info | null; base?: '/dashboard/orders' | '/miniapp/orders' }) {
  const router = useRouter()
  const [info, setInfo] = useState<Info | null>(initial)
  const [mode, setMode] = useState<'' | 'CANCEL' | 'RETURN'>('')
  const [resolution, setResolution] = useState<'REFUND' | 'EXCHANGE'>('REFUND')
  const [reason, setReason] = useState('')
  const [description, setDescription] = useState('')
  const [chosen, setChosen] = useState<Record<number, number>>({})
  const [photos, setPhotos] = useState<File[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/store/orders/${orderId}/returns`, { cache: 'no-store', signal })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.eligibility || !Array.isArray(data?.lines) || !Array.isArray(data?.requests)) throw Error('اطلاعات لغو و مرجوعی دریافت نشد؛ دوباره تلاش کنید.')
      if (!signal?.aborted) { setInfo(data); setLoadError('') }
    } catch { if (!signal?.aborted) setLoadError('اطلاعات لغو و مرجوعی دریافت نشد؛ دوباره تلاش کنید.') }
    finally { if (!signal?.aborted) setLoading(false) }
  }, [orderId])
  useEffect(() => {
    if (initial) { setInfo(initial); return }
    const controller = new AbortController()
    setInfo(null)
    void load(controller.signal)
    return () => controller.abort()
  }, [initial, load])
  const [previews, setPreviews] = useState<string[]>([])
  useEffect(() => { const urls = photos.map(file => URL.createObjectURL(file)); setPreviews(urls); return () => urls.forEach(url => URL.revokeObjectURL(url)) }, [photos])

  if (!info) return <section className="sx-my-card rp" aria-label="لغو و مرجوعی">{loadError ? <><p role="alert">{loadError}</p><button type="button" className="sx-btn" disabled={loading} onClick={() => void load()}>دریافت دوباره</button></> : <p role="status">در حال دریافت اطلاعات لغو و مرجوعی…</p>}</section>
  const selectedLines = info.lines.filter(line => (chosen[line.line] || 0) > 0)
  const exchangeAvailable = mode === 'RETURN' && selectedLines.length > 0 && selectedLines.every(line => line.kind === 'PHYSICAL')
  const allowedReasons = new Set(reasonsForGoods('RETURN', { physical: selectedLines.some(line => line.kind === 'PHYSICAL' && !line.code), codes: selectedLines.some(line => line.code) }).map(item => item.key as string))
  const reasons = mode ? info.reasons[mode].filter(item => mode !== 'RETURN' || allowedReasons.has(item.key)) : []
  const selectedReason = reasons.find((item) => item.key === reason)
  const estimate = mode === 'CANCEL' ? info.cancelRefund : info.lines.reduce((sum, line) => sum + line.unitRefund * (chosen[line.line] || 0), 0)
  const needsPhotos = mode === 'RETURN' && info.requirePhotos && !!selectedReason?.photos
  const start = (kind: 'CANCEL' | 'RETURN') => {
    setMode(kind); setResolution('REFUND'); setReason(''); setDescription(''); setPhotos([]); setError(''); setDone('')
    setChosen(kind === 'RETURN' && info.lines.filter((line) => line.returnable > 0).length === 1 ? { [info.lines.find((line) => line.returnable > 0)!.line]: 1 } : {})
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!mode || busy) return
    if (!selectedReason) { setError('دلیل را انتخاب کنید.'); return }
    if (mode === 'RETURN' && !Object.values(chosen).some((quantity) => quantity > 0)) { setError('کالا و تعداد مرجوعی را انتخاب کنید.'); return }
    if (needsPhotos && !photos.length) { setError('برای این دلیل، دست‌کم یک عکس از کالا بفرستید.'); return }
    setBusy(true); setError('')
    const form = new FormData()
    form.set('kind', mode); form.set('reason', reason); form.set('description', description)
    if (exchangeAvailable) form.set('resolution', resolution)
    form.set('lines', JSON.stringify(Object.entries(chosen).filter(([, quantity]) => quantity > 0).map(([line, quantity]) => ({ line: Number(line), quantity }))))
    for (const file of photos) form.append('photos', file)
    const response = await fetch(`/api/store/orders/${orderId}/returns`, { method: 'POST', body: form }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(false)
    if (!response?.ok) { setError(data?.error || 'ثبت درخواست انجام نشد؛ دوباره تلاش کنید.'); return }
    setMode('')
    setDone(data.status === 'REFUNDED' ? `سفارش لغو شد و مبلغ به کیف پول شما برگشت (درخواست ${data.number}).` : `درخواست ${data.number} ثبت شد؛ نتیجهٔ بررسی را از همین صفحه و اعلان‌ها پیگیری کنید.`)
    await load(); router.refresh()
  }

  async function withdraw(id: number) {
    if (busy || !window.confirm('درخواست لغو شود؟')) return
    setBusy(true); setError('')
    const response = await fetch(`/api/store/returns/${id}`, { method: 'DELETE' }).catch(() => null)
    if (!response?.ok) { const data = await response?.json().catch(() => null); setError(data?.error || 'انجام نشد'); setBusy(false); return }
    await load(); setBusy(false); router.refresh()
  }

  const canAct = info.eligibility.cancel || info.eligibility.return
  if (!canAct && !info.requests.length && !done) return info.eligibility.returnUntil ? <p className="rp-hint"><StoreIcon name="clock" size={15} />{info.eligibility.reason}</p> : null

  return <section className="sx-my-card rp" aria-labelledby="rp-title">
    <h2 id="rp-title"><StoreIcon name="receipt" size={17} />لغو و مرجوعی</h2>
    {loadError && <div role="alert"><p>{loadError}</p><button type="button" className="rp-link" disabled={loading || busy} onClick={() => void load()}>دریافت دوبارهٔ وضعیت</button></div>}
    {error && <p className="rp-error" role="alert">{error}</p>}
    {done && <p className="rp-done" role="status">{done}</p>}

    {info.requests.length > 0 && <ul className="rp-requests">{info.requests.map((item) => <li key={item.id}>
      <div className="rp-req-head"><b>{item.kindLabel} <span className="num" dir="ltr">{item.number}</span></b><span className={`sx-state ${TONE[item.status] || ''}`}>{item.statusLabel}</span></div>
      <small>{persian(item.createdAt)} · {item.reasonLabel}{item.lines.length > 0 && item.kind === 'RETURN' ? ` · ${item.lines.map((line) => `${line.name} (${fa(line.quantity)})`).join('، ')}` : ''}</small>
      {item.status === 'REFUNDED' ? <p className="rp-refund"><StoreIcon name="check" size={14} /><Money amount={item.refund} currency={item.currency} /> {item.refundMethod === 'CASH' ? 'به‌صورت نقدی برگشت داده شد.' : item.refundMethod === 'CARD' ? 'به کارت برگشت داده شد.' : 'به کیف پول شما واریز شد.'}</p>
        : item.status !== 'REJECTED' && item.status !== 'WITHDRAWN' && <p className="rp-muted">مبلغ قابل بازپرداخت: <Money amount={item.requested} currency={item.currency} /></p>}
      {item.adminNote && <p className="rp-note"><b>پیام فروشگاه:</b> {item.adminNote}</p>}
      {item.kind === 'RETURN' && <ul aria-label="مراحل مرجوعی">
        <li>ثبت درخواست · {persian(item.createdAt)}</li>
        {item.inspectionStatus === 'PENDING' && <li>کالا دریافت شد و در انتظار بررسی است</li>}
        {item.inspectionStatus === 'DISPOSED' && <li>بررسی کالای برگشتی تکمیل شد</li>}
        {item.resolution === 'EXCHANGE' && <li>{item.replacement ? <Link className="sx-link" href={`${base}/${item.replacement.id}`}>پیگیری سفارش جایگزین {fa(item.replacement.id)}</Link> : 'درخواست مشتری: تعویض کالا'}</li>}
      </ul>}
      {item.status === 'REQUESTED' && <button type="button" className="rp-link" disabled={busy || loading} onClick={() => void withdraw(item.id)}>لغو این درخواست</button>}
    </li>)}</ul>}

    {!mode && canAct && <div className="rp-actions">
      {info.eligibility.cancel && <button type="button" className="sx-btn" disabled={busy || loading} onClick={() => start('CANCEL')}>لغو سفارش</button>}
      {info.eligibility.return && <button type="button" className="sx-btn" disabled={busy || loading} onClick={() => start('RETURN')}>درخواست مرجوعی کالا</button>}
      {info.eligibility.return && info.eligibility.returnUntil && <small className="rp-muted">مهلت مرجوعی تا {persian(info.eligibility.returnUntil)}</small>}
    </div>}
    {!mode && !canAct && info.eligibility.reason && <p className="rp-muted">{info.eligibility.reason}</p>}

    {mode && <form className="rp-form" onSubmit={submit}>
      <fieldset disabled={busy || loading} className="rp-controls"><legend className="sr-only">اطلاعات درخواست</legend>
      <h3>{mode === 'CANCEL' ? 'لغو سفارش' : 'درخواست مرجوعی'}</h3>
      {mode === 'RETURN' && <fieldset className="rp-lines">
        <legend>کدام کالا و چند عدد؟</legend>
        {info.lines.map((line) => {
          const value = chosen[line.line] || 0
          const disabled = line.returnable <= 0
          return <div key={line.line} className={`rp-line${value ? ' is-on' : ''}${disabled ? ' is-off' : ''}`}>
            <label><input type="checkbox" disabled={disabled} checked={value > 0} onChange={(e) => setChosen({ ...chosen, [line.line]: e.target.checked ? 1 : 0 })} />
              {line.image ? <img src={line.image} alt="" /> : <span className="rp-ph"><StoreIcon name="box" size={18} /></span>}
              <span><b>{line.name}</b>{line.variantName && <small>{line.variantName}</small>}{disabled ? <small>{line.off}</small> : line.code && <small>کد تحویل‌شده؛ پس از تأیید باطل می‌شود</small>}</span>
            </label>
            {value > 0 && line.returnable > 1 && <span className="rp-qty" role="group" aria-label={`تعداد ${line.name}`}>
              <button type="button" onClick={() => setChosen({ ...chosen, [line.line]: Math.max(1, value - 1) })} aria-label="کم کردن">−</button>
              <b className="num">{fa(value)}</b>
              <button type="button" onClick={() => setChosen({ ...chosen, [line.line]: Math.min(line.returnable, value + 1) })} aria-label="زیاد کردن">+</button>
            </span>}
          </div>
        })}
      </fieldset>}

      {exchangeAvailable && <label className="rp-field"><span>درخواست شما</span><select className="input" value={resolution} onChange={event => setResolution(event.target.value === 'EXCHANGE' ? 'EXCHANGE' : 'REFUND')}>
        <option value="REFUND">بازپرداخت</option><option value="EXCHANGE">تعویض در صورت تأیید فروشگاه</option>
      </select></label>}

      <fieldset className="rp-reasons"><legend>دلیل</legend>
        {reasons.map((item) => <label key={item.key} className={reason === item.key ? 'is-on' : ''}><input type="radio" name="reason" value={item.key} checked={reason === item.key} onChange={() => setReason(item.key)} />{item.label}</label>)}
      </fieldset>
      <label className="rp-field"><span>توضیحات {reason === 'other' ? '(الزامی)' : '(اختیاری)'}</span><textarea className="input" rows={3} maxLength={1500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={mode === 'RETURN' ? 'مثلاً کدام قسمت کالا آسیب دیده است' : ''} /></label>

      {mode === 'RETURN' && info.lines.some((line) => !line.code && (chosen[line.line] || 0) > 0) && <div className="rp-field"><span>عکس از کالا و بسته‌بندی {needsPhotos ? '(الزامی)' : '(اختیاری)'} — حداکثر ۵ عکس</span>
        <div className="rp-photos">
          {previews.map((url, index) => <figure key={url}><img src={url} alt={`عکس ${fa(index + 1)}`} /><button type="button" onClick={() => setPhotos(photos.filter((_, i) => i !== index))} aria-label={`حذف عکس ${fa(index + 1)}`}>×</button></figure>)}
          {photos.length < 5 && <label className="rp-add"><StoreIcon name="plus" size={20} /><span>افزودن عکس</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => { const files = [...(e.target.files || [])].filter((file) => file.size <= 5 * 1024 * 1024); setPhotos([...photos, ...files].slice(0, 5)); setError(''); e.target.value = '' }} /></label>}
        </div>
      </div>}

      <div className="rp-summary">
        <span>{mode === 'CANCEL' ? (info.autoRefundCancel ? 'مبلغی که فوراً به کیف پول برمی‌گردد' : 'مبلغی که پس از تأیید به کیف پول برمی‌گردد') : 'مبلغ تقریبی بازپرداخت به کیف پول'}</span>
        <Money amount={estimate} currency={info.currency} />
      </div>
      {mode === 'RETURN' && info.policy && info.lines.some((line) => !line.code && (chosen[line.line] || 0) > 0) && <p className="rp-policy">{info.policy}</p>}
      <div className="rp-actions">
        <button type="button" className="sx-btn" onClick={() => setMode('')}>انصراف</button>
        <button type="submit" className="sx-btn is-primary" disabled={busy}>{busy ? 'در حال ثبت…' : mode === 'CANCEL' ? 'لغو سفارش' : 'ثبت درخواست مرجوعی'}</button>
      </div>
      </fieldset>
    </form>}
  </section>
}
