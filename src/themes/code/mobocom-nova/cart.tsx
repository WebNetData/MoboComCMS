import { useEffect, useRef, useState } from 'react'
import { Link, loadThemeCart, THEME_CART_EVENT, ThemeIcon, themeClientAmount, type ThemeCart } from '@/themes/sdk/client'
import Drawer from './drawer'

export default function Cart({ locale }: { locale: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef(0)
  const [cart, setCart] = useState<ThemeCart | null>(null)
  const [count, setCount] = useState(0)
  const [failed, setFailed] = useState(false)
  const fa = locale === 'fa'
  const title = fa ? 'سبد خرید' : 'Shopping cart'

  useEffect(() => {
    const changed = (event: Event) => setCount((event as CustomEvent<{ count: number }>).detail.count)
    window.addEventListener(THEME_CART_EVENT, changed)
    return () => { request.current += 1; window.removeEventListener(THEME_CART_EVENT, changed) }
  }, [])

  async function refresh() {
    setFailed(false)
    setCart(null)
    const id = ++request.current
    const result = await loadThemeCart()
    if (request.current !== id || !dialog.current?.open) return
    if (!result.ok) { setFailed(true); return }
    setCount(result.cart.count)
    setCart(result.cart)
  }

  return <>
    <button className="icon-btn cart-trigger" type="button" aria-haspopup="dialog"
      aria-label={count ? `${title} (${count.toLocaleString(locale)})` : title}
      onClick={() => { dialog.current?.showModal(); void refresh() }}>
      <ThemeIcon name="cart" size={22} />
      {count > 0 && <span className="cnt on" aria-hidden="true">{count.toLocaleString(locale)}</span>}
    </button>
    <Drawer dialog={dialog} title={title} close={fa ? 'بستن سبد' : 'Close cart'} end>
      <div className="nova-drawer-body">
        {failed ? <div className="nova-cart-empty">
          <p role="status">{fa ? 'سبد خرید بارگیری نشد.' : 'The cart could not be loaded.'}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>{fa ? 'تلاش دوباره' : 'Try again'}</button>
        </div> : !cart ? <p role="status">{fa ? 'در حال دریافت سبد…' : 'Loading cart…'}</p>
          : cart.lines.length ? <ul className="nova-cart-items">{cart.lines.map(line => <li key={line.id}>
            <div><strong>{line.name}</strong><small>{line.quantity.toLocaleString(locale)} × {themeClientAmount(line.unitPrice, line.currency, locale)}</small></div>
            <bdi>{themeClientAmount(line.lineTotal, line.currency, locale)}</bdi>
          </li>)}</ul> : <div className="nova-cart-empty"><ThemeIcon name="cart" size={34} /><p>{fa ? 'سبد خرید شما خالی است.' : 'Your cart is empty.'}</p></div>}
      </div>
      <div className="nova-drawer-foot">
        {!!cart?.count && <p>{fa ? 'جمع کالاها' : 'Subtotal'} <bdi>{themeClientAmount(cart.itemsTotal, cart.currency, locale)}</bdi></p>}
        <Link className="btn btn-primary" href="/cart" onClick={() => dialog.current?.close()}>{fa ? 'مشاهدهٔ سبد خرید' : 'View cart'}</Link>
      </div>
    </Drawer>
  </>
}
