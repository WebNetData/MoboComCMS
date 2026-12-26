import { checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'
import { storeCheckoutLanguagePath, storeCheckoutLocale } from '@/modules/checkout/domain/language'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import { catalogSearchCards } from '@/modules/content/server/translations/catalog'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { resolvePublicCartLanguage } from '@/modules/store/server/cart-language'
import { checkoutCopy } from '@/modules/checkout/server/checkout-copy'
import { authEntryHref } from '@/modules/identity/domain/continuation'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { db } from '@/platform/database/prisma'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import SectionBarSlot from '@/components/site/SectionBarSlot'
import CartPage from '@/components/store/CartPage'
import CartCheckout from '@/components/store/CartCheckout'
import QueryLanguageMenu from '@/components/site/QueryLanguageMenu'
import CheckoutComplements from '@/components/store/CheckoutComplements'
import { ProductRail } from '@/components/store/Storefront'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { getViewer } from '@/modules/membership/server/membership'
import { CART_COOKIE, cartView, type CartView as StoreCart } from '@/modules/store/server/cart'
import type { StoreSettings } from '@/modules/store/domain/store'
import { checkoutComplements } from '@/modules/store/server/checkout-complements'
import { getStoreSettings, productCards } from '@/modules/store/server/catalog'
import { orderPauseMessage } from '@/modules/store/server/order-acceptance'
import OrderPauseNotice from '@/components/store/OrderPauseNotice'
import { deliverySchedule } from '@/modules/shipping/server/shipping'
import { checkoutGatewayOptions } from '@/modules/billing/server/gateways'
import { publishedPageLinks } from '@/modules/site/server/public-pages'
import PurchaseGuideLinks from '@/components/store/PurchaseGuideLinks'

const SHOP_CONTEXT = { route: 'shop' } as const

export const cartMetadata: Metadata = { title: 'سبد خرید', robots: { index: false, follow: false } }
export const checkoutMetadata: Metadata = { title: 'تکمیل سفارش', robots: { index: false, follow: false } }

async function owner() {
  const [viewer, jar] = await Promise.all([getViewer(), cookies()])
  return { userId: viewer.userId, token: jar.get(CART_COOKIE)?.value || null }
}

/** /cart — the shopping cart with suggestions under it. */
export async function CartView({ surface = 'public', localeParam }: { surface?: CheckoutSurface; localeParam?: unknown } = {}) {
  if (!await isStoreEnabled()) notFound()
  const [locale, theme, who] = await Promise.all([getServerLocale(), getServerTheme(), owner()])
  const { language, copy } = await resolvePublicCartLanguage(localeParam)
  const english = language === 'en'
  const [cart, settings, navPages] = await Promise.all([
    cartView(who),
    getStoreSettings(),
    db.page.findMany({ where: { status: 'PUBLISHED', showInNav: true }, orderBy: { sortOrder: 'asc' }, select: { slug: true, title: true, titleEn: true } }).catch(() => []),
  ])
  if (surface === 'dashboard') return <div className="dt-page sx-page sx-cart-page"><OrderPauseNotice message={orderPauseMessage(settings)} /><CartPage initial={cart} note={settings.cartNote} surface={surface} /></div>
  const inCart = cart.lines.map((line) => line.productId)
  const [suggestions, guides, editions, { codes }] = await Promise.all([
    productCards({ id: { notIn: inCart }, stock: { not: 0 } }, [{ soldCount: 'desc' }, { id: 'desc' }], 12),
    publishedPageLinks(settings.purchaseGuidePageIds),
    language === 'fa' || english ? [] : catalogSearchCards(language, inCart.map(id => ({ type: 'product', id }))),
    siteEditions(),
  ])
  const productEditions = Object.fromEntries(editions.map(({ sourceId, title, path }) => [sourceId, { title, path }]))
  return <>
    <ThemeHeader context={SHOP_CONTEXT} theme={theme} locale={english ? 'en' : locale} navPages={navPages} />
    <SectionBarSlot section="shop" />
    <main className="container sx-page sx-cart-page" lang={copy ? languageTag(language) : undefined} dir={copy ? directionOfLanguage(language) : undefined}>
      <QueryLanguageMenu current={language} languages={codes} />
      <OrderPauseNotice message={orderPauseMessage(settings)} />
      <CartPage initial={cart} note={settings.cartNote} locale={english ? 'en' : 'fa'} copy={copy} copyLanguage={copy ? language : undefined} productEditions={productEditions} />
      <PurchaseGuideLinks pages={guides} />
      <ProductRail title={cart.lines.length ? copy?.nextPurchase ?? 'پیشنهاد برای خرید بعدی' : copy?.bestsellers ?? 'پرفروش‌ترین کالاها'} icon="star" products={suggestions} more={english ? '/en/products?sort=bestselling' : '/products?sort=bestselling'} />
    </main>
    <ThemeFooter context={SHOP_CONTEXT} locale={english ? 'en' : locale} navPages={navPages} />
  </>
}

/** /checkout/cart — address, delivery time and payment for the whole cart. */
export async function CartCheckoutView({ surface = 'public', localeParam }: { surface?: CheckoutSurface; localeParam?: unknown } = {}) {
  if (!await isStoreEnabled()) notFound()
  const locale = storeCheckoutLocale(surface === 'public' ? localeParam : null)
  const { language: cartLocale } = await resolvePublicCartLanguage(surface === 'public' ? localeParam : null)
  const who = await owner()
  if (!who.userId) redirect(authEntryHref('/login', storeCheckoutLanguagePath('/checkout/cart', cartLocale)))
  const cart = await cartView(who)
  if (!cart.lines.length || cart.blocked) redirect(storeCheckoutLanguagePath(checkoutPath('/cart', surface), cartLocale))
  const [schedule, gateways, theme, store, copy] = await Promise.all([
    deliverySchedule(), checkoutGatewayOptions(cart.currency), getServerTheme(), getStoreSettings(), checkoutCopy(cartLocale),
  ])
  const guides = surface === 'public' ? await publishedPageLinks(store.purchaseGuidePageIds) : []
  const Surface = surface === 'dashboard' ? 'section' : 'main'
  return <>
    {surface === 'public' && <SiteHeader theme={theme} />}
    <Surface className="container content-surface sh-checkout-page" lang={copy ? languageTag(copy.language) : locale === 'en' ? 'en' : undefined}>
      <CartCheckout locale={locale} cartLocale={cartLocale} copy={copy} orderPauseNotice={orderPauseMessage(store)} giftOptions={{ enabled: store.giftOrdersEnabled, wrapEnabled: store.giftWrapEnabled }} surface={surface} cart={cart} delivery={{ enabled: schedule.settings.enabled, days: schedule.days, pickup: schedule.settings.pickup }} gateways={gateways} />
      <Suspense fallback={null}><CheckoutComplementSection cart={cart} settings={store} english={locale === 'en'} /></Suspense>
      <PurchaseGuideLinks pages={guides} />
    </Surface>
    {surface === 'public' && <SiteFooter />}
  </>
}

async function CheckoutComplementSection({ cart, settings, english }: { cart: StoreCart; settings: StoreSettings; english: boolean }) {
  const items = await checkoutComplements(cart, settings).catch(() => [])
  if (!items.length) return null
  return <CheckoutComplements items={items} fa={!english && await getServerLocale() === 'fa'} />
}
