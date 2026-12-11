import { useEffect, useRef, useState } from 'react'
import { Link, loadThemeCart, THEME_CART_EVENT, ThemeIcon, themeClientAmount, type ThemeCart } from '@/themes/sdk/client'

export default function CartPreview({ locale }: { locale: string }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const request = useRef(0)
  const [cart, setCart] = useState<ThemeCart | null>(null)
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const fa = locale === 'fa'
  const label = fa ? 'سبد خرید' : 'Shopping cart'
  useEffect(() => {
    setReady(true)
    const changed = (event: Event) => setCount((event as CustomEvent<{ count: number }>).detail.count)
    window.addEventListener(THEME_CART_EVENT, changed)
    return () => { request.current += 1; window.removeEventListener(THEME_CART_EVENT, changed) }
  }, [])

  async function open() {
    const dialog = drawer.current
    if (!dialog || dialog.open) return
    setCart(null)
    setError('')
    dialog.showModal()
    const id = ++request.current
    const result = await loadThemeCart()
    if (request.current !== id || !dialog.open) return
    if (result.ok) {
      setCart(result.cart)
      setCount(result.cart.count)
    } else setError(result.error)
  }

  return <>
    <button className="m9-icon-action" type="button" disabled={!ready} aria-label={count ? `${label}، ${count.toLocaleString(locale)}` : label} aria-haspopup="dialog" onClick={open}>
      <ThemeIcon name="cart" size={20} />{count !== null && <span className="m9-count" aria-hidden="true">{count.toLocaleString(locale)}</span>}
    </button>
    <dialog ref={drawer} className="m9-drawer m9-cart" aria-labelledby="m9-cart-title" onClick={event => { if (event.target === event.currentTarget) drawer.current?.close() }}>
      <div className="m9-drawer-inner">
        <div className="m9-drawer-head"><h2 id="m9-cart-title">{label}</h2><form method="dialog"><button type="submit" className="m9-icon-action" aria-label={fa ? 'بستن سبد' : 'Close cart'}><ThemeIcon name="close" size={18} /></button></form></div>
        <div className="m9-drawer-body">
          {error ? <p role="status">{error}</p> : !cart ? <p role="status">{fa ? 'در حال دریافت سبد…' : 'Loading cart…'}</p>
            : cart.lines.length ? <ul className="m9-cart-items">{cart.lines.map(line => <li key={line.id}>
              <span>{line.name}<small>{line.quantity.toLocaleString(locale)} × {themeClientAmount(line.unitPrice, line.currency, locale)}</small></span>
              <bdi>{themeClientAmount(line.lineTotal, line.currency, locale)}</bdi>
            </li>)}</ul> : <p>{fa ? 'سبد خرید شما خالی است.' : 'Your cart is empty.'}</p>}
        </div>
        <div className="m9-drawer-foot">
          {cart && cart.count > 0 && <p>{fa ? 'جمع کالاها' : 'Subtotal'} <bdi>{themeClientAmount(cart.itemsTotal, cart.currency, locale)}</bdi></p>}
          <Link className="m9-button m9-primary" href="/cart" onClick={() => drawer.current?.close()}>{fa ? 'مشاهدهٔ سبد خرید' : 'Open shopping cart'}</Link>
        </div>
      </div>
    </dialog>
  </>
}
