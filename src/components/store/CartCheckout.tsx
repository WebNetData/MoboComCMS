'use client'

import FinalOrderReview from './FinalOrderReview'
import CheckoutClubRewards from './CheckoutClubRewards'
import GiftOptions, { type GiftChoice } from './GiftOptions'
import { checkoutDestination, checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'
import { storeCheckoutLanguagePath, type StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { checkoutDeliveryCalendar, deliveryDate as asDate, deliverySlotLabel, deliveryWeekday } from '@/modules/checkout/ui/delivery-language'
import { checkoutCopyLanguage, checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'
import { paymentResultTarget, type PaymentResultLocale } from '@/modules/billing/domain/payment-result'


import { useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter } from '@/platform/routing/navigation'
import CheckoutError from '@/components/CheckoutError'
import { AddressDialog, AddressSummary, addressTitle, useAddresses, type SavedAddress } from '@/components/store/AddressBook'
import { Amount } from '@/components/store/CartPage'
import { StoreIcon } from '@/components/store/StoreIcons'
import { fetchWalletBalance, type CheckoutGatewayChoice } from '@/modules/checkout/ui/client'
import { checkoutCart, type Cart } from '@/modules/store/ui/cart-client'
import type { ScheduleDay } from '@/modules/shipping/domain/shipping'
import { useCarrierQuotes, type CarrierOption } from './useCarrierQuotes'

type Delivery = { enabled: boolean; days: ScheduleDay[]; pickup?: {enabled:boolean;address:string;instructions:string} }
const ZONE_FA: Record<string, string> = { city: 'درون‌شهری', province: 'درون‌استانی', country: 'برون‌استانی' }
const ZONE_EN: Record<string, string> = { city: 'Local', province: 'Within the province', country: 'Outside the province' }

/** Codes whose server message is already written for the customer. */
const PLAIN_CODES = new Set(['NETWORK_ERROR', 'CHECKOUT_RESPONSE_INVALID', 'REVIEW_CHANGED', 'PRICE_CHANGED', 'NO_CARRIER', 'CARRIER_UNAVAILABLE', 'SHIPPING_REQUIRED', 'ADDRESS_NOT_FOUND', 'DELIVERY_REQUIRED', 'DELIVERY_SLOT_INVALID', 'DELIVERY_SLOT_FULL', 'OUT_OF_STOCK', 'VARIANT_NOT_FOUND', 'MEMBERS_ONLY', 'QUANTITY_LIMIT', 'CART_EMPTY', 'CART_BLOCKED', 'CART_FULL', 'MIXED_CURRENCY', 'PRODUCT_NOT_FOUND', 'VARIANT_REQUIRED', 'GIFT_INVALID', 'GIFT_UNAVAILABLE', 'GIFT_WRAP_UNAVAILABLE'])
const PROMO_MESSAGES: Record<string, string> = {
  PROMOTION_INVALID: 'کد تخفیف نامعتبر است', PROMOTION_NOT_FOUND: 'کد تخفیف پیدا نشد', PROMOTION_INACTIVE: 'این کد تخفیف فعال نیست یا منقضی شده',
  PROMOTION_SCOPE: 'این کد برای این سفارش قابل استفاده نیست', PROMOTION_MINIMUM: 'مبلغ سفارش به حداقل لازم برای این کد نرسیده', PROMOTION_EXHAUSTED: 'ظرفیت استفاده از این کد تمام شده',
  PROMOTION_USER_LIMIT: 'سهم شما از این کد تخفیف تمام شده', PROMOTION_MEMBERS_ONLY: 'این کد مخصوص اعضای ویژه است',
}

/** Cart checkout: delivery address and time (for physical items), discount code, payment. */
export default function CartCheckout({ quotation, cart, delivery, gateways, giftOptions, orderPauseNotice = '', surface = 'public', locale = 'fa', cartLocale = locale, copy }: { quotation?: { token: string; fingerprint: string }; orderPauseNotice?: string; giftOptions?: { enabled: boolean; wrapEnabled: boolean }; surface?: CheckoutSurface; cart: Cart; delivery: Delivery; gateways: CheckoutGatewayChoice[]; locale?: StoreCheckoutLocale; cartLocale?: PaymentResultLocale; copy?: CheckoutCopy }) {
  const L = checkoutText(locale, copy)
  const presentation = checkoutCopyLanguage(locale, copy)
  const displayLocale = copy?.language ?? locale
  const formatNumber = (number: number) => number.toLocaleString(presentation.numbers)
  const { full: longDate, dayMonth } = checkoutDeliveryCalendar(displayLocale)
  const weekday = (day: ScheduleDay) => deliveryWeekday(day, displayLocale)
  const [quotationReviewed, setQuotationReviewed] = useState(false)
  const router = useRouter()
  const counted = useRef(false)
  useEffect(() => {
    if (counted.current) return
    counted.current = true
    void fetch('/api/analytics/collect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e: 'store.checkout' }), keepalive: true }).catch(() => {})
  }, [])
  const [gift, setGift] = useState<GiftChoice>({ enabled: false, recipient: '', message: '', wrap: false })
  const [pickup,setPickup]=useState(false)
  const physical = cart.hasPhysical && !pickup
  const { addresses, error: addressError, reload } = useAddresses(locale, copy)
  const [addressId, setAddressId] = useState(0)
  const [addressRefreshing, setAddressRefreshing] = useState(false)
  const [chooser, setChooser] = useState(false)
  const [dialog, setDialog] = useState<{ open: boolean; edit: SavedAddress | null }>({ open: false, edit: null })
  const [days, setDays] = useState(delivery.days)
  const [date, setDate] = useState(() => delivery.days.find((d) => d.slots.some((s) => s.available))?.date || '')
  const [slotId, setSlotId] = useState('')
  const [gatewayRef, setGatewayRef] = useState(() => gateways.find((g) => g.isDefault)?.ref || gateways[0]?.ref || '')
  const [code, setCode] = useState('')
  const [codeOpen, setCodeOpen] = useState(false)
  const [balance, setBalance] = useState(0)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const attempt = useRef<{ payload: Parameters<typeof checkoutCart>[0]; quotation: typeof quotation } | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{ code: string; message: string; needed: number; currency?: string } | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const byCarrier = !!cart.shippingByAddress
  const address = addresses?.find((a) => a.id === addressId) || null
  const quoteContext = JSON.stringify([address?.province || '', address?.city || '', address?.lat ?? null, address?.lng ?? null, cart.itemsTotal, cart.currency, cart.bundleOffer?.amountMinor, code.trim(), cart.lines.map((line) => [line.id, line.quantity, line.kind, line.lineTotal])])
  const { carriers, error: carrierError, retry: retryCarriers } = useCarrierQuotes(addressId, physical && byCarrier && !addressRefreshing && !addressError, quoteContext, quotation?.token || '', code.trim())
  const [carrierId, setCarrierId] = useState('')

  useEffect(() => { let alive = true; fetchWalletBalance(cart.currency).then((value) => alive && setBalance(value)); return () => { alive = false } }, [cart.currency])
  useEffect(() => {
    if (!addresses?.length) { setAddressId(0); return }
    setAddressId((current) => addresses.some((a) => a.id === current) ? current : (addresses.find((a) => a.isDefault) || addresses[0]).id)
  }, [addresses])
  useEffect(() => { if (error) errorRef.current?.focus() }, [error])

  useEffect(() => {
    if (!carriers) return
    setCarrierId(current => carriers.options.some(o => o.ok && o.carrierId === current) ? current : (carriers.options.find(o => o.ok)?.carrierId || ''))
  }, [carriers])

  const carrier = carriers?.options.find((o): o is Extract<CarrierOption, { ok: true }> => o.ok && o.carrierId === carrierId) || null
  const needsSchedule = delivery.enabled && (!byCarrier || !!carrier?.scheduled)
  const shippingFee = pickup ? 0 : byCarrier ? carrier?.fee || 0 : cart.shipping
  const awaitingShipping = physical && byCarrier && (!address || addressRefreshing || !!addressError || !!carrierError || !carrier)
  const day = days.find((d) => d.date === date) || null
  const slot = day?.slots.find((s) => s.id === slotId && s.available) || null
  const bundleOffer = !quotation && !code.trim() ? cart.bundleOffer : undefined
  const itemsWithBundle = cart.itemsTotal - (bundleOffer?.discount ?? 0)
  const quotedItemsTotal = physical && byCarrier ? carriers?.itemsTotal ?? itemsWithBundle : itemsWithBundle
  const total = quotedItemsTotal + shippingFee

  const missing = (() => {
    if (quotation && !quotationReviewed) return L('قیمت و شرایط فعلی پیش‌فاکتور را تأیید کنید', 'Confirm the current quotation price and terms.')
    if (orderPauseNotice) return orderPauseNotice
    if (cart.blocked) return L('سبد خرید شما نیاز به بازبینی دارد', 'Review the items in your cart.')
    if (cart.hasPhysical && giftOptions?.enabled && gift.enabled && !gift.recipient.trim()) return L('نام گیرندهٔ هدیه را وارد کنید', 'Enter the gift recipient’s name.')
    if (!physical) return ''
    if (addressRefreshing) return L('در حال تازه‌سازی آدرس…', 'Refreshing the address…')
    if (addressError) return L('برای ادامه، آدرس‌ها را دوباره دریافت کنید', 'Reload your addresses to continue.')
    if (!address) return L('یک آدرس تحویل انتخاب کنید', 'Choose a delivery address.')
    if (byCarrier && carrierError) return code.trim() ? L('کد تخفیف را بررسی یا پاک کنید و هزینهٔ ارسال را دوباره دریافت کنید', 'Check or remove your promo code and get delivery costs again.') : L('برای ادامه، هزینهٔ ارسال را دوباره دریافت کنید', 'Get delivery costs again to continue.')
    if (byCarrier && !carriers) return L('در حال محاسبهٔ هزینهٔ ارسال…', 'Calculating delivery costs…')
    if (byCarrier && !carrier) return L('روش ارسال را انتخاب کنید', 'Choose a delivery method.')
    if (needsSchedule && !days.length) return L('در حال حاضر زمان ارسالی برای انتخاب وجود ندارد', 'No delivery times are available.')
    if (needsSchedule && !slot) return L('زمان ارسال را انتخاب کنید', 'Choose a delivery time.')
    return ''
  })()

  async function refreshSchedule() {
    const response = await fetch('/api/delivery/schedule', { cache: 'no-store' }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (response?.ok && Array.isArray(body?.days)) setDays(body.days)
  }

  const checkoutInput: Parameters<typeof checkoutCart>[0] = {

        shippingMode: pickup ? 'PICKUP' : 'SHIP',
        gift: cart.hasPhysical && giftOptions?.enabled && gift.enabled ? { ...gift, wrap: giftOptions.wrapEnabled && gift.wrap } : undefined,
        surface: surface === 'dashboard' ? 'dashboard' : undefined,
        addressId: physical && address ? address.id : undefined,
        delivery: physical && needsSchedule && slot && day ? { date: day.date, slotId: slot.id } : undefined,
        carrierId: physical && byCarrier && carrier ? carrier.carrierId : undefined,
        expectedShipping: physical && byCarrier && carrier && carriers ? { carrierId: carrier.carrierId, feeMinor: carrier.feeMinor, currency: cart.currency, revision: carriers.revision } : undefined,
        gatewayRef: gatewayRef || undefined,
        discountCode: code.trim() || undefined,
      }
  const reviewRequest = { ...checkoutInput, ...(quotation ? { quotationToken: quotation.token, quotationFingerprint: quotation.fingerprint } : {}) }

  async function pay(fingerprint: string, dispatchChoice?: Parameters<typeof checkoutCart>[0]['dispatchChoice'], storeOption?: Parameters<typeof checkoutCart>[0]['storeOption']) {
    if (missing || inFlight.current || pending) return
    attempt.current = { payload: { ...checkoutInput, expectedReview: fingerprint, dispatchChoice, storeOption }, quotation: quotation ? { ...quotation } : undefined }
    await submitAttempt()
  }

  async function submitAttempt() {
    if (inFlight.current || !attempt.current) return
    inFlight.current = true
    setBusy(true); setError(null)
    try {
      const resultLocale = surface === 'public' ? cartLocale : undefined
      const result = await checkoutCart(attempt.current.payload, attempt.current.quotation, resultLocale)
      if (result.ok) {
        setPending(false); attempt.current = null
        const destination = result.paid && result.invoiceNumber && resultLocale && resultLocale !== 'fa'
          ? paymentResultTarget({ invoice: result.invoiceNumber, locale: resultLocale }).href
          : (result.invoiceNumber || result.paymentUrl || result.invoiceUrl ? checkoutDestination(result, surface) : '') || `/dashboard/orders/${result.orderId}`
        if (destination) {
          if (surface === 'dashboard' || (!result.paid && result.paymentUrl)) window.location.assign(destination)
          else router.push(destination)
        }
        return
      }
      if (result.unresolved) { setPending(true); return }
      setPending(false); attempt.current = null
      if (result.code === 'DELIVERY_SLOT_FULL' || result.code === 'DELIVERY_SLOT_INVALID') { setSlotId(''); await refreshSchedule() }
      if (result.code === 'ADDRESS_NOT_FOUND') await reload()
      if (result.code === 'CARRIER_UNAVAILABLE' || result.code === 'NO_CARRIER') { setCarrierId(''); retryCarriers() }
      if (PROMO_MESSAGES[result.code]) setCodeOpen(true)
      setError({ code: result.code, message: PROMO_MESSAGES[result.code] || result.message, needed: result.needed, currency: result.currency })
    } catch {
      setPending(true)
    } finally { inFlight.current = false; setBusy(false) }
  }

  const plain = error && (PLAIN_CODES.has(error.code) || PROMO_MESSAGES[error.code])

  return <div className="sh-checkout sx-checkout" dir={presentation.direction}>
    <ol className="sh-steps" aria-label={L('مراحل خرید', 'Checkout steps')}>
      <li className="is-done"><Link href={quotation ? `/quote/${quotation.token}` : storeCheckoutLanguagePath(checkoutPath('/cart', surface), cartLocale)}>{quotation ? L('پیش‌فاکتور', 'Quotation') : L('سبد خرید', 'Cart')}</Link></li>
      <li className="is-current" aria-current="step">{physical ? L('آدرس و زمان ارسال', 'Delivery address and time') : L('بازبینی سفارش', 'Review order')}</li>
      <li>{L('پرداخت', 'Payment')}</li>
    </ol>

    <div className="sh-checkout-grid">
      <div className="sh-checkout-main">
        {cart.hasPhysical && giftOptions?.enabled && <GiftOptions locale={locale} copy={copy} value={gift} onChange={setGift} wrapEnabled={giftOptions.wrapEnabled} disabled={busy} />}
        {cart.hasPhysical && delivery.pickup?.enabled && <section className="sh-panel" aria-labelledby="sh-pickup-title"><h2 id="sh-pickup-title">{L('دریافت سفارش', 'Order pickup')}</h2><label className="sh-check"><input type="checkbox" checked={pickup} onChange={event=>setPickup(event.target.checked)}/>{L('تحویل حضوری از فروشگاه، بدون هزینهٔ ارسال', 'Pick up at the store with free delivery')}</label>{pickup&&<><p>{delivery.pickup.address}</p><p>{delivery.pickup.instructions}</p><p>{L('پس از پرداخت و آماده‌شدن سفارش، پیامک کد تحویل ارسال می‌شود. موبایل حساب خود را پیش از پرداخت ثبت کنید.', 'We will text your pickup code when your paid order is ready. Add your mobile number before paying.')}</p></>}</section>}
        {physical && <section className="sh-panel" aria-labelledby="sh-address-title">
          <header className="sh-panel-head">
            <h2 id="sh-address-title">{L('آدرس تحویل سفارش', 'Delivery address')}</h2>
            {addresses && addresses.length > 0 && <button type="button" className="sh-link" aria-expanded={chooser} aria-controls="sh-address-list" onClick={() => setChooser((open) => !open)}>{chooser ? L('بستن', 'Close') : L('تغییر یا ویرایش آدرس', 'Change or edit address')}</button>}
          </header>
          {addressError && <div className="sh-notice is-error" role="alert"><p>{addressError}</p><button type="button" className="sh-btn" onClick={() => void reload()}>{L('دریافت دوبارهٔ آدرس‌ها', 'Reload addresses')}</button></div>}
          {addresses === null ? <div className="sh-skeleton" role="status" aria-busy="true" aria-label={L('در حال بارگذاری آدرس‌ها', 'Loading addresses')} /> : addresses.length === 0 ? <div className="sh-empty is-compact">
            <p>{L('برای ارسال سفارش یک آدرس ثبت کنید. آدرس در ', 'Add a delivery address. It will be saved in ')}<Link href="/dashboard/addresses">{L('آدرس‌های من', 'My addresses')}</Link>{L(' ذخیره می‌شود.', '.')}</p>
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
        </section>}

        {physical && byCarrier && address && <section className="sh-panel" aria-labelledby="sh-carrier-title">
          <header className="sh-panel-head">
            <h2 id="sh-carrier-title">{L('روش ارسال', 'Delivery method')}</h2>
            {carriers && <span className="sh-muted">{L('وزن مرسوله حدود', 'Package weighs about')} {formatNumber(Math.ceil(carriers.weightGrams / 100) / 10)} {L('کیلوگرم', 'kg')} · {address.city}</span>}
          </header>
          {carrierError ? <div className="sh-notice is-error" role="alert"><p>{carrierError}</p><button type="button" className="sh-btn" onClick={retryCarriers}>{L('دریافت دوبارهٔ هزینهٔ ارسال', 'Get delivery costs again')}</button></div> : !carriers ? <div className="sh-skeleton" role="status" aria-busy="true" aria-label={L('در حال محاسبهٔ هزینهٔ ارسال', 'Calculating delivery costs')} /> : !carriers.options.some((o) => o.ok) ? <p className="sh-notice is-error" role="status">{L('برای این آدرس روش ارسالی در دسترس نیست. آدرس دیگری انتخاب کنید یا با پشتیبانی تماس بگیرید.', 'Delivery is unavailable for this address. Choose another address or contact support.')}</p>
            : <div className="sh-carriers" role="radiogroup" aria-label={L('روش ارسال', 'Delivery method')}>
              {carriers.options.map((o) => o.ok ? <label key={o.carrierId} className={`sh-option sh-carrier${o.carrierId === carrierId ? ' is-selected' : ''}`}>
                <input type="radio" name="carrier" checked={o.carrierId === carrierId} onChange={() => { setCarrierId(o.carrierId); setSlotId('') }} />
                <div className="sh-carrier-body">
                  <b>{o.name}</b>
                <small className="sh-muted">{o.scheduled ? L('تحویل در روز و ساعت انتخابی', 'Delivery at your selected time') : L('تحویل {estimate}', 'Delivery {estimate}').replace('{estimate}', () => o.eta)} · {L(ZONE_FA[o.zone] || o.zone, ZONE_EN[o.zone] || o.zone)}{o.areaLabel ? ` · ${o.areaLabel}` : ''}{o.note ? ` · ${o.note}` : ''}</small>
                </div>
                <span className={`sh-carrier-fee${o.collect || o.remainingRial ? ' is-detail' : ''}`}>
                  {o.collect ? <>
                    <span className="sh-collect">{L('کرایهٔ حمل جداگانه هنگام تحویل', 'Shipping is paid separately on delivery')}</span>
                    {o.fee > 0 && <small className="sh-free-by">{L('هزینهٔ بسته‌بندی/خدمات هنگام ثبت:', 'Packaging and service fee when placing your order:')} <Amount value={o.fee} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></small>}
                  </> : o.fee > 0 ? <Amount value={o.fee} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /> : <span className="sh-free">{L('رایگان', 'Free')}</span>}
                  {o.freeBy && <small className="sh-free-by" dir="auto">{o.freeBy}</small>}
                  {!o.collect && o.remainingRial && o.remainingRial > 0 && ['IRR', 'IRT', 'TMN'].includes(cart.currency) && <small className="sh-free-by">
                    {L('با خرید ', 'Add ')}<Amount value={Math.ceil(o.remainingRial / (cart.currency === 'IRR' ? 1 : 10))} currency={cart.currency} locale={locale} displayLanguage={displayLocale} />{L(' دیگر، ارسال رایگان می‌شود', ' to qualify for free shipping')}
                  </small>}
                </span>
              </label> : <div key={o.carrierId} className="sh-option sh-carrier is-off" aria-disabled="true">
                <div className="sh-carrier-body"><b>{o.name}</b><small className="sh-muted">{o.reason}</small></div>
              </div>)}
            </div>}
        </section>}

        {physical && (!byCarrier || needsSchedule || !carrier) && <section className="sh-panel" aria-labelledby="sh-time-title">
          <header className="sh-panel-head">
            <h2 id="sh-time-title">{L('زمان ارسال', 'Delivery time')}</h2>
            {slot && day && <span className="sh-muted">{longDate.format(asDate(day.date))} · {L('ساعت ', '')}{deliverySlotLabel(slot.label, locale)}</span>}
          </header>
          <ul className="sx-ship-items" aria-label={L('کالاهای ارسالی', 'Items to be shipped')}>{cart.lines.filter((line) => line.kind === 'PHYSICAL').map((line) => <li key={line.id} title={line.name}>{line.image ? <img src={line.image} alt={line.name} /> : <StoreIcon name="box" size={22} />}{line.quantity > 1 && <span className="num">{formatNumber(line.quantity)}×</span>}</li>)}</ul>
          {!needsSchedule ? <p className="sh-muted">{L('سفارش پس از پردازش در اولین فرصت ارسال می‌شود و کد رهگیری در بخش سفارش‌ها نمایش داده می‌شود.', 'We will dispatch the order after processing. Your tracking number will appear in Orders.')}</p>
            : !days.length ? <p className="sh-notice is-error" role="status">{L('فعلاً زمان ارسالی برای انتخاب وجود ندارد؛ کمی بعد دوباره سر بزنید.', 'No delivery times are available. Check again later.')}</p>
              : <>
                <div className="sh-days" role="tablist" aria-label={L('روز ارسال', 'Delivery day')}>
                  {days.map((d) => {
                    const open = d.slots.some((s) => s.available)
                    return <button key={d.date} type="button" role="tab" aria-selected={d.date === date} className="sh-day" disabled={!open} onClick={() => { setDate(d.date); setSlotId('') }}>
                      <span className="sh-day-name">{weekday(d)}</span>
                      <span className="sh-day-date">{dayMonth.format(asDate(d.date))}</span>
                      {!open && <span className="sh-day-full">{L('تکمیل', 'Full')}</span>}
                    </button>
                  })}
                </div>
                {day && <div className="sh-slots" role="radiogroup" aria-label={L('بازهٔ زمانی {day}', 'Delivery times for {day}').replace('{day}', () => weekday(day))}>
                  {day.slots.map((s) => <label key={s.id} className={`sh-slot${s.id === slotId ? ' is-selected' : ''}${s.available ? '' : ' is-full'}`}>
                    <input type="radio" name="slot" value={s.id} checked={s.id === slotId} disabled={!s.available} onChange={() => setSlotId(s.id)} />
                    <span className="sh-slot-time">{L('ساعت ', '')}{deliverySlotLabel(s.label, locale)}</span>
                    <span className="sh-slot-note">{!s.available ? L('ظرفیت تکمیل', 'Fully booked') : s.remaining > 0 && s.remaining <= 3 ? `${formatNumber(s.remaining)} ${L('ظرفیت باقی‌مانده', 'left')}` : awaitingShipping ? L('هزینه پس از انتخاب روش ارسال', 'Cost shown once you choose delivery') : carrier?.collect ? L('کرایه هنگام تحویل', 'Pay shipping on delivery') : shippingFee > 0 ? <Amount value={shippingFee} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /> : L('ارسال رایگان', 'Free shipping')}</span>
                  </label>)}
                </div>}
              </>}
        </section>}

        {!physical && <section className="sh-panel" aria-labelledby="sh-items-title">
          <header className="sh-panel-head"><h2 id="sh-items-title">{L('کالاهای سفارش', 'Order items')}</h2><span className="sh-muted">{cart.lines.every((line) => line.instant) ? L('تحویل آنی پس از پرداخت', 'Instant delivery after payment') : L('تحویل دیجیتال در حساب کاربری پس از تأیید سفارش', 'Digital delivery to your account once the order is confirmed')}</span></header>
          <ul className="sx-review-lines">{cart.lines.map((line) => <li key={line.id}>{line.image ? <img src={line.image} alt="" /> : <StoreIcon name="box" size={22} />}<span><b>{line.name}</b>{line.accountLabel && <small>{line.accountLabel}</small>}{line.variantName && <small>{line.variantName}</small>}</span><span className="num">{formatNumber(line.quantity)}×</span></li>)}</ul>
        </section>}

        {gateways.length > 1 && total > balance && <section className="sh-panel" aria-labelledby="sh-pay-title">
          <header className="sh-panel-head"><h2 id="sh-pay-title">{L('روش پرداخت', 'Payment method')}</h2></header>
          <div className="sh-gateways" role="radiogroup" aria-label={L('درگاه پرداخت', 'Payment provider')}>
            {gateways.map((g) => <label key={g.ref} className={`sh-option${g.ref === gatewayRef ? ' is-selected' : ''}`}>
              <input type="radio" name="gateway" checked={g.ref === gatewayRef} onChange={() => setGatewayRef(g.ref)} />
              <div><b>{g.label}</b>{g.feePercent > 0 && <small className="sh-muted">{L('کارمزد {percent}٪', '{percent}% fee').replace('{percent}', () => formatNumber(g.feePercent))}</small>}</div>
            </label>)}
          </div>
        </section>}
      </div>

      <aside className="sh-summary" aria-labelledby="sh-summary-title">
        <>{quotation && <label className="sh-check"><input type="checkbox" checked={quotationReviewed} onChange={event => setQuotationReviewed(event.target.checked)} disabled={busy} />{L('قیمت فعلی، تخفیف و شرایط پیش‌فاکتور را بررسی و تأیید کردم', 'I reviewed the current price, discounts and quotation terms')}</label>}</><h2 id="sh-summary-title">{L('خلاصهٔ سفارش', 'Order summary')} <small className="num">({formatNumber(cart.count)} {L('کالا', cart.count === 1 ? 'item' : 'items')})</small></h2>
        <dl className="sh-totals">
          <div><dt>{L('قیمت کالاها', 'Items')}</dt><dd><Amount value={cart.listTotal} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></dd></div>
          {cart.saving > 0 && <div className="sx-save-row"><dt>{quotation ? L('تخفیف فروشنده', 'Seller discount') : L('سود شما', 'Your savings')}</dt><dd>−<Amount value={cart.saving} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></dd></div>}
          {bundleOffer && <div className="sx-save-row"><dt>{L('تخفیف', 'Discount')} {bundleOffer.name}</dt><dd>−<Amount value={bundleOffer.discount} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></dd></div>}
          {!quotation && !!code.trim() && physical && byCarrier && (carriers?.discount ?? 0) > 0 && <div className="sx-save-row"><dt>{L('تخفیف کد خرید', 'Promo code discount')}</dt><dd>−<Amount value={carriers?.discount || 0} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></dd></div>}
          {physical && <div><dt>{L('هزینهٔ ارسال', 'Delivery cost')}{carrier && !awaitingShipping && <small className="sh-muted"> ({carrier.name})</small>}</dt>
            <dd>{awaitingShipping ? <span className="sh-muted">{!address ? L('پس از انتخاب نشانی', 'After you choose an address') : L('پس از دریافت و انتخاب روش ارسال', 'After delivery options are available and selected')}</span>
              : carrier?.collect ? <span className="sh-collect">{L('کرایهٔ حمل هنگام تحویل پرداخت می‌شود', 'Shipping is paid on delivery')}{shippingFee > 0 && <small className="sh-free-by">{L('هزینهٔ بسته‌بندی/خدمات اکنون:', 'Packaging and services due now:')} <Amount value={shippingFee} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></small>}</span>
              : shippingFee > 0 ? <Amount value={shippingFee} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /> : <span className="sh-free">{L('رایگان', 'Free')}</span>}</dd>
          </div>}
          {balance > 0 && !awaitingShipping && <div><dt>{L('از کیف پول', 'From wallet')}</dt><dd>−<Amount value={Math.min(balance, total)} currency={cart.currency} locale={locale} displayLanguage={displayLocale} /></dd></div>}
          <div className="sh-total"><dt>{carrier?.collect && !awaitingShipping ? L('قابل پرداخت اکنون', 'Due now') : L('مبلغ قابل پرداخت', 'Amount due')}</dt><dd aria-live="polite">{awaitingShipping ? <span className="sh-muted">{L('پس از مشخص‌شدن هزینهٔ ارسال', 'After shipping is calculated')}</span> : <Amount value={Math.max(0, total - balance)} currency={cart.currency} locale={locale} displayLanguage={displayLocale} />}</dd></div>
        </dl>
        <div className="sx-code">
          {!quotation && (!codeOpen ? <button type="button" className="sh-link" onClick={() => setCodeOpen(true)}><StoreIcon name="percent" size={15} />{L('کد تخفیف دارید؟', 'Have a promo code?')}</button>
            : <label><span>{L('کد تخفیف', 'Promo code')}</span><input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} dir="ltr" maxLength={32} placeholder="CODE" /><small>{L('تخفیف هنگام ثبت سفارش اعمال و در فاکتور نمایش داده می‌شود.', 'The discount is applied when you place the order and appears on your invoice.')}</small></label>)}
        </div>
        {!quotation && cart.currency === 'IRT' && itemsWithBundle > 0 && <CheckoutClubRewards scope="STORE" subtotal={itemsWithBundle} locale={locale} copy={copy} disabled={busy || pending} onCode={(coupon) => { setCode(coupon); setCodeOpen(true) }} />}
        {pending ? <div className="sh-notice" role="status"><p>{L('نتیجهٔ درخواست قبلی مشخص نیست. بررسی ادامه با همان اطلاعاتی انجام می‌شود که تأیید کردید.', 'We could not verify the previous request. Checking again uses the details you already confirmed.')}</p><button type="button" className="sh-btn sh-btn-primary" disabled={busy} onClick={() => void submitAttempt()}>{L('بررسی و ادامهٔ سفارش قبلی', 'Check and continue the previous order')}</button> <Link href="/dashboard/orders">{L('سفارش‌های من', 'My orders')}</Link></div> : <><FinalOrderReview
          locale={locale}
          copy={copy}
          key={JSON.stringify([reviewRequest, cart.lines, balance])}
          request={reviewRequest}
          lines={cart.lines}
          destination={pickup ? L('تحویل حضوری: ', 'Store pickup: ') + (delivery.pickup?.address || '')
            : physical && address ? [address.recipient, address.city, address.address, carrier?.name, carrier?.collect ? L('پس‌کرایه', 'Pay on delivery') : null].filter(Boolean).join(L('؛ ', ', '))
              : L('تحویل محصولات مجازی در حساب کاربری؛ نتیجهٔ هر محصول در سفارش شما قابل مشاهده است', 'Find your digital products in your account.')}
          schedule={physical && slot && day ? `${longDate.format(asDate(day.date))}${L('؛ ساعت ', ' · ')}${deliverySlotLabel(slot.label, locale)}` : ''}
          disabled={!!missing}
          busy={busy}
          onConfirm={pay}
        />
        {missing && <p className="sh-muted sh-center">{missing}</p>}</>}
        <p className="sh-fineprint">{physical ? L('با ثبت سفارش، کالاها و زمان ارسال برای شما رزرو می‌شوند. سفارش پرداخت‌نشده پس از مدتی آزاد می‌شود.', 'Placing the order reserves the items and delivery time. Unpaid reservations expire.') : L('با ثبت سفارش، کالاها برای شما رزرو می‌شوند.', 'Your items are reserved when you place the order.')}</p>
        <div ref={errorRef} tabIndex={-1} className="sh-error-slot">
          {error && (plain ? <p className="sh-notice is-error" role="alert">{error.message}</p> : <CheckoutError code={error.code} message={error.message} needed={error.needed} currency={error.currency || cart.currency} />)}
        </div>
      </aside>
    </div>

    <AddressDialog locale={locale} copy={copy} open={dialog.open} initial={dialog.edit} onClose={() => setDialog({ open: false, edit: null })} onSaved={async (saved) => {
      setAddressRefreshing(true)
      setDialog({ open: false, edit: null })
      try { await reload(); setAddressId(saved.id); setChooser(false) }
      finally { setAddressRefreshing(false) }
    }} />
  </div>
}
