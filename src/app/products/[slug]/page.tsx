import ProductView from '@/modules/catalog/server/pages/products/[slug]/page'

export const dynamic = 'force-dynamic'
export { generateMetadata } from '@/modules/catalog/server/pages/products/[slug]/page'
export default async function ProductRoute({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ variant?: string | string[]; locale?: string | string[] }> }) {
  const { variant, locale } = await searchParams
  const selectedVariantId = typeof variant === 'string' && /^[1-9]\d{0,9}$/.test(variant) ? Number(variant) : undefined
  return <ProductView params={params} selectedVariantId={selectedVariantId} checkoutLocaleParam={locale} />
}
