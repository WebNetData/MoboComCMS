import { CartView, cartMetadata } from '@/modules/store/server/pages/cart'
import { storeCheckoutLocale } from '@/modules/checkout/domain/language'

export const dynamic = 'force-dynamic'
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  return storeCheckoutLocale((await searchParams).locale) === 'en' ? { ...cartMetadata, title: 'Shopping cart' } : cartMetadata
}
export default async function CartRoute({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  return <CartView localeParam={(await searchParams).locale} />
}
