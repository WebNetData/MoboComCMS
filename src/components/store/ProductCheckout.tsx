'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter } from '@/platform/routing/navigation'
import FinalOrderReview from './FinalOrderReview'
import CheckoutError from '@/components/CheckoutError'
import { AddressDialog, AddressSummary, useAddresses, type SavedAddress } from '@/components/store/AddressBook'
import { fetchWalletBalance, money, startCheckout, type CheckoutGatewayChoice } from '@/modules/checkout/ui/client'
import { WEEKDAY_FA, type ScheduleDay } from '@/modules/shipping/domain/shipping'

type Item = {
  productId: number; slug: string; name: string; image: string; variantId: number | null; variantName: string; inStock: boolean
  purchaseInfo?: import('@/modules/store/domain/purchase-info').PurchaseInfo
  currency: string; price: number; regularPrice: number; shipping: number
}
type Delivery = { enabled: boolean; days: ScheduleDay[]; pickup?: {enabled:boolean;address:string;instructions:string} }

const dayMonth = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const asDate = (day: string) => new Date(`${day}T12:00:00Z`)
/** Codes whose server message is already written for the customer. */
const SHIPPING_CODES = new Set(['REVIEW_CHANGED', 'PRICE_CHANGED', 'SHIPPING_REQUIRED', 'ADDRESS_NOT_FOUND', 'DELIVERY_REQUIRED', 'DELIVERY_SLOT_INVALID', 'DELIVERY_SLOT_FULL', 'OUT_OF_STOCK', 'VARIANT_NOT_FOUND', 'MEMBERS_ONLY'])

export default function ProductCheckout({ item, delivery, gateways, orderPauseNotice = '' }: { orderPauseNotice?: string; item: Item; delivery: Delivery; gateways: CheckoutGatewayChoice[] }) {
  const router = useRouter()
  const [pickup,setPickup]=useState(false)
  const { addresses, error: addressError, reload } = useAddresses()
  const [addressId, setAddressId] = useState(0)
  const [chooser, setChooser] = useState(false)
  const [dialog, setDialog] = useState<{ open: boolean; edit: SavedAddress | null }>({ open: false, edit: null })
  const [days, setDays] = useState(delivery.days)
  const [date, setDate] = useState(() => delivery.days.find((d) => d.slots.some((s) => s.available))?.date || '')
  const [slotId, setSlotId] = useState('')
  const [gatewayRef, setGatewayRef] = useState(() => gateways.find((g) => g.isDefault)?.ref || gateways[0]?.ref || '')
  const [balance, setBalance] = useState(0)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const attempt = useRef<Parameters<typeof startCheckout>[0] | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{ code: string; message: string; needed: number; currency?: string } | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)

  useEffect(() => { let alive = true; fetchWalletBalance(item.currency).then((value) => alive && setBalance(value)); return () => { alive = false } }, [item.currency])
  // Default to the default address once the book loads (or after the chosen one was deleted).
  useEffect(() => {
    if (!addresses?.length) { setAddressId(0); return }
    setAddressId((current) => addresses.some((a) => a.id === current) ? current : (addresses.find((a) => a.isDefault) || addresses[0]).id)
  }, [addresses])
  useEffect(() => { if (error) errorRef.current?.focus() }, [error])

  const address = addresses?.find((a) => a.id === addressId) || null
  const day = days.find((d) => d.date === date) || null
  const slot = day?.slots.find((s) => s.id === slotId && s.available) || null
  const shipping = pickup ? 0 : item.shipping
  const total = item.price + shipping
  const covered = balance >= total
  const locale = 'fa-IR'
  const fmt = (value: number) => money(value, item.currency, locale)

  const missing = useMemo(() => {
    if (orderPauseNotice) return orderPauseNotice
    if (!item.inStock) return 'این کالا ناموجود است'
    if (pickup) return ''
    if (!address) return 'یک آدرس تحویل انتخاب کنید'
    if (delivery.enabled && days.length && !slot) return 'زمان ارسال را انتخاب کنید'
    if (delivery.enabled && !days.length) return 'در حال حاضر زمان ارسالی برای انتخاب وجود ندارد'
    return ''
  }, [orderPauseNotice, item.inStock, address, delivery.enabled, days.length, slot, pickup])

  async function refreshSchedule() {
    const response = await fetch('/api/delivery/schedule', { cache: 'no-store' }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (response?.ok && Array.isArray(body?.days)) setDays(body.days)
  }

  const checkoutInput: Parameters<typeof startCheckout>[0] = {

        productId: item.productId, variantId: item.variantId || undefined, addressId: pickup ? undefined : address?.id, shippingMode:pickup ? 'PICKUP' : 'SHIP',
        delivery: !pickup && slot && day ? { date: day.date, slotId: slot.id } : undefined, gatewayRef: gatewayRef || undefined,
      }

  async function pay(fingerprint: string) {
    if (missing || (!pickup && !address) || inFlight.current || pending) return
    attempt.current = { ...checkoutInput, expectedReview: fingerprint }
    await submitAttempt()
  }

  async function submitAttempt() {
    if (inFlight.current || !attempt.current) return
    inFlight.current = true
    setBusy(true); setError(null)
    try {
      const result = await startCheckout(attempt.current)
      if (result.ok) {
        setPending(false); attempt.current = null
        if (!result.paid && result.paymentUrl) window.location.href = result.paymentUrl
        else if (result.invoiceNumber) router.push(`/payment/result?invoice=${encodeURIComponent(result.invoiceNumber)}`)
        else if (result.invoiceUrl) router.push(result.invoiceUrl)
        else router.push(`/dashboard/orders/${result.orderId}`)
        return
      }
      if (result.unresolved) { setPending(true); return }
      setPending(false); attempt.current = null
      if (result.code === 'DELIVERY_SLOT_FULL' || result.code === 'DELIVERY_SLOT_INVALID') { setSlotId(''); await refreshSchedule() }
      if (result.code === 'ADDRESS_NOT_FOUND') await reload()
      setError({ code: result.code, message: result.message, needed: result.needed, currency: result.currency })
    } catch {
      setPending(true)
    } finally { inFlight.current = false; setBusy(false) }
  }

  return <div className="sh-checkout" dir="rtl">
    <ol className="sh-steps" aria-label="مراحل خرید">
      <li className="is-done"><Link href={`/products/${item.slug}`}>انتخاب کالا</Link></li>
      <li className="is-current" aria-current="step">آدرس و زمان ارسال</li>
      <li>پرداخت</li>
    </ol>

    <div className="sh-checkout-grid">
      <div className="sh-checkout-main">
 {delivery.pickup?.enabled&&<section className="sh-panel"><h2>دریافت سفارش</h2><label className="sh-check"><input type="checkbox" checked={pickup} onChange={e=>setPickup(e.target.checked)}/>تحویل حضوری از فروشگاه، بدون هزینهٔ ارسال</label>{pickup&&<><p>{delivery.pickup.address}</p><p>{delivery.pickup.instructions}</p><p>پس از آماده‌شدن سفارش، کد تحویل به موبایل حساب شما پیامک می‌شود.</p></>}</section>}
        <section className="sh-panel" aria-labelledby="sh-address-title" hidden={pickup}>
          <header className="sh-panel-head">
            <h2 id="sh-address-title">آدرس تحویل سفارش</h2>
            {addresses && addresses.length > 0 && <button type="button" className="sh-link" aria-expanded={chooser} aria-controls="sh-address-list" onClick={() => setChooser((open) => !open)}>{chooser ? 'بستن' : 'تغییر یا ویرایش آدرس'}</button>}
          </header>
          {addressError && <p className="sh-notice is-error" role="alert">{addressError}</p>}
          {addresses === null ? <div className="sh-skeleton" role="status" aria-busy="true" aria-label="در حال بارگذاری آدرس‌ها" /> : addresses.length === 0 ? <div className="sh-empty is-compact">
            <p>برای ارسال این کالا یک آدرس ثبت کنید. آدرس در <Link href="/dashboard/addresses">آدرس‌های من</Link> ذخیره می‌شود و دفعهٔ بعد فقط انتخابش می‌کنید.</p>
            <button type="button" className="sh-btn sh-btn-primary" onClick={() => setDialog({ open: true, edit: null })}>+ افزودن آدرس</button>
          </div> : !chooser && address ? <div className="sh-selected-address">
            <span className="sh-pin" aria-hidden="true" />
            <div><b>{address.title}</b><AddressSummary address={address} /></div>
          </div> : <div id="sh-address-list">
            <ul className="sh-address-options" role="radiogroup" aria-label="انتخاب آدرس">
              {addresses.map((a) => <li key={a.id}>
                <label className={`sh-option${a.id === addressId ? ' is-selected' : ''}`}>
                  <input type="radio" name="address" checked={a.id === addressId} onChange={() => { setAddressId(a.id); setChooser(false) }} />
                  <div><b>{a.title}{a.isDefault && <span className="sh-badge">پیش‌فرض</span>}</b><AddressSummary address={a} /></div>
                </label>
                <button type="button" className="sh-link sh-option-edit" onClick={() => setDialog({ open: true, edit: a })}>ویرایش</button>
              </li>)}
            </ul>
            <button type="button" className="sh-btn sh-btn-ghost" onClick={() => setDialog({ open: true, edit: null })}>+ افزودن آدرس جدید</button>
          </div>}
        </section>

        <section className="sh-panel" aria-labelledby="sh-time-title" hidden={pickup}>
          <header className="sh-panel-head">
            <h2 id="sh-time-title">زمان ارسال</h2>
            {slot && day && <span className="sh-muted">{fullDate.format(asDate(day.date))} · ساعت {slot.label}</span>}
          </header>
          {!delivery.enabled ? <p className="sh-muted">سفارش پس از پردازش در اولین فرصت ارسال می‌شود و کد رهگیری در بخش سفارش‌ها نمایش داده می‌شود.</p>
            : !days.length ? <p className="sh-notice is-error" role="status">فعلاً زمان ارسالی برای انتخاب وجود ندارد؛ کمی بعد دوباره سر بزنید.</p>
              : <>
                <div className="sh-days" role="tablist" aria-label="روز ارسال">
                  {days.map((d) => {
                    const open = d.slots.some((s) => s.available)
                    return <button key={d.date} type="button" role="tab" aria-selected={d.date === date} className="sh-day" disabled={!open} onClick={() => { setDate(d.date); setSlotId('') }}>
                      <span className="sh-day-name">{WEEKDAY_FA[d.weekday]}</span>
                      <span className="sh-day-date">{dayMonth.format(asDate(d.date))}</span>
                      {!open && <span className="sh-day-full">تکمیل</span>}
                    </button>
                  })}
                </div>
                {day && <div className="sh-slots" role="radiogroup" aria-label={`بازهٔ زمانی ${WEEKDAY_FA[day.weekday]}`}>
                  {day.slots.map((s) => <label key={s.id} className={`sh-slot${s.id === slotId ? ' is-selected' : ''}${s.available ? '' : ' is-full'}`}>
                    <input type="radio" name="slot" value={s.id} checked={s.id === slotId} disabled={!s.available} onChange={() => setSlotId(s.id)} />
                    <span className="sh-slot-time">ساعت {s.label}</span>
                    <span className="sh-slot-note">{!s.available ? 'ظرفیت تکمیل' : s.remaining > 0 && s.remaining <= 3 ? `${s.remaining.toLocaleString('fa-IR')} ظرفیت باقی‌مانده` : item.shipping > 0 ? fmt(item.shipping) : 'ارسال رایگان'}</span>
                  </label>)}
                </div>}
              </>}
        </section>

        {gateways.length > 1 && total > balance && <section className="sh-panel" aria-labelledby="sh-pay-title">
          <header className="sh-panel-head"><h2 id="sh-pay-title">روش پرداخت</h2></header>
          <div className="sh-gateways" role="radiogroup" aria-label="درگاه پرداخت">
            {gateways.map((g) => <label key={g.ref} className={`sh-option${g.ref === gatewayRef ? ' is-selected' : ''}`}>
              <input type="radio" name="gateway" checked={g.ref === gatewayRef} onChange={() => setGatewayRef(g.ref)} />
              <div><b>{g.label}</b>{g.feePercent > 0 && <small className="sh-muted">کارمزد {g.feePercent.toLocaleString('fa-IR')}٪</small>}</div>
            </label>)}
          </div>
        </section>}
      </div>

      <aside className="sh-summary" aria-labelledby="sh-summary-title">
        <h2 id="sh-summary-title">خلاصهٔ سفارش</h2>
        <div className="sh-item">
          {item.image ? <img src={item.image} alt="" width={64} height={64} /> : <span className="sh-item-ph" aria-hidden="true" />}
          <div><b>{item.name}</b>{item.variantName && <small>{item.variantName}</small>}</div>
        </div>
        <dl className="sh-totals">
          <div><dt>قیمت کالا</dt><dd>{item.regularPrice > item.price && <s>{fmt(item.regularPrice)}</s>}{fmt(item.price)}</dd></div>
          <div><dt>هزینهٔ ارسال</dt><dd>{shipping > 0 ? fmt(shipping) : <span className="sh-free">رایگان</span>}</dd></div>
          {balance > 0 && <div><dt>از کیف پول</dt><dd>−{fmt(Math.min(balance, total))}</dd></div>}
          <div className="sh-total"><dt>مبلغ قابل پرداخت</dt><dd>{fmt(Math.max(0, total - balance))}</dd></div>
        </dl>
        {pending ? <div className="sh-notice" role="status"><p>نتیجهٔ درخواست قبلی مشخص نیست. بررسی ادامه با همان اطلاعاتی انجام می‌شود که تأیید کردید.</p><button type="button" className="sh-btn sh-btn-primary" disabled={busy} onClick={() => void submitAttempt()}>بررسی و ادامهٔ سفارش قبلی</button> <Link href="/dashboard/orders">سفارش‌های من</Link></div> : <><FinalOrderReview key={JSON.stringify([checkoutInput, item, balance])} request={{ ...checkoutInput, kind: 'product' }} lines={[{ id: item.productId, name: item.name, variantName: item.variantName, quantity: 1, kind: 'PHYSICAL', purchaseInfo: item.purchaseInfo }]} destination={pickup ? `تحویل حضوری: ${delivery.pickup?.address || ''}` : address ? `${address.recipient}؛ ${address.city}؛ ${address.address}` : ''} schedule={!pickup && slot && day ? `${fullDate.format(asDate(day.date))}؛ ساعت ${slot.label}` : ''} disabled={!!missing} busy={busy} onConfirm={fingerprint => void pay(fingerprint)} />
        {missing && <p className="sh-muted sh-center">{missing}</p>}</>}
        <p className="sh-fineprint">{pickup?'کالا پس از پرداخت و آماده‌سازی، با کد تحویل به شما داده می‌شود.':'با ثبت سفارش، زمان ارسال برای شما رزرو می‌شود. سفارش پرداخت‌نشده پس از دو ساعت آزاد می‌شود.'}</p>
        <div ref={errorRef} tabIndex={-1} className="sh-error-slot">
          {error && (SHIPPING_CODES.has(error.code) ? <p className="sh-notice is-error" role="alert">{error.message}</p> : <CheckoutError code={error.code} message={error.message} needed={error.needed} currency={error.currency || item.currency} />)}
        </div>
      </aside>
    </div>

    <AddressDialog open={dialog.open} initial={dialog.edit} onClose={() => setDialog({ open: false, edit: null })} onSaved={async (saved) => {
      setDialog({ open: false, edit: null }); await reload(); setAddressId(saved.id); setChooser(false)
    }} />
  </div>
}
