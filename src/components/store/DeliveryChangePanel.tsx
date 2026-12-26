'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { deliveryChangeCopy } from '@/modules/store/domain/delivery-change-copy'
import { formatMoney, normalizeCurrency } from '@/shared/money'
import { jalaliDayLabel, parseIsoDay } from '@/shared/time/jalali'
import { useRouter } from '@/platform/routing/navigation'
import './order-operations.css'

type SavedAddress = { id: number; title: string; recipient: string; province: string; city: string; address: string; postalCode: string; isDefault: boolean }
type Change = { id: number; status: string; reason: string; fromFeeMinor: string; newFeeMinor: string; currency: string; requestedAt: string; updatedAt: string; reviewNote: string | null }
type State = { eligible: boolean; changes: Change[]; schedule?: { date: string; id: string; label: string }[]; version?: string }
type FeePreview = { addressId: number; addressVersion: string; version: string; fromFeeMinor: string; newFeeMinor: string; currency: string }

const statusKey: Readonly<Record<string, 'requested' | 'approved' | 'rejected' | 'withdrawn'>> = {
  REQUESTED: 'requested', APPROVED: 'approved', REJECTED: 'rejected', WITHDRAWN: 'withdrawn',
}
type FailureKey = 'loadChangeError' | 'loadAddressesError' | 'submitError' | 'previewError' | 'connectionError' | 'withdrawError' | 'staleDelivery' | 'staleQuote'
type Failure = { key: FailureKey; original?: string }
type Notice = 'requestWithdrawn' | 'requestSubmitted' | 'detailsUpdated'

function failure(key: FailureKey, data: { code?: unknown; error?: unknown } | null): Failure {
  return {
    key: data?.code === 'STALE_DELIVERY' ? 'staleDelivery' : data?.code === 'STALE_QUOTE' ? 'staleQuote' : key,
    original: typeof data?.error === 'string' && data.error ? data.error : undefined,
  }
}

/** Customer request and history for one of their own, not-yet-dispatched orders. */
export default function DeliveryChangePanel({ orderId, locale = 'fa' }: { orderId: number; locale?: 'fa' | TranslationLocale }) {
  const router = useRouter()
  const copy = deliveryChangeCopy(locale)
  const language = languageTag(locale)
  const localized = { lang: language, dir: directionOfLanguage(language) }
  const numberLanguage = locale === 'fa' ? 'fa-IR' : language
  const dateFormat = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const slotDay = (value: string) => {
    if (locale === 'fa') return jalaliDayLabel(value)
    const date = parseIsoDay(value)
    return date ? dateFormat.format(date) : ''
  }
  const money = (minor: bigint, currency: string) => {
    const code = normalizeCurrency(currency)
    if (locale !== 'fa' && locale !== 'en' && ['IRT', 'TMN', 'IRR'].includes(code)) {
      return `${minor.toLocaleString(numberLanguage)} ${code === 'TMN' ? 'IRT' : code}`
    }
    return formatMoney(minor, code, numberLanguage)
  }
  const [state, setState] = useState<State | null>(null)
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [addressId, setAddressId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<Failure | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<FeePreview | null>(null)
  const [slotKey, setSlotKey] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)

  const loadEpoch = useRef(0)
  const load = useCallback(async () => {
    const epoch = ++loadEpoch.current
    setError(null)
    try {
      const [changeResponse, addressResponse] = await Promise.all([
        fetch(`/api/store/orders/${orderId}/delivery-changes`, { cache: 'no-store' }),
        fetch('/api/addresses', { cache: 'no-store' }),
      ])
      const [changeData, addressData] = await Promise.all([changeResponse.json(), addressResponse.json()])
      if (epoch !== loadEpoch.current) return
      if (!changeResponse.ok) { setError(failure('loadChangeError', changeData)); return }
      if (!addressResponse.ok) { setError(failure('loadAddressesError', addressData)); return }
      const saved = Array.isArray(addressData?.addresses) ? addressData.addresses as SavedAddress[] : []
      setState(changeData as State); setAddresses(saved)
      setAddressId(current => current || String(saved.find(item => item.isDefault)?.id || saved[0]?.id || ''))
    } catch { if (epoch === loadEpoch.current) setError(failure('connectionError', null)) }
  }, [orderId])

  useEffect(() => { void load(); return () => { loadEpoch.current++ } }, [load])

  async function submit(method: 'POST' | 'DELETE', body: object) {
    setBusy(true); setError(null)
    try {
      const response = await fetch(`/api/store/orders/${orderId}/delivery-changes`, { method, cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const problem = failure(method === 'DELETE' ? 'withdrawError' : 'submitError', data)
        if (problem.key === 'staleQuote') setPreview(null)
        setError(problem)
        return
      }
      setPreview(null); setSlotKey('')
      setNotice(method === 'DELETE' ? 'requestWithdrawn' : data?.status === 'REQUESTED' ? 'requestSubmitted' : 'detailsUpdated')
      await load()
      router.refresh()
    } catch { setError(failure('connectionError', null)) }
    finally { setBusy(false) }
  }

  async function reviewFee() {
    setBusy(true); setError(null); setNotice(null)
    try {
      const response = await fetch(`/api/store/orders/${orderId}/delivery-changes?addressId=${encodeURIComponent(addressId)}`, { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (!response.ok) { setError(failure('previewError', data)); return }
      setPreview(data)
    } catch { setError(failure('connectionError', null)) }
    finally { setBusy(false) }
  }

  if (!state && !error) return <section className="sx-panel" {...localized} aria-busy="true">{copy.loading}</section>
  const [beforeAddressBook, afterAddressBook] = copy.addressHelp.split('{link}', 2)
  return <section className="sx-my-card sx-delivery-change" aria-labelledby={`delivery-change-${orderId}`} {...localized}>
    <h2 id={`delivery-change-${orderId}`}>{copy.title}</h2>
    <p>{copy.intro}</p>
    {error && <p role="alert">{locale === 'fa' && error.original ? error.original : copy[error.key]}</p>}
    {notice && <p role="status">{copy[notice]}</p>}
    {state?.eligible && !state.changes.some(change => change.status === 'REQUESTED') && <form onSubmit={event => { event.preventDefault(); if (preview) void submit('POST', { addressId: preview.addressId, reason, preview }); else if (addressId) void reviewFee() }}>
      <label htmlFor={`delivery-address-${orderId}`}>{copy.address}</label>
      <select id={`delivery-address-${orderId}`} className="input" value={addressId} onChange={event => { setAddressId(event.target.value); setPreview(null) }} disabled={busy || addresses.length === 0}>
        <option value="">{copy.chooseAddress}</option>
        {addresses.map(item => <option key={item.id} value={item.id} dir="auto">{item.title || item.recipient} — {item.province}، {item.city}، {item.address}</option>)}
      </select>
      {!addresses.length && <p>{beforeAddressBook}<Link href="/dashboard/addresses">{copy.addressBook}</Link>{afterAddressBook}</p>}
      <label htmlFor={`delivery-reason-${orderId}`}>{copy.reason}</label>
      <textarea id={`delivery-reason-${orderId}`} className="input" dir="auto" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
      {preview && <p role="status">{copy.currentFee} <bdi>{money(BigInt(preview.fromFeeMinor), preview.currency)}</bdi> · {copy.newFee} <bdi>{money(BigInt(preview.newFeeMinor), preview.currency)}</bdi> · {copy.difference} <bdi>{money(BigInt(preview.newFeeMinor) - BigInt(preview.fromFeeMinor), preview.currency)}</bdi></p>}
      <button className="btn btn-primary" type="submit" disabled={busy || !addressId}>{busy ? copy.reviewing : preview ? copy.confirmAddress : copy.calculateFee}</button>
    </form>}
    {!!state?.schedule?.length && <form onSubmit={event => {
      event.preventDefault()
      const slot = state.schedule?.find(item => `${item.date}/${item.id}` === slotKey)
      if (slot) void submit('POST', { action: 'schedule', date: slot.date, slotId: slot.id, version: state.version })
    }}>
      <label htmlFor={`delivery-slot-${orderId}`}>{copy.slot}</label>
      <select id={`delivery-slot-${orderId}`} className="input" value={slotKey} disabled={busy} onChange={event => setSlotKey(event.target.value)}>
        <option value="">{copy.chooseSlot}</option>
        {state.schedule.map(slot => <option key={`${slot.date}/${slot.id}`} value={`${slot.date}/${slot.id}`}>{slotDay(slot.date)} · {slot.label}</option>)}
      </select>
      <button type="submit" className="sx-btn" disabled={busy || !slotKey}>{copy.confirmSlot}</button>
    </form>}
    {state && !state.eligible && !state.changes.some(change => change.status === 'REQUESTED') && <p>{copy.unavailable}</p>}
    {!!state?.changes.length && <ol aria-label={copy.history}>{state.changes.map(change => <li key={change.id}>
      <strong>{Object.hasOwn(statusKey, change.status) ? copy[statusKey[change.status]] : change.status}</strong>
      {change.reason && <p><bdi lang="">{change.reason}</bdi></p>}
      <p>{copy.recordedFee} <bdi>{money(BigInt(change.fromFeeMinor), change.currency)}</bdi> · {copy.estimate} <bdi>{money(BigInt(change.newFeeMinor), change.currency)}</bdi>. {copy.invoiceUnchanged}</p>
      {change.status === 'REQUESTED' && <button className="sx-btn" type="button" disabled={busy} onClick={() => void submit('DELETE', { changeId: change.id })}>{copy.withdraw}</button>}
      {change.reviewNote && <p><bdi lang="">{change.reviewNote}</bdi></p>}
    </li>)}</ol>}
  </section>
}
