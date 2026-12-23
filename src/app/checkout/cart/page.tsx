import { CartCheckoutView, checkoutMetadata } from '@/modules/store/server/pages/cart'
import { storeCheckoutLocale } from '@/modules/checkout/domain/language'

export const dynamic = 'force-dynamic'
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  return storeCheckoutLocale((await searchParams).locale) === 'en' ? { ...checkoutMetadata, title: 'Checkout' } : checkoutMetadata
}
export default async function CartCheckoutRoute({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  return <CartCheckoutView localeParam={(await searchParams).locale} />
}
