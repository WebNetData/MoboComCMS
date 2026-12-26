'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { MAX_ADDRESSES, PROVINCES, formatAddress, validateAddress, ShippingError } from '@/modules/shipping/domain/shipping'
import LocationPicker from '@/components/site/LocationPicker'
import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'

export type SavedAddress = {
  id: number; title: string; recipient: string; mobile: string; province: string; city: string
  address: string; plaque: string; unit: string; postalCode: string; isDefault: boolean
  lat?: number | null; lng?: number | null
}

function isSavedAddress(value: unknown): value is SavedAddress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const address = value as Record<string, unknown>
  return typeof address.id === 'number' && Number.isSafeInteger(address.id) && address.id > 0
    && ['title', 'recipient', 'mobile', 'province', 'city', 'address', 'plaque', 'unit', 'postalCode'].every((key) => typeof address[key] === 'string')
    && typeof address.isDefault === 'boolean'
}

type Draft = Omit<SavedAddress, 'id'>
const EMPTY: Draft = { title: '', recipient: '', mobile: '', province: '', city: '', address: '', plaque: '', unit: '', postalCode: '', isDefault: false, lat: null, lng: null }
const TITLES = ['خانه', 'محل کار', 'منزل والدین']
const fa = (value: string) => value.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const ENGLISH_TITLES: Record<string, string> = { خانه: 'Home', 'محل کار': 'Work', 'منزل والدین': 'Parents’ home', 'آدرس من': 'My address' }
const ENGLISH_PROVINCES: Record<(typeof PROVINCES)[number], string> = {
  'آذربایجان شرقی': 'East Azerbaijan', 'آذربایجان غربی': 'West Azerbaijan', اردبیل: 'Ardabil',
  اصفهان: 'Isfahan', البرز: 'Alborz', ایلام: 'Ilam', بوشهر: 'Bushehr', تهران: 'Tehran',
  'چهارمحال و بختیاری': 'Chaharmahal and Bakhtiari', 'خراسان جنوبی': 'South Khorasan',
  'خراسان رضوی': 'Razavi Khorasan', 'خراسان شمالی': 'North Khorasan', خوزستان: 'Khuzestan',
  زنجان: 'Zanjan', سمنان: 'Semnan', 'سیستان و بلوچستان': 'Sistan and Baluchestan', فارس: 'Fars',
  قزوین: 'Qazvin', قم: 'Qom', کردستان: 'Kurdistan', کرمان: 'Kerman', کرمانشاه: 'Kermanshah',
  'کهگیلویه و بویراحمد': 'Kohgiluyeh and Boyer-Ahmad', گلستان: 'Golestan', گیلان: 'Gilan',
  لرستان: 'Lorestan', مازندران: 'Mazandaran', مرکزی: 'Markazi', هرمزگان: 'Hormozgan', همدان: 'Hamadan', یزد: 'Yazd',
}
const ENGLISH_FIELD_ERRORS: Partial<Record<keyof Draft, string>> = {
  recipient: 'Enter the recipient’s full name.',
  mobile: 'Enter a valid Iranian mobile number, for example 09121234567.',
  province: 'Choose a province from the list.',
  city: 'Enter the city.',
  address: 'Enter the full street address.',
  postalCode: 'Enter a valid 10-digit postal code.',
}

export function addressTitle(title: string, locale: StoreCheckoutLocale) {
  return locale === 'en' && Object.hasOwn(ENGLISH_TITLES, title) ? ENGLISH_TITLES[title] : title
}

async function request<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string; field?: keyof Draft }> {
  const response = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } }).catch(() => null)
  const body = await response?.json().catch(() => null)
  if (!response) return { ok: false, error: 'ارتباط برقرار نشد؛ اتصال اینترنت را بررسی کنید' }
  if (!response.ok) return { ok: false, error: body?.error || 'انجام نشد؛ دوباره تلاش کنید', field: body?.field }
  return { ok: true, data: body as T }
}

/** Loads the signed-in customer's addresses; `reload` refreshes after changes. */
export function useAddresses(locale: StoreCheckoutLocale = 'fa', copy?: CheckoutCopy) {
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null)
  const [error, setError] = useState('')
  const reload = useCallback(async () => {
    const result = await request<{ addresses: SavedAddress[] }>('/api/addresses')
    if (result.ok && Array.isArray(result.data?.addresses) && result.data.addresses.every(isSavedAddress)) { setAddresses(result.data.addresses); setError('') }
    else {
      const notice = checkoutText(locale, copy)('آدرس‌ها به‌درستی دریافت نشدند. دوباره تلاش کنید.', 'We could not load your addresses. Try again.')
      setError(locale === 'en' || copy || result.ok ? notice : result.error)
      setAddresses((current) => current || [])
    }
  }, [locale, copy])
  useEffect(() => { void reload() }, [reload])
  return { addresses, error, reload }
}

/** One address as the courier reads it. */
export function AddressSummary({ address, locale = 'fa', copy }: { address: SavedAddress; locale?: StoreCheckoutLocale; copy?: CheckoutCopy }) {
  const english = locale === 'en'
  const L = checkoutText(locale, copy)
  const province = PROVINCES.find((name) => name === address.province)
  const line = english ? [
    province ? ENGLISH_PROVINCES[province] : address.province,
    address.city !== address.province ? address.city : '',
    address.address,
    address.plaque ? 'Building no. ' + address.plaque : '',
    address.unit ? 'Unit ' + address.unit : '',
  ].filter(Boolean).join(', ') : formatAddress(address)

  return <div className="sh-address-summary">
    <p className="sh-address-line" dir="auto">{line}</p>
    <ul className="sh-address-meta">
      <li><span className="sh-meta-key">{L('گیرنده', 'Recipient')}</span><bdi>{address.recipient}</bdi></li>
      <li><span className="sh-meta-key">{L('موبایل', 'Mobile')}</span><bdi dir="ltr">{english || copy ? address.mobile : fa(address.mobile)}</bdi></li>
      <li><span className="sh-meta-key">{L('کد پستی', 'Postal code')}</span><bdi dir="ltr">{english || copy ? address.postalCode : fa(address.postalCode)}</bdi></li>
      {address.lat != null && address.lng != null && <li><span className="sh-meta-key">{L('نقشه', 'Map')}</span>{L('موقعیت ثبت شده', 'Location saved')}</li>}
    </ul>
  </div>
}

/** Add or edit form; saves through the API and hands back the stored address. */
export function AddressForm({ initial, onSaved, onCancel, locale = 'fa', copy }: { initial?: SavedAddress | null; onSaved: (address: SavedAddress) => void; onCancel?: () => void; locale?: StoreCheckoutLocale; copy?: CheckoutCopy }) {
  const english = locale === 'en'
  const L = checkoutText(locale, copy)
  const [draft, setDraft] = useState<Draft>(initial ? { ...initial } : EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const id = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const pending = useRef(false)
  const [invalid, setInvalid] = useState<keyof Draft | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending.current) return
    let input: Draft
    try { input = validateAddress(draft) } catch (error) {
      if (error instanceof ShippingError) {
        setError(english ? (error.field ? ENGLISH_FIELD_ERRORS[error.field] || 'Check this field.' : 'Choose a location within Iran.') : error.message)
        setInvalid(error.field || null)
        if (error.field) formRef.current?.querySelector<HTMLElement>(`[name="${error.field}"]`)?.focus()
        return
      }
      throw error
    }
    pending.current = true; setInvalid(null)
    setBusy(true); setError('')
    try {
    const result = initial
      ? await request<{ address: SavedAddress }>(`/api/addresses/${initial.id}`, { method: 'PATCH', body: JSON.stringify(input) })
      : await request<{ address: SavedAddress }>('/api/addresses', { method: 'POST', body: JSON.stringify(input) })
    if (result.ok && isSavedAddress(result.data?.address)) onSaved(result.data.address)
    else if (!result.ok) {
      setError(english ? (result.field ? ENGLISH_FIELD_ERRORS[result.field] || 'Check this field.' : 'We could not save the address. Check your saved addresses and try again.') : result.error)
      setInvalid(result.field || null)
      if (result.field) formRef.current?.querySelector<HTMLElement>(`[name="${result.field}"]`)?.focus()
    }
    else setError(L('آدرس ذخیره‌شده به‌درستی دریافت نشد؛ پیش از ثبت دوباره، فهرست آدرس‌ها را بررسی کنید', 'Check your saved addresses before submitting again.'))
    } finally { pending.current = false; setBusy(false) }
  }

  const field = (key: keyof Draft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <div className="sh-field">
    <label htmlFor={`${id}-${key}`}>{label}</label>
    <input id={`${id}-${key}`} name={key} className="sh-input" aria-invalid={invalid === key || undefined} aria-describedby={invalid === key ? `${id}-field-error` : undefined} value={String(draft[key])} onChange={(e) => { set(key, e.target.value as never); if (invalid === key) { setInvalid(null); setError('') } }} {...props} />
    {invalid === key && <small className="sh-error" id={`${id}-field-error`}>{error}</small>}
  </div>

  return <form ref={formRef} className="sh-form" onSubmit={submit} noValidate>
    <fieldset disabled={busy} className="sh-form-controls"><legend className="sr-only">{L('اطلاعات آدرس', 'Address details')}</legend>
    <fieldset className="sh-title-picker">
      <legend>{L('عنوان آدرس', 'Address label')}</legend>
      <div className="sh-chips">
        {TITLES.map((title) => <button key={title} type="button" className="sh-chip" aria-pressed={draft.title === title} onClick={() => set('title', title)}>{addressTitle(title, locale)}</button>)}
        <input className="sh-input sh-chip-input" aria-label={L('عنوان دلخواه', 'Custom label')} placeholder={L('عنوان دلخواه', 'Custom label')} maxLength={30} value={TITLES.includes(draft.title) ? '' : draft.title} onChange={(e) => set('title', e.target.value)} />
      </div>
    </fieldset>
    <div className="sh-grid">
      <div className="sh-field">
        <label htmlFor={`${id}-province`}>{L('استان', 'Province')}</label>
        <select id={`${id}-province`} name="province" className="sh-input" aria-invalid={invalid === 'province' || undefined} aria-describedby={invalid === 'province' ? `${id}-field-error` : undefined} value={draft.province} required onChange={(e) => { set('province', e.target.value); setInvalid(null); setError('') }}>
          <option value="">{L('انتخاب استان', 'Choose a province')}</option>
          {PROVINCES.map((province) => <option key={province} value={province}>{english ? ENGLISH_PROVINCES[province] : province}</option>)}
        </select>
        {invalid === 'province' && <small className="sh-error" id={`${id}-field-error`}>{error}</small>}
      </div>
      {field('city', L('شهر', 'City'), { required: true, autoComplete: 'address-level2', maxLength: 60 })}
      <div className="sh-span">{field('address', L('نشانی پستی', 'Street address'), { required: true, autoComplete: 'street-address', maxLength: 400, placeholder: L('خیابان، کوچه، نام ساختمان', 'Street, alley, building name') })}</div>
      {field('plaque', L('پلاک', 'Building number'), { inputMode: 'numeric', maxLength: 10, dir: 'ltr' })}
      {field('unit', L('واحد', 'Unit'), { inputMode: 'numeric', maxLength: 10, dir: 'ltr' })}
      {field('postalCode', L('کد پستی ده‌رقمی', '10-digit postal code'), { required: true, inputMode: 'numeric', maxLength: 12, dir: 'ltr', autoComplete: 'postal-code', placeholder: L('۱۴۵۶۷۸۹۳۴۵', '1456789345') })}
      {field('mobile', L('موبایل گیرنده', 'Recipient’s mobile number'), { required: true, inputMode: 'tel', maxLength: 16, dir: 'ltr', autoComplete: 'tel', placeholder: L('۰۹۱۲۱۲۳۴۵۶۷', '09121234567') })}
      <div className="sh-span">{field('recipient', L('نام و نام خانوادگی گیرنده', 'Recipient’s full name'), { required: true, autoComplete: 'name', maxLength: 80 })}</div>
    </div>
    <fieldset className="sh-map">
      <legend>{L('موقعیت روی نقشه', 'Map location')} <small>{L('(اختیاری)', '(optional)')}</small></legend>
      <LocationPicker locale={locale} value={draft.lat != null && draft.lng != null ? { lat: draft.lat, lng: draft.lng } : null} onChange={(pin) => setDraft((current) => ({ ...current, lat: pin?.lat ?? null, lng: pin?.lng ?? null }))} province={draft.province} city={draft.city} street={draft.address} />
    </fieldset>
    <label className="sh-check"><input type="checkbox" checked={draft.isDefault} onChange={(e) => set('isDefault', e.target.checked)} />{L('آدرس پیش‌فرض برای ارسال سفارش‌ها', 'Use as the default delivery address')}</label>
    {error && <p className="sh-error" role="alert">{invalid ? L('فیلد مشخص‌شده را اصلاح کنید؛ اطلاعات فرم حفظ شده است.', 'Correct the highlighted field. Your other details are still here.') : error}</p>}
    <div className="sh-actions">
      <button type="submit" className="sh-btn sh-btn-primary" disabled={busy}>{busy ? L('در حال ذخیره…', 'Saving…') : initial ? L('ذخیرهٔ تغییرات', 'Save changes') : L('ثبت آدرس', 'Save address')}</button>
      {onCancel && <button type="button" className="sh-btn sh-btn-ghost" onClick={onCancel}>{L('انصراف', 'Cancel')}</button>}
    </div></fieldset>
  </form>
}

/** Modal wrapper around the form (native <dialog>: focus trap, Esc, backdrop). */
export function AddressDialog({ open, initial, onClose, onSaved, locale = 'fa', copy }: { open: boolean; initial?: SavedAddress | null; onClose: () => void; onSaved: (address: SavedAddress) => void; locale?: StoreCheckoutLocale; copy?: CheckoutCopy }) {
  const L = checkoutText(locale, copy)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return <dialog ref={ref} className="sh-dialog" aria-labelledby="sh-dialog-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <header className="sh-dialog-head">
      <h2 id="sh-dialog-title">{initial ? L('ویرایش آدرس', 'Edit address') : L('افزودن آدرس جدید', 'Add a new address')}</h2>
      <button type="button" className="sh-icon-btn" aria-label={L('بستن', 'Close')} onClick={onClose}>×</button>
    </header>
    {open && <AddressForm key={initial?.id || 'new'} initial={initial} onSaved={onSaved} onCancel={onClose} locale={locale} copy={copy} />}
  </dialog>
}

/** Address book for the account panel: list, add, edit, delete, make default. */
export default function AddressBook() {
  const { addresses, error, reload } = useAddresses()
  const [editing, setEditing] = useState<SavedAddress | null>(null)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  const [busyId, setBusyId] = useState(0)

  async function remove(address: SavedAddress) {
    if (!window.confirm(`آدرس «${address.title}» حذف شود؟`)) return
    setBusyId(address.id)
    const result = await request(`/api/addresses/${address.id}`, { method: 'DELETE' })
    setBusyId(0)
    setNotice(result.ok ? { text: 'آدرس حذف شد', error: false } : { text: result.error, error: true })
    await reload()
  }

  async function makeDefault(address: SavedAddress) {
    setBusyId(address.id)
    const result = await request(`/api/addresses/${address.id}`, { method: 'PATCH', body: JSON.stringify({ makeDefault: true }) })
    setBusyId(0)
    if (!result.ok) setNotice({ text: result.error, error: true })
    await reload()
  }

  const full = (addresses?.length || 0) >= MAX_ADDRESSES
  return <section className="sh-book" aria-labelledby="sh-book-title">
    <header className="sh-book-head">
      <div>
        <h1 id="sh-book-title">آدرس‌های من</h1>
        <p>سفارش‌های فیزیکی به آدرسی که هنگام پرداخت انتخاب می‌کنید ارسال می‌شوند. تا {MAX_ADDRESSES.toLocaleString('fa-IR')} آدرس می‌توانید ذخیره کنید.</p>
      </div>
      <button type="button" className="sh-btn sh-btn-primary" disabled={full} title={full ? 'به سقف تعداد آدرس رسیده‌اید' : undefined} onClick={() => { setEditing(null); setAdding(true) }}>+ آدرس جدید</button>
    </header>
    {notice && <p className={`sh-notice${notice.error ? ' is-error' : ''}`} role="status">{notice.text}</p>}
    {error && <p className="sh-notice is-error" role="alert">{error}</p>}
    {addresses === null ? <div className="sh-skeleton" role="status" aria-busy="true" aria-label="در حال بارگذاری" /> : addresses.length === 0 ? <div className="sh-empty">
      <span className="sh-empty-icon" aria-hidden="true">⌖</span>
      <h2>هنوز آدرسی ثبت نکرده‌اید</h2>
      <p>برای خرید محصولات فیزیکی، نشانی دقیق، کد پستی و شمارهٔ تماس گیرنده را یک بار اینجا ثبت کنید.</p>
      <button type="button" className="sh-btn sh-btn-primary" onClick={() => setAdding(true)}>ثبت اولین آدرس</button>
    </div> : <ul className="sh-cards">
      {addresses.map((address) => <li key={address.id} className={`sh-card${address.isDefault ? ' is-default' : ''}`}>
        <header><b>{address.title}</b>{address.isDefault && <span className="sh-badge">پیش‌فرض</span>}</header>
        <AddressSummary address={address} />
        <footer>
          <button type="button" className="sh-link" disabled={busyId === address.id} onClick={() => { setAdding(false); setEditing(address) }}>ویرایش</button>
          {!address.isDefault && <button type="button" className="sh-link" disabled={busyId === address.id} onClick={() => void makeDefault(address)}>انتخاب به‌عنوان پیش‌فرض</button>}
          <button type="button" className="sh-link is-danger" disabled={busyId === address.id} onClick={() => void remove(address)}>حذف</button>
        </footer>
      </li>)}
    </ul>}
    <AddressDialog open={adding || !!editing} initial={editing} onClose={() => { setAdding(false); setEditing(null) }} onSaved={async () => { setAdding(false); setEditing(null); setNotice({ text: 'آدرس ذخیره شد', error: false }); await reload() }} />
  </section>
}
