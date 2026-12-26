'use client'

import { checkoutDestination, checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { paymentResultTarget, type PaymentResultLocale } from '@/modules/billing/domain/payment-result'
import type { ProductBuyboxActionCopy } from '@/modules/store/domain/product-buybox-action-copy'
import type { ProductBuyboxDetailCopy } from '@/modules/store/domain/product-buybox-detail-copy'
import type { productBuyboxAccountCopy } from '@/modules/store/domain/product-buybox-account-copy'
import type { productBuyboxQuoteCopy } from '@/modules/store/domain/product-buybox-quote-copy'
import type { productBuyboxEntitlementCopy } from '@/modules/store/domain/product-buybox-entitlement-copy'
import type { GuestCartCopy } from '@/modules/store/domain/guest-cart-copy'


import Link from '@/components/AppLink'
import { colorSwatch } from '@/modules/store/domain/colors'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import { useSession } from 'next-auth/react'
import CheckoutError from '@/components/CheckoutError'
import Countdown from '@/components/store/Countdown'
import { StoreIcon } from '@/components/store/StoreIcons'
import { addToCart, type CartExtra, type CartResult } from '@/modules/store/ui/cart-client'
import { fetchCheckoutGateways, startCheckout } from '@/modules/checkout/ui/client'
import { iranianUnit } from '@/shared/money/format'
import { toMinor } from '@/shared/money'
import { DEFAULT_ORDER_PAUSE_NOTICE, variantOption } from '@/modules/store/domain/store'
import { useSite } from '@/components/site/SiteProvider'
import { fieldsFor, type OrderField } from '@/modules/store/domain/order-inputs'
import type { PublicPageLink } from '@/modules/site/server/public-pages'
import PurchaseGuideLinks from './PurchaseGuideLinks'
import ServiceDestinationPicker from '@/components/store/ServiceDestinationPicker'
import PreorderNotice from '@/components/store/PreorderNotice'
import type { PreorderTerms } from '@/modules/store/domain/purchase-info'
import type { ServiceCapacity } from '@/modules/store/domain/expert-operations'
import ServiceCapacityNotice from '@/components/store/ServiceCapacityNotice'
import ProductDeliveryEstimate from '@/components/store/ProductDeliveryEstimate'

export type BuyVariant = { id: number; name: string; attributes: Record<string, string>; price: number; listPrice: number; memberPrice: number; stock: number; limit: number; image?: string; salePauseNotice?: string }

/** Tells the product gallery which picture the chosen variant has (ProductGallery listens for it). */
export const VARIANT_IMAGE_EVENT = 'store:variant-image'
export type BuyBoxProps = {
  surface?: CheckoutSurface
  checkoutLocale?: PaymentResultLocale
  actionCopy: ProductBuyboxActionCopy
  detailCopy: ProductBuyboxDetailCopy
  accountCopy: ReturnType<typeof productBuyboxAccountCopy>
  quoteCopy: ReturnType<typeof productBuyboxQuoteCopy>
  entitlementCopy: ReturnType<typeof productBuyboxEntitlementCopy>
  quantityCopy: Pick<GuestCartCopy, 'increaseQuantity' | 'decreaseQuantity'>
  continueToCart: string
  /** Marketplace seller of this product; the site itself when absent. */
  seller?: { name: string; label: string; href: string } | null
  productId: number
  slug: string
  kind: string
  /** The product hands over its code by itself on payment. */
  instant?: boolean
  currency: string
  price: number
  listPrice: number
  memberPrice: number
  fileAccess?: { open: boolean; reason: string; count: number }
  vipFree?: boolean
  limit: number
  inStock: boolean
  lowStockAt: number
  saleEndsAt: string | null
  variants: BuyVariant[]
  initialVariantId?: number | null
  deliveryEstimate?: boolean
  stock?: number
  /** Attribute keys that define the variants, with labels and whether they are colours. */
  axes: { key: string; label: string; color: boolean }[]
  vip: { enabled: boolean; member: boolean; access: string; giftDays: number }
  warranty: string
  badges: string[]
  shipping: string
  purchaseGuides?: PublicPageLink[]
  orderPauseNotice?: string
  salePauseNotice?: string
  preorder?: PreorderTerms
  serviceCapacity?: ServiceCapacity | null
  /** Active installment gateways ("خرید اقساطی") and their shown number of parts. */
  installments?: { label: string; count: number }[]
  /** Customer club earning rule (points per spent Toman), when the club is on. */
  club?: { earnPoints: number; earnStepToman: number } | null
  /** What this product asks its buyer (a login, a note…), per option. */
  orderFields?: OrderField[]
  independentAccounts?: boolean
  /** The buyer types the foreign amount themselves ("pay a foreign site"): allowed currencies and limits. */
  open?: { currencies: string[]; min: string; max: string } | null
}

const fa = (value: number) => value.toLocaleString('fa-IR')
const swatch = colorSwatch

type AccountAttempt = { productId: number; variantId: number | null; quantity: number; extra: CartExtra & { separateAccount: true; requestKey: string } }

function accountResultUnknown(result: CartResult, attempt: AccountAttempt) {
  if (result.ok) return !Array.isArray(result.cart.lines) || !result.cart.lines.some(line => line
    && line.productId === attempt.productId && line.variantId === attempt.variantId && line.accountKey === attempt.extra.requestKey.toLowerCase())
  return result.status === 0 || result.status >= 500 || (result.status >= 200 && result.status < 300) || [408, 425, 429].includes(result.status)
}

function Amount({ value, currency, className, language = 'fa-IR' }: { value: number; currency: string; className?: string; language?: string }) {
  const localUnit = iranianUnit(currency, language)
  const unit = localUnit && !language.startsWith('fa') ? currency === 'IRR' ? 'IRR' : 'IRT' : localUnit
  return <span className={`sx-money ${className || ''}`}><b className="num">{unit ? Math.round(value).toLocaleString(language) : new Intl.NumberFormat(language, { style: 'currency', currency }).format(value)}</b>{unit && <small>{unit}</small>}</span>
}

/** "Let me know when it's back" for an out-of-stock product or variant. */
function StockAlert({ productId, variantId, slug }: { productId: number; variantId: number | null; slug: string }) {
  const router = useRouter()
  const { status } = useSession()
  const [subscribed, setSubscribed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const query = `productId=${productId}&variantId=${variantId || 0}`
  useEffect(() => {
    if (status !== 'authenticated') return
    let live = true
    void fetch(`/api/store/stock-alerts?${query}`).then((r) => r.json()).then((data) => { if (live) setSubscribed(!!data?.subscribed) }).catch(() => undefined)
    return () => { live = false }
  }, [status, query])
  async function toggle() {
    if (status !== 'authenticated') { router.push(`/login?next=${encodeURIComponent(`/products/${slug}`)}`); return }
    setBusy(true); setNote('')
    const response = await fetch(subscribed ? `/api/store/stock-alerts?${query}` : '/api/store/stock-alerts', subscribed ? { method: 'DELETE' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, variantId }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(false)
    if (!response?.ok) { setNote(data?.error || 'انجام نشد'); return }
    setSubscribed(!!data?.subscribed)
    setNote(data?.subscribed ? 'به محض موجود شدن با پیامک، ایمیل و اعلان خبرتان می‌کنیم.' : 'اطلاع‌رسانی لغو شد.')
  }
  return <div className="sx-stock-alert">
    <button type="button" className={`sx-btn is-block${subscribed ? '' : ' is-primary'}`} disabled={busy} aria-pressed={subscribed} onClick={() => void toggle()}>
      <StoreIcon name="bell" size={17} />{busy ? 'لطفاً صبر کنید…' : subscribed ? 'منتظر موجود شدن هستید (لغو)' : 'موجود شد خبرم کن'}
    </button>
    {note && <p className="sx-stock-note" role="status">{note}</p>}
  </div>
}

/**
 * Product buy box: variant picker (colour swatches for colour attributes),
 * price with discount and offer countdown, stock note, quantity, add to cart
 * and — for digital products — instant purchase.
 */
export default function BuyBox(props: BuyBoxProps) {
  return <ProductBuyBox key={`${props.productId}:${props.initialVariantId ?? 'default'}`} {...props} />
}

function ProductBuyBox(props: BuyBoxProps) {
  const site = useSite()
  const { accountCopy, actionCopy, checkoutLocale, detailCopy, entitlementCopy, quantityCopy, quoteCopy } = props
  const displayLocale = !checkoutLocale || checkoutLocale === 'fa' ? 'fa-IR' : checkoutLocale
  const localNumber = (value: number) => value.toLocaleString(displayLocale)
  const router = useRouter()
  const { status } = useSession()
  const [variantId, setVariantId] = useState<number | null>(() => props.initialVariantId ?? (props.variants.find(variant => variant.limit > 0 && !variant.salePauseNotice) || props.variants.find(variant => variant.limit > 0) || props.variants[0])?.id ?? null)
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState<'' | 'cart' | 'buy'>('')
  const [added, setAdded] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState<{ code: string; message: string; needed: number; currency?: string } | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const [openAmount, setOpenAmount] = useState('')
  const [openCurrency, setOpenCurrency] = useState(props.open?.currencies[0] || '')
  const [quote, setQuote] = useState<{ price: number; conversion: number; fee: number; rate: number } | null>(null)
  const [quoteNote, setQuoteNote] = useState('')
  const [separateAccount, setSeparateAccount] = useState(false)
  const [accountAttempt, setAccountAttempt] = useState<AccountAttempt | null>(null)
  const [accountRevision, setAccountRevision] = useState(0)
  const [accountAdded, setAccountAdded] = useState(false)
  const accountWriting = useRef(false)
  const accountRetryButton = useRef<HTMLButtonElement>(null)
  const accountResult = useRef<HTMLDivElement>(null)
  const accountHint = useId()

  useEffect(() => {
    if (accountAttempt && !busy) accountRetryButton.current?.focus()
    else if (accountAdded && added) accountResult.current?.focus()
  }, [accountAttempt, accountAdded, added, busy])

  const variant = props.variants.find((row) => row.id === variantId) || null
  function chooseVariant(id: number) {
    if (id !== variantId && props.surface !== 'dashboard') {
      void fetch('/api/analytics/collect', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ e: 'store.variant', product: props.productId }), keepalive: true }).catch(() => {})
    }
    setVariantId(id); setQuantity(1); setAdded(false)
  }
  const salePause = props.salePauseNotice || variant?.salePauseNotice || ''
  const variantImage = variant?.image || ''
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(VARIANT_IMAGE_EVENT, { detail: { productId: props.productId, image: variantImage } }))
  }, [props.productId, variantImage])
  const price = variant ? variant.price : props.price
  const listPrice = variant ? variant.listPrice : props.listPrice
  const memberPrice = variant ? variant.memberPrice : props.memberPrice
  const limit = variant ? variant.limit : props.limit
  const available = props.inStock && limit > 0 && (!props.variants.length || !!variant)
  const discount = listPrice > price ? Math.floor(((listPrice - price) / listPrice) * 100) : 0
  const vipPrice = props.vip.enabled && memberPrice > 0 && memberPrice < price ? memberPrice : 0
  const membersOnly = props.vip.enabled && props.vip.access === 'MEMBERS' && !props.vip.member
  const stockLeft = variant && variant.stock >= 0
    ? props.stock != null && props.stock >= 0 ? Math.min(variant.stock, props.stock) : variant.stock
    : props.stock ?? -1
  const toman = props.currency === 'IRR' ? price / 10 : props.currency === 'IRT' || props.currency === 'TMN' ? price : 0
  const clubPoints = props.club && toman > 0 ? Math.floor(Math.floor(toman / props.club.earnStepToman) * props.club.earnPoints) : 0
  const installmentsNote = toman > 0 ? (props.installments || []).filter((row) => row.count >= 2).map((row) => ({ ...row, each: Math.ceil(toman / row.count) })) : []

  const surface = props.surface || 'public'
  const open = props.open || null
  const fields = useMemo(() => fieldsFor(props.orderFields || [], variant?.name || ''), [props.orderFields, variant?.name])
  const canSeparateAccount = !!props.independentAccounts && fields.length > 0
  const accountMode = canSeparateAccount && separateAccount
  const accountLocked = !!accountAttempt || accountMode && busy === 'cart'
  // A typed amount is priced by the server a moment after the buyer stops typing.
  useEffect(() => {
    if (!open) return
    setQuote(null); setQuoteNote('')
    if (!openAmount.trim()) return
    let live = true
    const timer = window.setTimeout(() => {
      void fetch('/api/cart/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: props.productId, amount: openAmount, currency: openCurrency }) })
        .then(async (response) => ({ ok: response.ok, data: await response.json().catch(() => null) }))
        .then(({ ok, data }) => {
          if (!live) return
          if (ok && data?.price > 0) setQuote(data)
          else setQuoteNote(displayLocale === 'fa-IR' ? String(data?.error || quoteCopy.quoteFailed) : quoteCopy.quoteFailed)
        })
        .catch(() => {
          if (live) setQuoteNote(displayLocale === 'fa-IR' ? 'ارتباط برقرار نشد؛ دوباره تلاش کنید' : quoteCopy.quoteFailed)
        })
    }, 450)
    return () => { live = false; window.clearTimeout(timer) }
  }, [open, openAmount, openCurrency, props.productId, displayLocale, quoteCopy.quoteFailed])

  // Values per axis, so each attribute becomes its own row of options.
  const axes = useMemo(() => props.axes.map((axis) => ({ ...axis, values: [...new Set(props.variants.map((row) => row.attributes[axis.key]).filter(Boolean))] })).filter((axis) => axis.values.length), [props.axes, props.variants])
  function clearAccountInputs() {
    setAnswers({})
    setShown({})
    setOpenAmount('')
    setOpenCurrency(props.open?.currencies[0] || '')
    setQuote(null)
    setQuoteNote('')
    setAccountRevision(revision => revision + 1)
  }

  const pick = (key: string, value: string) => {
    if (accountLocked) return
    const next = variantOption(props.variants, variant, key, value).selected
    if (next) chooseVariant(next.id)
  }

  async function sendAccount(attempt: AccountAttempt) {
    if (accountWriting.current) return
    accountWriting.current = true
    setBusy('cart')
    setMessage('')
    setError(null)
    try {
      const result = await addToCart(attempt.productId, attempt.variantId, attempt.quantity, attempt.extra)
      if (accountResultUnknown(result, attempt)) { setAccountAttempt(attempt); return }
      setAccountAttempt(null)
      if (!result.ok) { setMessage(result.error); return }
      setQuantity(1)
      clearAccountInputs()
      setAccountAdded(true)
      setAdded(true)
      setMessage(result.limited ? 'به اندازهٔ موجودی به سبد اضافه شد' : '')
    } catch {
      setAccountAttempt(attempt)
    } finally {
      accountWriting.current = false
      setBusy('')
    }
  }

  async function addCart() {
    if (busy || accountAttempt || accountWriting.current || salePause) return
    setMessage(''); setError(null)
    const missing = fields.find((field) => field.required && !(answers[field.key] || '').trim())
    if (missing) { setMessage(`«${missing.label}» را وارد کنید`); return }
    if (open && !quote) { setMessage(quoteNote || 'مبلغ را وارد کنید'); return }
    const extra = fields.length || open ? { inputs: Object.fromEntries(fields.map((field) => [field.key, answers[field.key] || ''])), ...(open ? { openAmount: { amount: openAmount, currency: openCurrency } } : {}) } : undefined
    if (accountMode) {
      if (!globalThis.crypto?.randomUUID) { setMessage('ثبت امن حساب جداگانه در این مرورگر در دسترس نیست'); return }
      await sendAccount({ productId: props.productId, variantId: variant?.id ?? null, quantity: open ? 1 : quantity,
        extra: { ...extra, separateAccount: true, requestKey: crypto.randomUUID() } })
      return
    }
    setBusy('cart')
    const result = await addToCart(props.productId, variant?.id ?? null, open ? 1 : quantity, extra)
    setBusy('')
    if (!result.ok) { setMessage(result.error); return }
    setAccountAdded(false)
    setAdded(true)
    setMessage(result.limited ? 'به اندازهٔ موجودی به سبد اضافه شد' : '')
  }

  async function buyNow() {
    if (accountLocked || accountWriting.current || salePause) return
    const checkoutLocale = surface === 'public' ? props.checkoutLocale : undefined
    const nativeProduct = `/products/${encodeURIComponent(props.slug)}${variant ? `?variant=${variant.id}` : ''}`
    const productPath = storeCheckoutLanguagePath(nativeProduct, checkoutLocale ?? 'fa')
    if (status !== 'authenticated') { router.push(`/login?next=${encodeURIComponent(productPath)}`); return }
    setBusy('buy'); setError(null)
    try {
      const gateways = await fetchCheckoutGateways(props.currency)
      const gateway = gateways.find((row) => row.isDefault) || gateways[0]
      const result = await startCheckout({ surface: surface === 'dashboard' ? 'dashboard' : undefined, productId: props.productId, variantId: variant?.id, gatewayRef: gateway?.ref, expectedQuote: { amountMinor: toMinor(String(price), props.currency).toString(), currency: props.currency } }, checkoutLocale)
      if (result.ok) {
        if (surface === 'dashboard') { const destination = checkoutDestination(result, surface); if (destination) window.location.assign(destination) }
        else if (result.paid || result.invoiceUrl) router.push(paymentResultTarget({
          invoice: result.invoiceNumber, order: result.orderId, locale: checkoutLocale,
        }).href)
        else if (result.paymentUrl) window.location.href = result.paymentUrl
        return
      }
      setError({ code: result.code, message: result.message, needed: result.needed, currency: result.currency })
    } catch {
      setError({ code: 'NETWORK_ERROR', message: 'ارتباط برقرار نشد. وضعیت سفارش‌ها را بررسی و دوباره تلاش کنید.', needed: 0 })
    } finally { setBusy('') }
  }

  const quantityPicker = limit > 1 && !open && <div className="sx-count-row" role="group" lang={checkoutLocale} aria-label={detailCopy.qty}>
    <span>{detailCopy.qty}</span>
    <div className="sx-qty">
    <button type="button" onClick={() => setQuantity((q) => Math.min(limit, q + 1))} disabled={accountLocked || quantity >= limit} aria-label={quantityCopy.increaseQuantity}><StoreIcon name="plus" size={16} /></button>
    <output className="num" aria-live="polite">{localNumber(quantity)}</output>
    <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={accountLocked || quantity <= 1} aria-label={quantityCopy.decreaseQuantity}><StoreIcon name="minus" size={16} /></button>
    </div>
  </div>

  return <div className="sx-buy">
    {axes.map((axis) => {
      const current = variant?.attributes[axis.key] || ''
      return <fieldset key={axis.key} className="sx-axis" disabled={accountLocked}>
        <legend>{axis.label}: <b>{current || <bdi lang={checkoutLocale}>{detailCopy.select}</bdi>}</b></legend>
        <div className={axis.color ? 'sx-swatches' : 'sx-options'}>
          {axis.values.map((value) => {
            const { inStock, changesOtherOptions } = variantOption(props.variants, variant, axis.key, value)
            const color = axis.color ? swatch(value) : ''
            const suffix = !inStock ? detailCopy.unavailableForSelection : changesOtherOptions ? detailCopy.changesOtherOptions : ''
            const label = `${axis.label}: ${value}${suffix ? (displayLocale === 'fa-IR' ? '، ' : ' · ') + suffix : ''}`
            return <button key={value} type="button" aria-label={label} aria-pressed={current === value} className={`${axis.color ? 'sx-swatch' : 'sx-option'}${current === value ? ' is-selected' : ''}${inStock ? '' : ' is-out'}`} onClick={() => pick(axis.key, value)} title={label}>
              {axis.color ? <><span style={{ background: color || 'var(--sx-subtle)' }} />{!color && value}<span className="sx-sr">{value}</span></> : value}
            </button>
          })}
        </div>
      </fieldset>
    })}
    {!axes.length && props.variants.length > 0 && <fieldset className="sx-axis" disabled={accountLocked}>
      <legend><bdi lang={checkoutLocale}>{detailCopy.variant}</bdi>: <b>{variant?.name || <bdi lang={checkoutLocale}>{detailCopy.select}</bdi>}</b></legend>
      <div className="sx-options">{props.variants.map((row) => <button key={row.id} type="button" aria-pressed={row.id === variantId} className={`sx-option${row.id === variantId ? ' is-selected' : ''}${row.limit > 0 ? '' : ' is-out'}`} onClick={() => chooseVariant(row.id)}>{row.name}{row.salePauseNotice ? ' · فروش متوقف' : ''}</button>)}</div>
    </fieldset>}

    <div className="sx-buy-card">
      {props.orderPauseNotice && <p className="sx-buy-msg" role="status" dir="auto"
        lang={props.orderPauseNotice === DEFAULT_ORDER_PAUSE_NOTICE ? checkoutLocale : undefined}>
        {props.orderPauseNotice === DEFAULT_ORDER_PAUSE_NOTICE ? quoteCopy.ordersPaused : props.orderPauseNotice}
      </p>}
      {salePause && <p className="sx-unavailable is-box" role="status"><strong><bdi lang={checkoutLocale}>{quoteCopy.salePaused}</bdi></strong><br />{salePause}</p>}
      <ul className="sx-buy-facts">
        <li><StoreIcon name="store" size={18} /><span>{props.seller ? <Link href={props.seller.href}><b>{props.seller.name}</b></Link> : <b>فروشگاه {site.brand}</b>}<small>{props.seller ? props.seller.label : <bdi lang={checkoutLocale}>{detailCopy.officialSeller}</bdi>}</small></span></li>
        {props.warranty && <li><StoreIcon name="shield" size={18} /><span>{props.warranty}</span></li>}
        <li>{props.kind === 'PHYSICAL' ? <StoreIcon name="truck" size={18} /> : <StoreIcon name="bolt" size={18} />}<span>{props.kind === 'PHYSICAL' ? props.shipping : <bdi lang={checkoutLocale}>{props.instant ? detailCopy.instantDelivery : detailCopy.manualDigitalDelivery}</bdi>}</span></li>
      </ul>
      {props.kind === 'PHYSICAL' && <p aria-live="polite" lang={checkoutLocale}>{salePause || props.orderPauseNotice ? detailCopy.cannotOrder : available ? props.preorder ? detailCopy.canPreorder : detailCopy.available : checkoutLocale && checkoutLocale !== 'fa' ? actionCopy.unavailable : 'ناموجود'}</p>}
      {props.deliveryEstimate && available && !salePause && !props.orderPauseNotice && <ProductDeliveryEstimate key={variantId ?? 'base'} productId={props.productId} variantId={variantId} />}

      {available && open && !salePause && <div className="sx-open" lang={checkoutLocale}>
        <label className="sx-open-amount"><bdi>{quoteCopy.amount}</bdi>
          <span className="sx-open-row">
            <input className="num" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="49.99" value={openAmount} disabled={accountLocked} onChange={(event) => { setOpenAmount(event.target.value); setAdded(false) }} aria-describedby="sx-open-hint" />
            {open.currencies.length > 1
              ? <select value={openCurrency} disabled={accountLocked} onChange={(event) => { setOpenCurrency(event.target.value); setAdded(false) }} aria-label={quoteCopy.currency}>{open.currencies.map((code) => <option key={code} value={code}>{code}</option>)}</select>
              : <b>{openCurrency}</b>}
          </span>
        </label>
        {(open.min || open.max) && <small id="sx-open-hint" dir="auto">{open.min && <>{quoteCopy.minimum} <b className="num" dir="ltr">{open.min}</b></>}{open.min && open.max && ' · '}{open.max && <>{quoteCopy.maximum} <b className="num" dir="ltr">{open.max}</b></>} <bdi>{openCurrency}</bdi></small>}
        <div className="sx-open-quote" role="status" aria-live="polite">
          {quote ? <>
            <bdi>{quoteCopy.cost}</bdi>
            <Amount value={quote.price} currency={props.currency} className="is-large" language={displayLocale} />
            <small dir="auto">{quoteCopy.rate} <bdi>{openCurrency}</bdi>: <b className="num">{localNumber(Math.round(quote.rate))}</b> {displayLocale === 'fa-IR' ? 'تومان' : 'IRT'} · {quoteCopy.fee}: <b className="num">{localNumber(Math.round(quote.fee))}</b></small>
            <small dir="auto">{quoteCopy.terms}</small>
          </> : <span className="is-muted" dir="auto">{quoteNote || (openAmount.trim() ? quoteCopy.calculating : quoteCopy.prompt)}</span>}
        </div>
      </div>}

      {available && !open && <div className="sx-buy-price">
        <span className="sx-price-caption" lang={checkoutLocale}>{limit > 1 ? detailCopy.unitPrice : detailCopy.productPrice}</span>
        {discount > 0 && <div className="sx-price-was"><s className="num">{Math.round(listPrice).toLocaleString('fa-IR')}</s><span className="sx-off">{fa(discount)}٪</span></div>}
        {props.fileAccess?.reason === 'free' ? <strong lang={checkoutLocale} dir="auto">{entitlementCopy.freeForAccount}</strong> : <Amount value={price} currency={props.currency} className="is-large" language={displayLocale} />}
        {props.vipFree && !props.vip.member && <div className="sx-buy-vip" lang={checkoutLocale} dir="auto">{entitlementCopy.freeWithMembership} <Link href="/vip">{entitlementCopy.viewMembership}</Link></div>}
        {props.saleEndsAt && discount > 0 && <div className="sx-buy-timer"><StoreIcon name="clock" size={15} />پایان پیشنهاد <Countdown until={props.saleEndsAt} /></div>}
        {vipPrice > 0 && <div className="sx-buy-vip" lang={checkoutLocale} dir="auto">
          {props.vip.member ? entitlementCopy.yourMemberPrice : entitlementCopy.memberPrice}{' '}
          <Amount value={vipPrice} currency={props.currency} language={displayLocale} />
          {!props.vip.member && <> <Link href="/vip">{entitlementCopy.joinMembership}</Link></>}
        </div>}
        {props.vip.giftDays > 0 && <div className="sx-buy-vip" lang={checkoutLocale} dir="auto"><StoreIcon name="star" size={15} />{entitlementCopy.membershipGift.replace('{count}', localNumber(props.vip.giftDays))}</div>}
        {clubPoints > 0 && <div className="sx-buy-club"><StoreIcon name="star" size={15} />با این خرید <b className="num">{fa(clubPoints)}</b> امتیاز باشگاه مشتریان می‌گیرید</div>}
        {installmentsNote.length > 0 && <ul className="sx-buy-installments">{installmentsNote.map((row) => <li key={row.label}><StoreIcon name="clock" size={15} /><span>{row.label}: <b className="num">{fa(row.count)}</b> قسط <b className="num">{fa(row.each)}</b> تومانی</span></li>)}</ul>}
      </div>}

      {props.preorder && <PreorderNotice terms={props.preorder} />}
      {props.serviceCapacity && available && !salePause && !membersOnly && <ServiceCapacityNotice state={props.serviceCapacity} />}
      {available && stockLeft >= 0 && stockLeft <= Math.max(props.lowStockAt, 3) && <p className="sx-low is-box" lang={checkoutLocale} dir="auto">{(props.preorder ? detailCopy.preorderLow : detailCopy.stockLow).replace('{count}', localNumber(stockLeft))}</p>}
      {!available && <p className="sx-unavailable is-box"><bdi lang={checkoutLocale}>{props.variants.length && !variant ? detailCopy.selectOption : actionCopy.unavailable}</bdi></p>}
      {!available && !membersOnly && !(props.variants.length && !variant) && <StockAlert productId={props.productId} variantId={variant?.id ?? null} slug={props.slug} />}

      {available && !salePause && !membersOnly && !props.fileAccess?.open && canSeparateAccount && <div className="sx-ask-field">
        <label className="sh-check"><input type="checkbox" checked={separateAccount} disabled={accountLocked || !!busy} aria-describedby={accountHint} onChange={(event) => {
          if (event.target.checked) clearAccountInputs()
          setSeparateAccount(event.target.checked); setAdded(false); setMessage('')
        }} /><bdi lang={checkoutLocale}>{accountCopy.separate}</bdi></label>
        <small id={accountHint} lang={checkoutLocale} dir="auto">{accountCopy.hint}</small>
      </div>}
      {available && !salePause && !membersOnly && !props.fileAccess?.open && fields.length > 0 && <fieldset className="sx-ask" disabled={accountLocked}>
        <legend lang={checkoutLocale} dir="auto">{accountCopy.heading}</legend>
        {status === 'authenticated' && <ServiceDestinationPicker key={accountRevision} fields={fields} onApply={(destination) => { if (!accountLocked) { setAnswers((current) => destination(current)); setAdded(false) } }} />}
        {fields.map((field) => <label key={field.key} className="sx-ask-field">
          <span>{field.label}{field.required && <i aria-hidden="true"> *</i>}</span>
          {field.kind === 'textarea'
            ? <textarea rows={3} dir="auto" maxLength={2000} required={field.required} value={answers[field.key] || ''} onChange={(event) => { setAnswers({ ...answers, [field.key]: event.target.value }); setAdded(false) }} />
            : <span className="sx-ask-input">
                <input type={field.kind === 'secret' ? (shown[field.key] ? 'text' : 'password') : field.kind === 'email' ? 'email' : field.kind === 'url' ? 'url' : 'text'} dir={field.kind === 'text' ? 'auto' : 'ltr'} autoComplete={field.kind === 'secret' ? 'new-password' : 'off'} maxLength={500} required={field.required} value={answers[field.key] || ''} onChange={(event) => { setAnswers({ ...answers, [field.key]: event.target.value }); setAdded(false) }} />
                {field.kind === 'secret' && <button type="button" className="sx-link" lang={checkoutLocale} dir="auto" aria-pressed={!!shown[field.key]} onClick={() => setShown({ ...shown, [field.key]: !shown[field.key] })}>{shown[field.key] ? accountCopy.hide : accountCopy.show}</button>}
              </span>}
          {field.help && <small>{field.help}</small>}
        </label>)}
        <p className="sx-ask-note"><StoreIcon name="shield" size={15} /><bdi lang={checkoutLocale}>{accountCopy.protection}</bdi></p>
      </fieldset>}

      {accountAttempt ? <div className="sx-buy-actions">
          {quantityPicker}
          <p className="sx-buy-msg" lang={checkoutLocale} dir="auto" role={busy === 'cart' ? 'status' : 'alert'}>{busy === 'cart' ? accountCopy.checking : accountCopy.uncertain}</p>
          <button type="button" className="sx-btn is-primary is-block" lang={checkoutLocale} dir="auto" ref={accountRetryButton} disabled={!!busy || status === 'loading'} onClick={() => void sendAccount(accountAttempt)}>{accountCopy.retrySame}</button>
        </div>
        : props.fileAccess?.open ? <div className="sx-buy-added" lang={checkoutLocale} dir="auto"><span><StoreIcon name="check" size={18} />{props.fileAccess.reason === 'purchased' ? entitlementCopy.alreadyPurchased : entitlementCopy.freeForAccount}</span><a href="#downloads" className="sx-btn is-primary is-block">{entitlementCopy.getFiles}</a></div>
        : membersOnly ? <div className="sx-buy-members" lang={checkoutLocale} dir="auto"><b>{entitlementCopy.membersOnly}</b><Link href="/vip" className="sx-btn is-primary is-block">{entitlementCopy.membership}</Link></div>
        : available && !salePause && (added
          ? <div className="sx-buy-added" role="status" ref={accountResult} tabIndex={accountAdded ? -1 : undefined}>
              <span><StoreIcon name="check" size={18} /><bdi lang={checkoutLocale}>{accountAdded ? accountCopy.accountAdded : actionCopy.added}</bdi></span>
              <Link href={storeCheckoutLanguagePath(checkoutPath('/cart', surface), props.checkoutLocale ?? 'fa')}
                lang={props.checkoutLocale} dir="auto" className="sx-btn is-primary is-block">
                {props.continueToCart}
              </Link>
              <button type="button" className="sx-link" lang={checkoutLocale} dir="auto" onClick={() => setAdded(false)}>{actionCopy.addAgain}</button>
            </div>
          : <div className="sx-buy-actions">
              {quantityPicker}
              <button type="button" className="sx-btn is-primary is-block is-large" lang={checkoutLocale} dir="auto" disabled={!!busy || status === 'loading'} onClick={() => void addCart()}><StoreIcon name="cart" size={19} />{busy === 'cart' ? actionCopy.adding : props.preorder ? actionCopy.addPreorder : actionCopy.add}</button>
              {props.kind !== 'PHYSICAL' && !props.preorder && !open && !(props.orderFields || []).length && <button type="button" className="sx-btn is-block" lang={checkoutLocale} dir="auto" disabled={!!busy || status === 'loading' || !!props.orderPauseNotice} onClick={() => void buyNow()}><StoreIcon name="bolt" size={18} />{busy === 'buy' ? actionCopy.redirecting : actionCopy.buyNow}</button>}
            </div>)}
      {message && <p className="sx-buy-msg" role="alert">{message}</p>}
      {error && <CheckoutError code={error.code} message={error.message} needed={error.needed} currency={error.currency || props.currency} />}
    </div>

    <PurchaseGuideLinks pages={props.purchaseGuides ?? []} />
    {props.badges.length > 0 && <ul className="sx-badges">{props.badges.map((badge) => <li key={badge}><StoreIcon name="check" size={14} />{badge}</li>)}</ul>}
  </div>
}
