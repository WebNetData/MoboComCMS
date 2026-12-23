'use client'

import { checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'
import { storeCheckoutLanguagePath, type StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { authEntryHref } from '@/modules/identity/domain/continuation'

import Link from '@/components/AppLink'
import { useState } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import { useSession } from 'next-auth/react'
import { StoreIcon } from '@/components/store/StoreIcons'
import { emptyCart, setLineQuantity, type Cart } from '@/modules/store/ui/cart-client'
import { iranianUnit } from '@/shared/money/format'
import { ShareCartControl } from './SharedCart'

export function Amount({ value, currency, locale = 'fa' }: { value: number; currency: string; locale?: StoreCheckoutLocale }) {
  const language = locale === 'en' ? 'en-US' : 'fa-IR'
  const unit = iranianUnit(currency, language)
  return <span className="sx-money"><b className="num">{unit ? Math.round(value).toLocaleString(language) : new Intl.NumberFormat(language, { style: 'currency', currency }).format(value)}</b>{unit && <small>{unit}</small>}</span>
}

/** The shopping cart: lines with quantity steppers and the order summary. */
export default function CartPage({ initial, note, surface = 'public', locale = 'fa' }: { surface?: CheckoutSurface; initial: Cart; note: string; locale?: StoreCheckoutLocale }) {
  const router = useRouter()
  const L = (fa: string, en: string) => locale === 'en' ? en : fa
  const number = (value: number) => value.toLocaleString(L('fa-IR', 'en-US'))
  const store = L('/products', '/en/products')
  const itemPath = (line: Cart['lines'][number]) => surface === 'dashboard' && line.kind === 'VIRTUAL'
    ? `/dashboard/order/products/${encodeURIComponent(line.slug)}` : `${store}/${line.slug}`
  const { status } = useSession()
  const [cart, setCart] = useState(initial)
  const [busy, setBusy] = useState<number | 'all' | null>(null)
  const [error, setError] = useState('')

  async function change(lineId: number, quantity: number) {
    setBusy(lineId); setError('')
    const result = await setLineQuantity(lineId, quantity)
    setBusy(null)
    if (result.ok) setCart(result.cart)
    else setError(result.error)
  }

  async function clear() {
    if (!window.confirm(L('همهٔ کالاها از سبد حذف شوند؟', 'Remove all items from your cart?'))) return
    setBusy('all')
    const result = await emptyCart()
    setBusy(null)
    if (result.ok) setCart(result.cart)
  }

  function proceed() {
    if (status === 'loading') return
    const next = storeCheckoutLanguagePath('/checkout/cart', locale)
    router.push(status === 'authenticated' ? storeCheckoutLanguagePath(checkoutPath('/checkout/cart', surface), locale) : authEntryHref('/login', next))
  }

  if (!cart.lines.length) return <div className="sx-cart-empty">
    <StoreIcon name="cart" size={56} />
    <h1>{L('سبد خرید شما خالی است!', 'Your cart is empty')}</h1>
    <p>{surface === 'dashboard' ? 'سرویس موردنیازتان را انتخاب کنید؛ پیش از پرداخت، موارد سفارش را همین‌جا بررسی می‌کنید.' : L('می‌توانید برای مشاهدهٔ کالاها به صفحهٔ فروشگاه بروید یا پیشنهادهای شگفت‌انگیز را ببینید.', 'Browse the store or see the latest offers.')}</p>
    <div><Link href={surface === 'dashboard' ? '/dashboard/order?category=digital' : store} className="sx-btn is-primary">{surface === 'dashboard' ? 'انتخاب خدمت' : L('رفتن به فروشگاه', 'Browse the store')}</Link>{surface !== 'dashboard' && <Link href={`${store}?discounted=1&sort=discount`} className="sx-btn">{L('شگفت‌انگیزها', 'View offers')}</Link>}</div>
  </div>

  return <div className="sx-cart">
    <section className="sx-cart-main" aria-labelledby="sx-cart-title">
      <header className="sx-cart-head">
        <div><h1 id="sx-cart-title">{L('سبد خرید', 'Shopping cart')}</h1><small className="num">{number(cart.count)} {L('کالا', cart.count === 1 ? 'item' : 'items')}</small></div>
        <button type="button" className="sx-link is-danger" onClick={() => void clear()} disabled={busy !== null}><StoreIcon name="trash" size={16} />{L('حذف همه', 'Remove all')}</button>
      </header>
      {error && <p className="sx-alert" role="alert">{error}</p>}
      {surface === 'public' && <ShareCartControl locale={locale} />}
      {!!cart.overLimit && <p className="sx-cart-hint is-warn" role="status">{L(`سبد خرید بیش از حد مجاز ردیف دارد؛ برای ادامهٔ خرید ${number(cart.overLimit)} ردیف را حذف کنید.`, `Remove ${number(cart.overLimit)} cart entries to continue.`)}</p>}
      {!!cart.waiting && <p className="sx-cart-hint is-warn" role="status">{L(`سبد خرید پر است. ${number(cart.waiting)} کالا که پیش از ورود انتخاب کرده بودید نگه داشته شده و با خالی شدن جا به سبد اضافه می‌شود.`, `Your cart is full. The ${number(cart.waiting)} items you chose before signing in will be added when there is room.`)}</p>}
      <ul className="sx-cart-lines">
        {cart.lines.map((line) => <li key={line.id} className={line.issue ? 'has-issue' : ''} aria-busy={busy === line.id}>
          <Link href={itemPath(line)} className="sx-cart-art" aria-label={line.name} tabIndex={-1}>{line.image ? <img src={line.image} alt="" loading="lazy" /> : <StoreIcon name="box" size={34} />}</Link>
          <div className="sx-cart-info">
            <Link href={itemPath(line)} className="sx-cart-name">{line.name}</Link>
            {line.accountLabel && <p className="sx-cart-given"><strong>{line.accountLabel}</strong></p>}
            <ul className="sx-cart-attrs">
              {Object.entries(line.attributes).map(([key, value]) => <li key={key}>{value}</li>)}
              {!Object.keys(line.attributes).length && line.variantName && <li>{line.variantName}</li>}
              {line.brand && <li><StoreIcon name="store" size={14} />{line.brand}</li>}
              <li>{line.kind === 'PHYSICAL' ? <><StoreIcon name="truck" size={14} />{L('ارسال فروشگاه', 'Ships from the store')}</> : <><StoreIcon name="bolt" size={14} />{line.instant ? L('تحویل آنی', 'Instant delivery') : L('تحویل دیجیتال', 'Digital delivery')}</>}</li>
            </ul>
            {line.openAmount && <p className="sx-cart-given"><span>{L('مبلغ پرداخت', 'Payment amount')} <b className="num" dir="ltr">{line.openAmount.amount} {line.openAmount.currency}</b></span></p>}
            {!!line.inputs?.length && <p className="sx-cart-given">{line.inputs.map((answer) => <span key={answer.label}>{answer.label}: <b dir="auto">{answer.value}</b></span>)}</p>}
            {line.issue && <p className="sx-cart-issue" role="status">{line.issue}</p>}
          </div>
          <div className="sx-cart-side">
            <div className="sx-qty" role="group" aria-label={`${L('تعداد', 'Quantity for')} ${line.name}${line.accountLabel ? ` · ${line.accountLabel}` : ''}`}>
              <button type="button" onClick={() => void change(line.id, line.quantity + 1)} disabled={busy !== null || line.quantity >= line.maxQuantity} aria-label={L('افزایش تعداد', 'Increase quantity')}><StoreIcon name="plus" size={16} /></button>
              <output className="num" aria-live="polite">{number(line.quantity)}</output>
              <button type="button" onClick={() => void change(line.id, line.quantity - 1)} disabled={busy !== null} aria-label={line.quantity > 1 ? L('کاهش تعداد', 'Decrease quantity') : L('حذف از سبد', 'Remove from cart')}><StoreIcon name={line.quantity > 1 ? 'minus' : 'trash'} size={16} /></button>
            </div>
            <div className="sx-cart-price">
              {line.listPrice > line.unitPrice && <small className="sx-cart-save">{number(Math.round((line.listPrice - line.unitPrice) * line.quantity))} {L('تخفیف', 'off')}</small>}
              <Amount value={line.lineTotal} currency={line.currency} locale={locale} />
            </div>
          </div>
        </li>)}
      </ul>
    </section>

    <aside className="sx-cart-summary" aria-label={L('خلاصهٔ سبد', 'Cart summary')}>
      <dl>
        <div><dt>{L('قیمت کالاها', 'Items')} <span className="num">({number(cart.count)})</span></dt><dd><Amount value={cart.listTotal} currency={cart.currency} locale={locale} /></dd></div>
        {cart.saving > 0 && <div className="is-save"><dt>{L('سود شما از خرید', 'Your savings')}</dt><dd><Amount value={cart.saving} currency={cart.currency} locale={locale} /></dd></div>}
        {cart.bundleOffer && <div className="is-save"><dt>{L('تخفیف', 'Discount')} {cart.bundleOffer.name}</dt><dd>−<Amount value={cart.bundleOffer.discount} currency={cart.currency} locale={locale} /></dd></div>}
        <div className="is-total"><dt>{L('جمع سبد خرید', 'Cart total')}</dt><dd><Amount value={cart.itemsTotal - (cart.bundleOffer?.discount ?? 0)} currency={cart.currency} locale={locale} /></dd></div>
      </dl>
      {cart.hasPhysical && cart.freeShipping?.length ? <FreeShippingProgress offers={cart.freeShipping} total={cart.lines.filter(line => line.kind === 'PHYSICAL').reduce((sum, line) => sum + line.lineTotal, 0)} currency={cart.currency} locale={locale} /> : null}
      {cart.hasPhysical && <p className="sx-cart-hint"><StoreIcon name="truck" size={16} />{cart.shippingByAddress ? L('هزینهٔ ارسال بر اساس شهر، وزن و روش ارسال (پست، تیپاکس، پیک…) در مرحلهٔ بعد محاسبه می‌شود', 'Shipping is calculated at checkout based on the destination, weight and delivery method.') : cart.shipping > 0 ? <>{L('هزینهٔ ارسال:', 'Shipping')} <Amount value={cart.shipping} currency={cart.currency} locale={locale} /> {L('(در مرحلهٔ بعد محاسبه می‌شود)', '(confirmed at checkout)')}</> : L('ارسال این سفارش رایگان است', 'Shipping is free for this order.')}</p>}
      <button type="button" className="sx-btn is-primary is-block is-large" onClick={proceed} disabled={cart.blocked || busy !== null || status === 'loading'} aria-busy={status === 'loading'}>{L('تأیید و تکمیل سفارش', 'Continue to checkout')}</button>
      {cart.blocked && !cart.overLimit && <p className="sx-cart-hint is-warn">{L('برای ادامه، کالاهای دارای هشدار را حذف یا اصلاح کنید.', 'Remove or update items with warnings to continue.')}</p>}
      {note && <p className="sx-cart-hint">{note}</p>}
      <p className="sx-cart-fine">{L('کالاهای سبد رزرو نشده‌اند؛ برای ثبت سفارش، مراحل خرید را تکمیل کنید.', 'Items are reserved when you complete checkout.')}</p>
    </aside>

    <div className="sx-cart-sticky" aria-hidden={false}>
      <div><small>{L('جمع سبد خرید', 'Cart total')}</small><Amount value={cart.itemsTotal - (cart.bundleOffer?.discount ?? 0)} currency={cart.currency} locale={locale} /></div>
      <button type="button" className="sx-btn is-primary" onClick={proceed} disabled={cart.blocked || busy !== null || status === 'loading'} aria-busy={status === 'loading'}>{L('تکمیل سفارش', 'Checkout')}</button>
    </div>
  </div>
}

/**
 * How far the cart is from free shipping: offers already reached say so; the next one shows what is left, with a bar.
 * The place is the rule's own ("در قائم‌شهر"): the address chosen at checkout decides whether it applies.
 */
function FreeShippingProgress({ offers, total, currency, locale }: { offers: NonNullable<Cart['freeShipping']>; total: number; currency: string; locale: StoreCheckoutLocale }) {
  const reached = offers.filter((offer) => total >= offer.min)
  const next = offers.find((offer) => total < offer.min)
  const english = locale === 'en'
  return <div className="sx-free-ship" role="status">
    {reached.map((offer) => <p key={offer.id} className="is-reached"><StoreIcon name="truck" size={16} /><span>{offer.label || (english ? `Free shipping for ${offer.place}` : `ارسال این سفارش ${offer.place} رایگان است`)}</span></p>)}
    {next && <div className="sx-free-next">
      <p><StoreIcon name="truck" size={16} /><span>{english ? 'Add' : 'فقط'} <Amount value={next.min - total} currency={currency} locale={locale} /> {english ? 'for free shipping' : 'تا ارسال رایگان'} {next.place}</span></p>
      <div className="sx-free-bar" role="progressbar" aria-label={`${english ? 'Progress toward free shipping' : 'پیشرفت تا ارسال رایگان'} ${next.place}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, (total / next.min) * 100))}><i style={{ inlineSize: `${Math.min(100, (total / next.min) * 100)}%` }} /></div>
    </div>}
  </div>
}
