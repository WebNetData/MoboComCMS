import { CartCheckoutView, checkoutMetadata } from '@/modules/store/server/pages/cart'
import { resolvePublicCartLanguage } from '@/modules/store/server/cart-language'
import { checkoutCopy } from '@/modules/checkout/server/checkout-copy'
import { checkoutText } from '@/modules/checkout/domain/checkout-copy'

export const dynamic = 'force-dynamic'
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  const { language } = await resolvePublicCartLanguage((await searchParams).locale)
  const copy = await checkoutCopy(language)
  return { ...checkoutMetadata, title: checkoutText(language === 'en' ? 'en' : 'fa', copy)('تکمیل سفارش', 'Checkout') }
}
export default async function CartCheckoutRoute({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  return <CartCheckoutView localeParam={(await searchParams).locale} />
}
