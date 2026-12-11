'use client'

import { checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'

import Link from '@/components/AppLink'
import { useState } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import { useSession } from 'next-auth/react'
import { StoreIcon } from '@/components/store/StoreIcons'
import { emptyCart, setLineQuantity, type Cart } from '@/modules/store/ui/cart-client'
import { iranianUnit } from '@/shared/money/format'
import { ShareCartControl } from './SharedCart'

const fa = (value: number) => value.toLocaleString('fa-IR')

export function Amount({ value, currency }: { value: number; currency: string }) {
  const unit = iranianUnit(currency, 'fa-IR')
  return <span className="sx-money"><b className="num">{unit ? Math.round(value).toLocaleString('fa-IR') : new Intl.NumberFormat('fa-IR', { style: 'currency', currency }).format(value)}</b>{unit && <small>{unit}</small>}</span>
}

/** The shopping cart: lines with quantity steppers and the order summary. */
export default function CartPage({ initial, note, surface = 'public' }: { surface?: CheckoutSurface; initial: Cart; note: string }) {
  const router = useRouter()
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
    if (!window.confirm('همهٔ کالاها از سبد حذف شوند؟')) return
    setBusy('all')
    const result = await emptyCart()
    setBusy(null)
    if (result.ok) setCart(result.cart)
  }

  function proceed() {
    if (status === 'loading') return
    router.push(status === 'authenticated' ? checkoutPath('/checkout/cart', surface) : `/login?next=${encodeURIComponent('/checkout/cart')}`)
  }

  if (!cart.lines.length) return <div className="sx-cart-empty">
    <StoreIcon name="cart" size={56} />
    <h1>سبد خرید شما خالی است!</h1>
    <p>{surface === 'dashboard' ? 'سرویس موردنیازتان را انتخاب کنید؛ پیش از پرداخت، موارد سفارش را همین‌جا بررسی می‌کنید.' : 'می‌توانید برای مشاهدهٔ کالاها به صفحهٔ فروشگاه بروید یا پیشنهادهای شگفت‌انگیز را ببینید.'}</p>
    <div><Link href={surface === 'dashboard' ? '/dashboard/order?category=digital' : '/products'} className="sx-btn is-primary">{surface === 'dashboard' ? 'انتخاب خدمت' : 'رفتن به فروشگاه'}</Link>{surface !== 'dashboard' && <Link href="/products?discounted=1&sort=discount" className="sx-btn">شگفت‌انگیزها</Link>}</div>
  </div>

  return <div className="sx-cart">
    <section className="sx-cart-main" aria-labelledby="sx-cart-title">
      <header className="sx-cart-head">
        <div><h1 id="sx-cart-title">سبد خرید</h1><small className="num">{fa(cart.count)} کالا</small></div>
        <button type="button" className="sx-link is-danger" onClick={() => void clear()} disabled={busy !== null}><StoreIcon name="trash" size={16} />حذف همه</button>
      </header>
      {error && <p className="sx-alert" role="alert">{error}</p>}
      {surface === 'public' && <ShareCartControl />}
      {!!cart.overLimit && <p className="sx-cart-hint is-warn" role="status">سبد خرید بیش از حد مجاز ردیف دارد؛ برای ادامهٔ خرید {fa(cart.overLimit)} ردیف را حذف کنید.</p>}
      {!!cart.waiting && <p className="sx-cart-hint is-warn" role="status">سبد خرید پر است. {fa(cart.waiting)} کالا که پیش از ورود انتخاب کرده بودید نگه داشته شده و با خالی شدن جا به سبد اضافه می‌شود.</p>}
      <ul className="sx-cart-lines">
        {cart.lines.map((line) => <li key={line.id} className={line.issue ? 'has-issue' : ''} aria-busy={busy === line.id}>
          <Link href={surface === 'dashboard' && line.kind === 'VIRTUAL' ? `/dashboard/order/products/${encodeURIComponent(line.slug)}` : `/products/${line.slug}`} className="sx-cart-art" aria-label={line.name} tabIndex={-1}>{line.image ? <img src={line.image} alt="" loading="lazy" /> : <StoreIcon name="box" size={34} />}</Link>
          <div className="sx-cart-info">
            <Link href={surface === 'dashboard' && line.kind === 'VIRTUAL' ? `/dashboard/order/products/${encodeURIComponent(line.slug)}` : `/products/${line.slug}`} className="sx-cart-name">{line.name}</Link>
            {line.accountLabel && <p className="sx-cart-given"><strong>{line.accountLabel}</strong></p>}
            <ul className="sx-cart-attrs">
              {Object.entries(line.attributes).map(([key, value]) => <li key={key}>{value}</li>)}
              {!Object.keys(line.attributes).length && line.variantName && <li>{line.variantName}</li>}
              {line.brand && <li><StoreIcon name="store" size={14} />{line.brand}</li>}
              <li>{line.kind === 'PHYSICAL' ? <><StoreIcon name="truck" size={14} />ارسال فروشگاه</> : <><StoreIcon name="bolt" size={14} />{line.instant ? 'تحویل آنی' : 'تحویل دیجیتال'}</>}</li>
            </ul>
            {line.openAmount && <p className="sx-cart-given"><span>مبلغ پرداخت: <b className="num" dir="ltr">{line.openAmount.amount} {line.openAmount.currency}</b></span></p>}
            {!!line.inputs?.length && <p className="sx-cart-given">{line.inputs.map((answer) => <span key={answer.label}>{answer.label}: <b dir="auto">{answer.value}</b></span>)}</p>}
            {line.issue && <p className="sx-cart-issue" role="status">{line.issue}</p>}
          </div>
          <div className="sx-cart-side">
            <div className="sx-qty" role="group" aria-label={`تعداد ${line.name}${line.accountLabel ? ` · ${line.accountLabel}` : ''}`}>
              <button type="button" onClick={() => void change(line.id, line.quantity + 1)} disabled={busy !== null || line.quantity >= line.maxQuantity} aria-label="افزایش تعداد"><StoreIcon name="plus" size={16} /></button>
              <output className="num" aria-live="polite">{fa(line.quantity)}</output>
              <button type="button" onClick={() => void change(line.id, line.quantity - 1)} disabled={busy !== null} aria-label={line.quantity > 1 ? 'کاهش تعداد' : 'حذف از سبد'}><StoreIcon name={line.quantity > 1 ? 'minus' : 'trash'} size={16} /></button>
            </div>
            <div className="sx-cart-price">
              {line.listPrice > line.unitPrice && <small className="sx-cart-save">{Math.round((line.listPrice - line.unitPrice) * line.quantity).toLocaleString('fa-IR')} تخفیف</small>}
              <Amount value={line.lineTotal} currency={line.currency} />
            </div>
          </div>
        </li>)}
      </ul>
    </section>

    <aside className="sx-cart-summary" aria-label="خلاصهٔ سبد">
      <dl>
        <div><dt>قیمت کالاها <span className="num">({fa(cart.count)})</span></dt><dd><Amount value={cart.listTotal} currency={cart.currency} /></dd></div>
        {cart.saving > 0 && <div className="is-save"><dt>سود شما از خرید</dt><dd><Amount value={cart.saving} currency={cart.currency} /></dd></div>}
        {cart.bundleOffer && <div className="is-save"><dt>تخفیف {cart.bundleOffer.name}</dt><dd>−<Amount value={cart.bundleOffer.discount} currency={cart.currency} /></dd></div>}
        <div className="is-total"><dt>جمع سبد خرید</dt><dd><Amount value={cart.itemsTotal - (cart.bundleOffer?.discount ?? 0)} currency={cart.currency} /></dd></div>
      </dl>
      {cart.hasPhysical && cart.freeShipping?.length ? <FreeShippingProgress offers={cart.freeShipping} total={cart.lines.filter(line => line.kind === 'PHYSICAL').reduce((sum, line) => sum + line.lineTotal, 0)} currency={cart.currency} /> : null}
      {cart.hasPhysical && <p className="sx-cart-hint"><StoreIcon name="truck" size={16} />{cart.shippingByAddress ? 'هزینهٔ ارسال بر اساس شهر، وزن و روش ارسال (پست، تیپاکس، پیک…) در مرحلهٔ بعد محاسبه می‌شود' : cart.shipping > 0 ? <>هزینهٔ ارسال: <Amount value={cart.shipping} currency={cart.currency} /> (در مرحلهٔ بعد محاسبه می‌شود)</> : 'ارسال این سفارش رایگان است'}</p>}
      <button type="button" className="sx-btn is-primary is-block is-large" onClick={proceed} disabled={cart.blocked || busy !== null || status === 'loading'} aria-busy={status === 'loading'}>تأیید و تکمیل سفارش</button>
      {cart.blocked && !cart.overLimit && <p className="sx-cart-hint is-warn">برای ادامه، کالاهای دارای هشدار را حذف یا اصلاح کنید.</p>}
      {note && <p className="sx-cart-hint">{note}</p>}
      <p className="sx-cart-fine">کالاهای سبد رزرو نشده‌اند؛ برای ثبت سفارش، مراحل خرید را تکمیل کنید.</p>
    </aside>

    <div className="sx-cart-sticky" aria-hidden={false}>
      <div><small>جمع سبد خرید</small><Amount value={cart.itemsTotal - (cart.bundleOffer?.discount ?? 0)} currency={cart.currency} /></div>
      <button type="button" className="sx-btn is-primary" onClick={proceed} disabled={cart.blocked || busy !== null || status === 'loading'} aria-busy={status === 'loading'}>تکمیل سفارش</button>
    </div>
  </div>
}

/**
 * How far the cart is from free shipping: offers already reached say so; the next one shows what is left, with a bar.
 * The place is the rule's own ("در قائم‌شهر"): the address chosen at checkout decides whether it applies.
 */
function FreeShippingProgress({ offers, total, currency }: { offers: NonNullable<Cart['freeShipping']>; total: number; currency: string }) {
  const reached = offers.filter((offer) => total >= offer.min)
  const next = offers.find((offer) => total < offer.min)
  return <div className="sx-free-ship" role="status">
    {reached.map((offer) => <p key={offer.id} className="is-reached"><StoreIcon name="truck" size={16} /><span>{offer.label || `ارسال این سفارش ${offer.place} رایگان است`}</span></p>)}
    {next && <div className="sx-free-next">
      <p><StoreIcon name="truck" size={16} /><span>فقط <Amount value={next.min - total} currency={currency} /> تا ارسال رایگان {next.place}</span></p>
      <div className="sx-free-bar" role="progressbar" aria-label={`پیشرفت تا ارسال رایگان ${next.place}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, (total / next.min) * 100))}><i style={{ inlineSize: `${Math.min(100, (total / next.min) * 100)}%` }} /></div>
    </div>}
  </div>
}
