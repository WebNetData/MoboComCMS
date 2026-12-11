'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import { jalaliDayLabel } from '@/shared/time/jalali'
import { useRouter } from '@/platform/routing/navigation'
import './order-operations.css'

type SavedAddress = { id: number; title: string; recipient: string; province: string; city: string; address: string; postalCode: string; isDefault: boolean }
type Change = { id: number; status: string; reason: string; fromFeeMinor: string; newFeeMinor: string; currency: string; requestedAt: string; updatedAt: string; reviewNote: string | null }
type State = { eligible: boolean; changes: Change[]; schedule?: { date: string; id: string; label: string }[]; version?: string }
type FeePreview = { addressId: number; addressVersion: string; version: string; fromFeeMinor: string; newFeeMinor: string; currency: string }

const statusLabel: Record<string, string> = { REQUESTED: 'در انتظار بررسی', APPROVED: 'تأیید شد', REJECTED: 'رد شد', WITHDRAWN: 'پس گرفته شد' }

/** Customer request and history for one of their own, not-yet-dispatched orders. */
export default function DeliveryChangePanel({ orderId }: { orderId: number }) {
  const router = useRouter()
  const [state, setState] = useState<State | null>(null)
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [addressId, setAddressId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<FeePreview | null>(null)
  const [slotKey, setSlotKey] = useState('')
  const [notice, setNotice] = useState('')

  const loadEpoch = useRef(0)
  const load = useCallback(async () => {
    const epoch = ++loadEpoch.current
    setError('')
    try {
      const [changeResponse, addressResponse] = await Promise.all([
        fetch(`/api/store/orders/${orderId}/delivery-changes`, { cache: 'no-store' }),
        fetch('/api/addresses', { cache: 'no-store' }),
      ])
      const [changeData, addressData] = await Promise.all([changeResponse.json(), addressResponse.json()])
      if (!changeResponse.ok) throw new Error(String(changeData?.error || 'اطلاعات درخواست دریافت نشد'))
      if (!addressResponse.ok) throw new Error(String(addressData?.error || 'فهرست نشانی‌ها دریافت نشد'))
      const saved = Array.isArray(addressData?.addresses) ? addressData.addresses as SavedAddress[] : []
      if (epoch !== loadEpoch.current) return
      setState(changeData as State); setAddresses(saved)
      setAddressId(current => current || String(saved.find(item => item.isDefault)?.id || saved[0]?.id || ''))
    } catch (cause) { if (epoch === loadEpoch.current) setError(cause instanceof Error ? cause.message : 'ارتباط برقرار نشد') }
  }, [orderId])

  useEffect(() => { void load(); return () => { loadEpoch.current++ } }, [load])

  async function submit(method: 'POST' | 'DELETE', body: object) {
    setBusy(true); setError('')
    try {
      const response = await fetch(`/api/store/orders/${orderId}/delivery-changes`, { method, cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(String(data?.error || 'ثبت تغییر نشانی انجام نشد'))
      setPreview(null); setSlotKey('')
      setNotice(method === 'DELETE' ? 'درخواست پس گرفته شد' : data?.status === 'REQUESTED' ? 'درخواست برای بررسی فروشگاه ثبت شد' : 'اطلاعات تحویل به‌روز شد')
      await load()
      router.refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ارتباط برقرار نشد') }
    finally { setBusy(false) }
  }

  async function reviewFee() {
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(`/api/store/orders/${orderId}/delivery-changes?addressId=${encodeURIComponent(addressId)}`, { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || 'محاسبهٔ کرایه انجام نشد')
      setPreview(data)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ارتباط برقرار نشد') }
    finally { setBusy(false) }
  }

  if (!state && !error) return <section className="sx-panel" aria-busy="true">در حال بارگذاری درخواست تغییر نشانی…</section>
  return <section className="sx-my-card sx-delivery-change" aria-labelledby={`delivery-change-${orderId}`} dir="rtl">
    <h2 id={`delivery-change-${orderId}`}>تغییر نشانی یا زمان ارسال</h2>
    <p>تا پیش از صدور بارنامه می‌توانید تغییر ایجاد کنید. تغییر نشانی با کرایهٔ متفاوت برای بررسی فروشگاه فرستاده می‌شود. مبلغ فاکتور پرداخت‌شده ثابت می‌ماند.</p>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {state?.eligible && !state.changes.some(change => change.status === 'REQUESTED') && <form onSubmit={event => { event.preventDefault(); if (preview) void submit('POST', { addressId: preview.addressId, reason, preview }); else if (addressId) void reviewFee() }}>
      <label htmlFor={`delivery-address-${orderId}`}>نشانی ذخیره‌شده</label>
      <select id={`delivery-address-${orderId}`} className="input" value={addressId} onChange={event => { setAddressId(event.target.value); setPreview(null) }} disabled={busy || addresses.length === 0}>
        <option value="">انتخاب نشانی</option>
        {addresses.map(item => <option key={item.id} value={item.id}>{item.title || item.recipient} — {item.province}، {item.city}، {item.address}</option>)}
      </select>
      {!addresses.length && <p>ابتدا نشانی خود را در <Link href="/dashboard/addresses">دفتر نشانی‌ها</Link> ذخیره کنید.</p>}
      <label htmlFor={`delivery-reason-${orderId}`}>توضیح (اختیاری)</label>
      <textarea id={`delivery-reason-${orderId}`} className="input" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
      {preview && <p role="status">کرایهٔ فعلی {formatMoney(BigInt(preview.fromFeeMinor), preview.currency, 'fa-IR')} · کرایهٔ نشانی جدید {formatMoney(BigInt(preview.newFeeMinor), preview.currency, 'fa-IR')} · اختلاف {formatMoney(BigInt(preview.newFeeMinor) - BigInt(preview.fromFeeMinor), preview.currency, 'fa-IR')}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy || !addressId}>{busy ? 'در حال بررسی…' : preview ? 'تأیید تغییر نشانی' : 'محاسبهٔ کرایهٔ نشانی جدید'}</button>
    </form>}
    {!!state?.schedule?.length && <form onSubmit={event => {
      event.preventDefault()
      const slot = state.schedule?.find(item => `${item.date}/${item.id}` === slotKey)
      if (slot) void submit('POST', { action: 'schedule', date: slot.date, slotId: slot.id, version: state.version })
    }}>
      <label htmlFor={`delivery-slot-${orderId}`}>بازهٔ جدید ارسال</label>
      <select id={`delivery-slot-${orderId}`} className="input" value={slotKey} disabled={busy} onChange={event => setSlotKey(event.target.value)}>
        <option value="">انتخاب بازه</option>
        {state.schedule.map(slot => <option key={`${slot.date}/${slot.id}`} value={`${slot.date}/${slot.id}`}>{jalaliDayLabel(slot.date)} · {slot.label}</option>)}
      </select>
      <button type="submit" className="sx-btn" disabled={busy || !slotKey}>تأیید بازهٔ جدید</button>
    </form>}
    {state && !state.eligible && !state.changes.some(change => change.status === 'REQUESTED') && <p>برای این سفارش امکان درخواست تغییر نشانی وجود ندارد.</p>}
    {!!state?.changes.length && <ol aria-label="تاریخچه تغییر نشانی">{state.changes.map(change => <li key={change.id}>
      <strong>{statusLabel[change.status] || change.status}</strong>
      {change.reason && <p>{change.reason}</p>}
      <p>هزینهٔ ثبت‌شدهٔ ارسال: {formatMoney(BigInt(change.fromFeeMinor), change.currency, 'fa-IR')} · برآورد نشانی جدید: {formatMoney(BigInt(change.newFeeMinor), change.currency, 'fa-IR')}. مبلغ فاکتور شما ثابت می‌ماند.</p>
      {change.status === 'REQUESTED' && <button className="sx-btn" type="button" disabled={busy} onClick={() => void submit('DELETE', { changeId: change.id })}>پس‌گرفتن درخواست</button>}
      {change.reviewNote && <p>{change.reviewNote}</p>}
    </li>)}</ol>}
  </section>
}
