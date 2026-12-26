'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter } from '@/platform/routing/navigation'
import FinalOrderReview from './FinalOrderReview'
import CheckoutError from '@/components/CheckoutError'
import { AddressDialog, AddressSummary, addressTitle, useAddresses, type SavedAddress } from '@/components/store/AddressBook'
import { fetchWalletBalance, money, startCheckout, type CheckoutGatewayChoice } from '@/modules/checkout/ui/client'
import type { ScheduleDay } from '@/modules/shipping/domain/shipping'
import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { checkoutDeliveryCalendar, deliveryDate, deliverySlotLabel, deliveryWeekday } from '@/modules/checkout/ui/delivery-language'
import { checkoutCopyLanguage, checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'
import { paymentResultTarget, type PaymentResultLocale } from '@/modules/billing/domain/payment-result'

type Item = {
  productId: number; name: string; image: string; variantId: number | null; variantName: string; inStock: boolean
  purchaseInfo?: import('@/modules/store/domain/purchase-info').PurchaseInfo
  currency: string; price: number; regularPrice: number; shipping: number
}
type Delivery = { enabled: boolean; days: ScheduleDay[]; pickup?: {enabled:boolean;address:string;instructions:string} }

const SHIPPING_ERRORS = new Map([
  ['REVIEW_CHANGED', 'The order details changed. Review them again.'],
  ['PRICE_CHANGED', 'The price changed. Review the current price.'],
  ['SHIPPING_REQUIRED', 'Choose a delivery method.'],
  ['ADDRESS_NOT_FOUND', 'That address is no longer available. Choose another address.'],
  ['DELIVERY_REQUIRED', 'Choose a delivery time.'],
  ['DELIVERY_SLOT_INVALID', 'That delivery time is no longer available. Choose another time.'],
  ['DELIVERY_SLOT_FULL', 'That delivery time is fully booked. Choose another time.'],
  ['OUT_OF_STOCK', 'This item is out of stock.'],
  ['VARIANT_NOT_FOUND', 'This variant is no longer available.'],
  ['MEMBERS_ONLY', 'This item is available to members only.'],
])

export default function ProductCheckout({ item, delivery, gateways, productPath, orderPauseNotice = '', locale, resultLocale = locale, copy }: { orderPauseNotice?: string; item: Item; delivery: Delivery; gateways: CheckoutGatewayChoice[]; productPath: string; locale: StoreCheckoutLocale; resultLocale?: PaymentResultLocale; copy?: CheckoutCopy }) {
  const L = checkoutText(locale, copy)
  const { numbers: numberLocale, direction } = checkoutCopyLanguage(locale, copy)
  const displayLocale = copy?.language ?? locale
  const { full: fullDate, dayMonth } = checkoutDeliveryCalendar(displayLocale)
  const router = useRouter()
  const [pickup,setPickup]=useState(false)
  const { addresses, error: addressError, reload } = useAddresses(locale, copy)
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
  const fmt = (value: number) => money(value, item.currency, numberLocale)
  const shippingError = error ? SHIPPING_ERRORS.get(error.code) : undefined
  const scheduledTime = slot && day ? `${fullDate.format(deliveryDate(day.date))}${L('؛ ساعت ', ' · ')}${deliverySlotLabel(slot.label, locale)}` : ''

  function missingDetail() {
    if (orderPauseNotice) return orderPauseNotice
    if (!item.inStock) return L('این کالا ناموجود است', 'This item is out of stock.')
    if (pickup) return ''
    if (!address) return L('یک آدرس تحویل انتخاب کنید', 'Choose a delivery address.')
    if (delivery.enabled && days.length && !slot) return L('زمان ارسال را انتخاب کنید', 'Choose a delivery time.')
    if (delivery.enabled && !days.length) return L('در حال حاضر زمان ارسالی برای انتخاب وجود ندارد', 'No delivery times are available.')
    return ''
  }
  const missing = missingDetail()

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
      const result = await startCheckout(attempt.current, resultLocale)
      if (result.ok) {
        setPending(false); attempt.current = null
        if (!result.paid && result.paymentUrl) window.location.href = result.paymentUrl
        else if (result.invoiceNumber) router.push(paymentResultTarget({ invoice: result.invoiceNumber, locale: resultLocale === 'fa' ? undefined : resultLocale }).href)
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

  return <div className="sh-checkout" dir={direction}>
    <ol className="sh-steps" aria-label={L('مراحل خرید', 'Checkout steps')}>
      <li className="is-done"><Link href={productPath}>{L('انتخاب کالا', 'Product')}</Link></li>
      <li className="is-current" aria-current="step">{L('آدرس و زمان ارسال', 'Delivery address and time')}</li>
      <li>{L('پرداخت', 'Payment')}</li>
    </ol>

    <div className="sh-checkout-grid">
      <div className="sh-checkout-main">
        {delivery.pickup?.enabled && <section className="sh-panel" aria-labelledby="sh-pickup-title">
          <h2 id="sh-pickup-title">{L('دریافت سفارش', 'Order pickup')}</h2>
          <label className="sh-check"><input type="checkbox" checked={pickup} onChange={e => setPickup(e.target.checked)} />{L('تحویل حضوری از فروشگاه، بدون هزینهٔ ارسال', 'Pick up at the store with free delivery')}</label>
          {pickup && <><p>{delivery.pickup.address}</p><p>{delivery.pickup.instructions}</p><p>{L('پس از آماده‌شدن سفارش، کد تحویل به موبایل حساب شما پیامک می‌شود.', 'We will text your pickup code when the order is ready.')}</p></>}
        </section>}
        <section className="sh-panel" aria-labelledby="sh-address-title" hidden={pickup}>
          <header className="sh-panel-head">
            <h2 id="sh-address-title">{L('آدرس تحویل سفارش', 'Delivery address')}</h2>
            {addresses && addresses.length > 0 && <button type="button" className="sh-link" aria-expanded={chooser} aria-controls={chooser ? 'sh-address-list' : undefined} onClick={() => setChooser((open) => !open)}>{chooser ? L('بستن', 'Close') : L('تغییر یا ویرایش آدرس', 'Change or edit address')}</button>}
          </header>
          {addressError && <p className="sh-notice is-error" role="alert">{addressError}</p>}
          {addresses === null ? <div className="sh-skeleton" role="status" aria-busy="true" aria-label={L('در حال بارگذاری آدرس‌ها', 'Loading addresses')} /> : addresses.length === 0 ? <div className="sh-empty is-compact">
            <p>{L('برای ارسال این کالا یک آدرس ثبت کنید. آدرس در ', 'Add a delivery address. It will be saved in ')}<Link href="/dashboard/addresses">{L('آدرس‌های من', 'My addresses')}</Link>{L(' ذخیره می‌شود و دفعهٔ بعد فقط انتخابش می‌کنید.', '.')}</p>
            <button type="button" className="sh-btn sh-btn-primary" onClick={() => setDialog({ open: true, edit: null })}>{L('+ افزودن آدرس', '+ Add address')}</button>
          </div> : !chooser && address ? <div className="sh-selected-address">
            <span className="sh-pin" aria-hidden="true" />
            <div><b>{addressTitle(address.title, locale)}</b><AddressSummary address={address} locale={locale} copy={copy} /></div>
          </div> : <div id="sh-address-list">
            <ul className="sh-address-options" role="radiogroup" aria-label={L('انتخاب آدرس', 'Choose an address')}>
              {addresses.map((a) => <li key={a.id}>
                <label className={`sh-option${a.id === addressId ? ' is-selected' : ''}`}>
                  <input type="radio" name="address" checked={a.id === addressId} onChange={() => { setAddressId(a.id); setChooser(false) }} />
                  <div><b>{addressTitle(a.title, locale)}{a.isDefault && <span className="sh-badge">{L('پیش‌فرض', 'Default')}</span>}</b><AddressSummary address={a} locale={locale} copy={copy} /></div>
                </label>
                <button type="button" className="sh-link sh-option-edit" onClick={() => setDialog({ open: true, edit: a })}>{L('ویرایش', 'Edit')}</button>
              </li>)}
            </ul>
            <button type="button" className="sh-btn sh-btn-ghost" onClick={() => setDialog({ open: true, edit: null })}>{L('+ افزودن آدرس جدید', '+ Add a new address')}</button>
          </div>}
        </section>

        <section className="sh-panel" aria-labelledby="sh-time-title" hidden={pickup}>
          <header className="sh-panel-head">
            <h2 id="sh-time-title">{L('زمان ارسال', 'Delivery time')}</h2>
            {scheduledTime && <span className="sh-muted">{scheduledTime}</span>}
          </header>
          {!delivery.enabled ? <p className="sh-muted">{L('سفارش پس از پردازش در اولین فرصت ارسال می‌شود و کد رهگیری در بخش سفارش‌ها نمایش داده می‌شود.', 'We will ship your order after processing. Find the tracking number in your orders.')}</p>
            : !days.length ? <p className="sh-notice is-error" role="status">{L('فعلاً زمان ارسالی برای انتخاب وجود ندارد؛ کمی بعد دوباره سر بزنید.', 'No delivery times are available. Check again later.')}</p>
              : <>
                <div className="sh-days" role="group" aria-label={L('روز ارسال', 'Delivery day')}>
                  {days.map((d) => {
                    const open = d.slots.some((s) => s.available)
                    return <button key={d.date} type="button" aria-pressed={d.date === date} className="sh-day" disabled={!open} onClick={() => { setDate(d.date); setSlotId('') }}>
                      <span className="sh-day-name">{deliveryWeekday(d, displayLocale)}</span>
                      <span className="sh-day-date">{dayMonth.format(deliveryDate(d.date))}</span>
                      {!open && <span className="sh-day-full">{L('تکمیل', 'Full')}</span>}
                    </button>
                  })}
                </div>
                {day && <div className="sh-slots" role="radiogroup" aria-label={`${L('بازهٔ زمانی', 'Delivery times for')} ${deliveryWeekday(day, displayLocale)}`}>
                  {day.slots.map((s) => <label key={s.id} className={`sh-slot${s.id === slotId ? ' is-selected' : ''}${s.available ? '' : ' is-full'}`}>
                    <input type="radio" name="slot" value={s.id} checked={s.id === slotId} disabled={!s.available} onChange={() => setSlotId(s.id)} />
                    <span className="sh-slot-time">{L('ساعت ', '')}{deliverySlotLabel(s.label, locale)}</span>
                    <span className="sh-slot-note">{!s.available ? L('ظرفیت تکمیل', 'Fully booked') : s.remaining > 0 && s.remaining <= 3 ? `${s.remaining.toLocaleString(numberLocale)} ${L('ظرفیت باقی‌مانده', 'left')}` : item.shipping > 0 ? fmt(item.shipping) : L('ارسال رایگان', 'Free shipping')}</span>
                  </label>)}
                </div>}
              </>}
        </section>

        {gateways.length > 1 && total > balance && <section className="sh-panel" aria-labelledby="sh-pay-title">
          <header className="sh-panel-head"><h2 id="sh-pay-title">{L('روش پرداخت', 'Payment method')}</h2></header>
          <div className="sh-gateways" role="radiogroup" aria-label={L('درگاه پرداخت', 'Payment gateway')}>
            {gateways.map((g) => <label key={g.ref} className={`sh-option${g.ref === gatewayRef ? ' is-selected' : ''}`}>
              <input type="radio" name="gateway" checked={g.ref === gatewayRef} onChange={() => setGatewayRef(g.ref)} />
              <div><b>{g.label}</b>{g.feePercent > 0 && <small className="sh-muted">{L('کارمزد', 'Fee')} {g.feePercent.toLocaleString(numberLocale)}{L('٪', '%')}</small>}</div>
            </label>)}
          </div>
        </section>}
      </div>

      <aside className="sh-summary" aria-labelledby="sh-summary-title">
        <h2 id="sh-summary-title">{L('خلاصهٔ سفارش', 'Order summary')}</h2>
        <div className="sh-item">
          {item.image ? <img src={item.image} alt="" width={64} height={64} /> : <span className="sh-item-ph" aria-hidden="true" />}
          <div><b>{item.name}</b>{item.variantName && <small>{item.variantName}</small>}</div>
        </div>
        <dl className="sh-totals">
          <div><dt>{L('قیمت کالا', 'Item price')}</dt><dd>{item.regularPrice > item.price && <s>{fmt(item.regularPrice)}</s>}{fmt(item.price)}</dd></div>
          <div><dt>{L('هزینهٔ ارسال', 'Delivery cost')}</dt><dd>{shipping > 0 ? fmt(shipping) : <span className="sh-free">{L('رایگان', 'Free')}</span>}</dd></div>
          {balance > 0 && <div><dt>{L('از کیف پول', 'From wallet')}</dt><dd>−{fmt(Math.min(balance, total))}</dd></div>}
          <div className="sh-total"><dt>{L('مبلغ قابل پرداخت', 'Amount due')}</dt><dd>{fmt(Math.max(0, total - balance))}</dd></div>
        </dl>
        {pending ? <div className="sh-notice" role="status">
          <p>{L('نتیجهٔ درخواست قبلی مشخص نیست. بررسی ادامه با همان اطلاعاتی انجام می‌شود که تأیید کردید.', 'We could not verify the previous request. Checking again uses the details you already confirmed.')}</p>
          <button type="button" className="sh-btn sh-btn-primary" disabled={busy} onClick={() => void submitAttempt()}>{L('بررسی و ادامهٔ سفارش قبلی', 'Check and continue the previous order')}</button> <Link href="/dashboard/orders">{L('سفارش‌های من', 'My orders')}</Link>
        </div> : <><FinalOrderReview
          key={JSON.stringify([checkoutInput, item, balance])}
          locale={locale}
          copy={copy}
          request={{ ...checkoutInput, kind: 'product' }}
          lines={[{ id: item.productId, name: item.name, variantName: item.variantName, quantity: 1, kind: 'PHYSICAL', purchaseInfo: item.purchaseInfo }]}
          destination={pickup ? L('تحویل حضوری: ', 'Store pickup: ') + (delivery.pickup?.address || '') : address ? [address.recipient, address.city, address.address].join(L('؛ ', ', ')) : ''}
          schedule={pickup ? '' : scheduledTime}
          disabled={!!missing}
          busy={busy}
          onConfirm={fingerprint => void pay(fingerprint)}
        />
        {missing && <p className="sh-muted sh-center">{missing}</p>}</>}
        <p className="sh-fineprint">{pickup ? L('کالا پس از پرداخت و آماده‌سازی، با کد تحویل به شما داده می‌شود.', 'Use your pickup code to collect your paid order when it is ready.') : L('با ثبت سفارش، زمان ارسال برای شما رزرو می‌شود. سفارش پرداخت‌نشده پس از دو ساعت آزاد می‌شود.', 'Placing the order reserves the delivery time. Unpaid reservations expire after two hours.')}</p>
        <div ref={errorRef} tabIndex={-1} className="sh-error-slot">
          {error && (shippingError ? <p className="sh-notice is-error" role="alert">{L(error.message, shippingError)}</p> : <CheckoutError code={error.code} message={error.message} needed={error.needed} currency={error.currency || item.currency} />)}
        </div>
      </aside>
    </div>

    <AddressDialog locale={locale} copy={copy} open={dialog.open} initial={dialog.edit} onClose={() => setDialog({ open: false, edit: null })} onSaved={async (saved) => {
      setDialog({ open: false, edit: null }); await reload(); setAddressId(saved.id); setChooser(false)
    }} />
  </div>
}
