import '@/app/dashboard-tidy.css'
import '@/app/shipping.css'
import '@/app/store-pro.css'
import '@/app/store-cards.css'
import { CartView, cartMetadata } from '@/modules/store/server/pages/cart'
import { resolvePublicCartLanguage } from '@/modules/store/server/cart-language'

export const dynamic = 'force-dynamic'
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  const { copy } = await resolvePublicCartLanguage((await searchParams).locale)
  return copy ? { ...cartMetadata, title: copy.cartTitle } : cartMetadata
}
export default async function CartRoute({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  return <CartView localeParam={(await searchParams).locale} />
}
