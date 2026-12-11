'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { useSession } from 'next-auth/react'
import { useI18n } from '@/i18n/LocaleProvider'
import { formatCurrency } from '@/shared/money/client'
import { minorToNumber, toMinor } from '@/shared/money'
import { addBundleToCart } from '@/modules/store/ui/cart-client'
import type { ProductBundleCard } from '@/modules/store/server/bundles'
const COPY = {
  fa: { title: 'بسته‌های قابل خرید', total: 'مجموع بسته', member: 'مخصوص اعضای ویژه', unavailable: 'تعداد کامل بسته موجود نیست', adding: 'در حال افزودن…', add: 'افزودن بسته به سبد', loading: 'در حال دریافت بسته‌ها…', failed: 'دریافت بسته‌ها ناموفق بود.', retry: 'تلاش دوباره', success: 'همهٔ اجزای بسته به سبد اضافه شدند.', cart: 'مشاهدهٔ سبد', addFailed: 'افزودن کامل بسته انجام نشد؛ موجودی را بررسی کنید یا دوباره تلاش کنید.', discount: 'تخفیف بسته', hint: 'تخفیف برای سبدی با همین اقلام و تعداد و بدون کد تخفیف اعمال می‌شود. شیوه و زمان تحویل در تسویه‌حساب مشخص می‌شود.' },
  en: { title: 'Purchasable bundles', total: 'Bundle total', member: 'VIP members only', unavailable: 'The complete bundle is unavailable', adding: 'Adding…', add: 'Add bundle to cart', loading: 'Loading bundles…', failed: 'Could not load bundles.', retry: 'Retry', success: 'All bundle components were added to your cart.', cart: 'View cart', addFailed: 'The complete bundle could not be added. Check availability or retry.', discount: 'Bundle discount', hint: 'The discount applies to carts with the same items and quantities and no coupon. Delivery options appear at checkout.' },
}

function BundleArticle({ item, fa, busy, add }: { item: ProductBundleCard; fa: boolean; busy: number | null; add: (item: ProductBundleCard, selection: Record<number, number>) => void }) {
  const copy = fa ? COPY.fa : COPY.en
  const [picked, setPicked] = useState<Record<number, number>>({})
  const money = (amount: number) => formatCurrency(amount, item.currency, fa ? 'fa-IR' : 'en-US')
  const parts = item.components.map(component => {
    const variant = component.choices.find(choice => choice.id === (picked[component.id] ?? component.variantId))
    return { component, variant, total: toMinor(variant?.unitPrice ?? component.unitPrice, item.currency) * BigInt(component.quantity) }
  })
  const selection = Object.fromEntries(parts.flatMap(({ component, variant }) => variant ? [[component.id, variant.id]] : []))
  const gross = parts.reduce((sum, part) => sum + part.total, 0n)
  const discount = gross * BigInt(item.discountBps) / 10_000n
  const buyable = item.issue !== 'MEMBERS_ONLY' && parts.every(({ component, variant }) => variant?.available ?? component.available)
  return <article className="card mb-3" aria-label={fa ? item.name : item.nameEn || item.name}>
    <h3>{fa ? item.name : item.nameEn || item.name}</h3>
    <ul>{parts.map(({ component, variant, total }) => <li key={component.id}>
      <Link href={`/products/${component.slug}`}>{fa ? component.name : component.nameEn || component.name}</Link>
      {component.choices.length ? <label>{fa ? 'طرح' : 'Variant'} <select className="input" aria-label={`${fa ? 'طرح' : 'Variant'} ${component.name}`} value={variant?.id ?? ''} disabled={busy !== null} onChange={event => setPicked({ ...picked, [component.id]: Number(event.target.value) })}>
        {component.choices.map(option => <option key={option.id} value={option.id} disabled={!option.available}>{option.name}</option>)}
      </select></label> : component.variantName && <span> · {component.variantName}</span>}
      <span className="num"> × {component.quantity.toLocaleString(fa ? 'fa-IR' : 'en-US')} — {money(minorToNumber(total, item.currency))}</span>
    </li>)}</ul>
    {discount > 0n && <p>{copy.discount} · {money(minorToNumber(discount, item.currency))}</p>}
    <p><strong>{copy.total} · {money(minorToNumber(gross - discount, item.currency))}</strong></p>
    {!buyable && <p className="muted">{item.issue === 'MEMBERS_ONLY' ? copy.member : copy.unavailable}</p>}
    <button type="button" className="btn btn-primary" disabled={!buyable || busy !== null} onClick={() => add(item, selection)}>{busy === item.id ? copy.adding : copy.add}</button>
  </article>
}

export default function ProductBundles({ slug }: { slug: string }) {
  const { locale } = useI18n(), { status } = useSession(), fa = locale === 'fa'
  const copy = fa ? COPY.fa : COPY.en
  const [items, setItems] = useState<ProductBundleCard[]>([]), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [attempt, setAttempt] = useState(0), [busy, setBusy] = useState<number | null>(null), [notice, setMessage] = useState<{ error: boolean; text: string; context: string } | null>(null)
  const context = `${slug}:${status}`, message = notice?.context === context ? notice : null
  useEffect(() => {
    const controller = new AbortController(); setState('loading')
    fetch(`/api/products/${encodeURIComponent(slug)}/bundles`, { cache: 'no-store', signal: controller.signal }).then(async response => { if (response.status === 404) return { items: [] }; if (!response.ok) throw Error('bundles'); return response.json() }).then(data => { if (!controller.signal.aborted) { setItems(data.items || []); setState('ready') } }).catch(() => { if (!controller.signal.aborted) setState('error') })
    return () => controller.abort()
  }, [slug, status, attempt])
  async function add(item: ProductBundleCard, selection: Record<number, number>) {
    if (busy !== null) return
    setBusy(item.id); setMessage(null)
    try {
      const result = await addBundleToCart(item.id, selection)
      if (result.ok) setMessage({ error: false, context, text: copy.success })
      else { setMessage({ error: true, context, text: fa ? result.error : copy.addFailed }); setAttempt(value => value + 1) }
    } finally { setBusy(null) }
  }
  if (state === 'ready' && !items.length && !message) return null
  return <section className="store-tab-panel mb-6" aria-label={copy.title}>
    <header className="store-panel-head"><div><h2>{copy.title}</h2><p>{copy.hint}</p></div></header>
    {state === 'loading' && <p role="status" className="muted">{copy.loading}</p>}
    {state === 'error' && <div role="alert"><p>{copy.failed}</p><button type="button" className="btn btn-secondary" onClick={() => setAttempt(value => value + 1)}>{copy.retry}</button></div>}
    {message && <p role={message.error ? 'alert' : 'status'}>{message.text} {!message.error && <Link href="/cart">{copy.cart}</Link>}</p>}
    {state === 'ready' && items.map(item => <BundleArticle key={item.id} item={item} fa={fa} busy={busy} add={add} />)}
  </section>
}
