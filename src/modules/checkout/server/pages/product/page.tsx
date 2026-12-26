import { notFound, redirect } from 'next/navigation'
import { getCarrierSettings } from '@/modules/shipping/server/carriers'
import { addToCart, cartView } from '@/modules/store/server/cart'
import type { Metadata } from 'next'
import { db } from '@/platform/database/prisma'
import { getServerTheme } from '@/i18n/server'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import ProductCheckout from '@/components/store/ProductCheckout'
import { getStoreSettings } from '@/modules/store/server/catalog'
import { orderPauseMessage } from '@/modules/store/server/order-acceptance'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { isPublishedProduct } from '@/modules/catalog/domain/product-publication'
import { checkoutGatewayOptions } from '@/modules/billing/server/gateways'
import { getViewer } from '@/modules/membership/server/membership'
import { deliverySchedule } from '@/modules/shipping/server/shipping'
import { shippingFeeMinor } from '@/modules/shipping/domain/shipping'
import { legacyNumber, normalizeCurrency } from '@/shared/money'
import { opensAudience } from '@/modules/account/server/item-audience'
import { groupDeal } from '@/modules/account/server/user-groups'
import { unitPrice } from '@/modules/store/server/pricing'
import { tierStanding } from '@/modules/membership/server/tiers'
import { authEntryHref } from '@/modules/identity/domain/continuation'
import { storeCheckoutLanguagePath, storeCheckoutLocale } from '@/modules/checkout/domain/language'
import { activePaymentResultLocale } from '@/modules/billing/server/payment-result-languages'
import { checkoutCopy } from '@/modules/checkout/server/checkout-copy'
import { checkoutText } from '@/modules/checkout/domain/checkout-copy'
import { languageTag } from '@/i18n/language-direction'
import { LocaleProvider } from '@/i18n/LocaleProvider'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ variant?: string | string[]; locale?: string | string[] }> }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const language = await activePaymentResultLocale((await searchParams).locale) ?? 'fa'
  const title = checkoutText(storeCheckoutLocale(language), await checkoutCopy(language))('تکمیل سفارش', 'Checkout')
  return { title, robots: { index: false, follow: false } }
}

/**
 * Last step for a physical product (Digikala style): pick one of the saved
 * addresses, a delivery day and time window, then pay. Digital products keep
 * the one-click buy on the product page.
 */
export default async function ProductCheckoutPage({ params, searchParams }: Props) {
  const [{ slug }, { variant: variantParam, locale: localeParam }] = await Promise.all([params, searchParams])
  const resultLocale = await activePaymentResultLocale(localeParam)
  const locale = storeCheckoutLocale(resultLocale)
  if (!await isStoreEnabled()) notFound()
  const product = await db.product.findUnique({ where: { slug }, include: { variants: { where: { active: true }, orderBy: { id: 'asc' } } } })
  if (!product || !(isPublishedProduct(product) && await opensAudience(product.audienceGroups, 'product'))) notFound()
  const nativePath = `/products/${encodeURIComponent(product.slug)}`
  const productPath = resultLocale && resultLocale !== 'fa' && resultLocale !== 'en'
    ? storeCheckoutLanguagePath(nativePath, resultLocale)
    : `${locale === 'en' ? '/en' : ''}${nativePath}`
  if (product.kind !== 'PHYSICAL') redirect(productPath)
  const variantId = typeof variantParam === 'string' ? Number(variantParam) || 0 : 0
  const variant = variantId ? product.variants.find((row) => row.id === variantId) || null : null
  if (product.variants.length && !variant) redirect(productPath)

  const viewer = await getViewer()
  const here = `/checkout/product/${product.slug}${variant ? `?variant=${variant.id}` : ''}`
  if (!viewer.userId) redirect(authEntryHref('/login', storeCheckoutLanguagePath(here, resultLocale ?? locale)))
  if (product.access === 'MEMBERS' && !viewer.opens) redirect('/vip')

  // With carriers on, shipping is priced per address and carrier: "buy now" goes through the cart checkout.
  if ((await getCarrierSettings()).enabled) {
    const owner = { userId: viewer.userId, token: null }
    const cart = await cartView(owner)
    if (!cart.lines.some((line) => line.productId === product.id && (line.variantId || null) === (variant?.id || null))) await addToCart(owner, { productId: product.id, variantId: variant?.id || null, quantity: 1 }).catch(() => null)
    redirect(storeCheckoutLanguagePath('/checkout/cart', resultLocale ?? locale))
  }

  const currency = normalizeCurrency(product.currency)
  const { regularMinor, unitMinor: itemMinor } = unitPrice(product, variant, viewer.member, undefined, await groupDeal(viewer.userId, [product.id]))
  const [schedule, gateways, store, copy] = await Promise.all([
    deliverySchedule(), checkoutGatewayOptions(currency), getStoreSettings(), checkoutCopy(resultLocale ?? locale),
  ])
  const shippingMinor = (await tierStanding(viewer.userId))?.freeShipping ? 0n : shippingFeeMinor(schedule.settings, currency, itemMinor)
  const inStock = product.stock !== 0 && (!variant || variant.stock !== 0)

  return <>
    <SiteHeader theme={await getServerTheme()} />
    <main className="container content-surface sh-checkout-page" lang={copy ? languageTag(copy.language) : locale === 'en' ? 'en' : undefined}>
      <LocaleProvider locale={locale}>
        <ProductCheckout
          locale={locale}
          resultLocale={resultLocale}
          copy={copy}
          productPath={productPath}
          orderPauseNotice={orderPauseMessage(store)}
          item={{
            purchaseInfo: (await import('@/modules/store/domain/purchase-info')).readPurchaseInfo(product.purchaseInfo),
            productId: product.id, name: product.name, image: product.image,
            variantId: variant?.id || null, variantName: variant?.name || '', inStock,
            currency, price: legacyNumber(itemMinor, currency), regularPrice: legacyNumber(regularMinor, currency), shipping: legacyNumber(shippingMinor, currency),
          }}
          delivery={{ enabled: schedule.settings.enabled, days: schedule.days, pickup: schedule.settings.pickup }}
          gateways={gateways}
        />
      </LocaleProvider>
    </main>
    <SiteFooter />
  </>
}
