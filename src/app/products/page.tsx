import { nativeFilterKeys } from '@/modules/site/domain/builder-grid'
import { getServerLocale } from '@/i18n/server'
import { pageMeta } from '@/modules/site/server/seo'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { productCategoryName } from '@/modules/catalog/server/seo'
import type { Metadata } from 'next'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import ProductsView from '@/modules/catalog/server/pages/products/page'
import { isCanonicalListingPath } from '@/modules/seo/domain/edition-audit'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  if (!await isStoreEnabled()) return { title: 'فروشگاه', robots: { index: false, follow: false } }
  const [params, locale] = await Promise.all([searchParams, getServerLocale()])
  const filtered = nativeFilterKeys(params).length > 0
  // A category listing is a page of its own: its name in the title and description; an unknown address is not indexed.
  const onlyCategory = typeof params.category === 'string' && nativeFilterKeys(params).length === 1
  const categoryName = onlyCategory ? await productCategoryName(params.category as string) : null
  // Each half of the shop is a store page of its own (?kind=… alone).
  const kind = typeof params.kind === 'string' && nativeFilterKeys(params).length === 1 ? params.kind.toUpperCase() : ''
  const store = kind === 'VIRTUAL' ? { title: 'فروشگاه محصولات دیجیتال', description: 'خرید لایسنس، گیفت‌کارت، اکانت و اشتراک با تحویل آنی در حساب کاربری؛ ضمانت اصالت و پرداخت امن.' }
    : kind === 'PHYSICAL' ? { title: 'فروشگاه کالای فیزیکی', description: 'خرید کالای اصل با ارسال به سراسر کشور، انتخاب روش و زمان ارسال، ضمانت بازگشت و پرداخت امن.' } : null
  if (store) return pageMeta({ ...store, locale, path: `/products?kind=${kind}` })
  // The file store is a page of its own: its name and description from the store settings.
  if (params.files === '1' && nativeFilterKeys(params).every((key) => key === 'files' || key === 'kind')) {
    const { getStoreSettings } = await import('@/modules/store/server/catalog')
    const settings = await getStoreSettings()
    return pageMeta({ title: `${settings.fileStoreName} — ${settings.fileStoreTitle}`, description: settings.fileStoreDescription, locale, path: '/products?files=1' })
  }
  const base = await pageMeta({
    title: categoryName ? `${categoryName} — فروشگاه` : 'فروشگاه',
    description: categoryName ? `خرید آنلاین ${categoryName}: مقایسهٔ قیمت و مشخصات، ارسال سریع، ضمانت اصالت و پرداخت امن.` : 'خرید آنلاین کالاهای فیزیکی و محصولات دیجیتال با ارسال سریع، ضمانت اصالت و پرداخت امن.',
    path: categoryName && typeof params.category === 'string' ? `/products?category=${encodeURIComponent(params.category)}` : '/products',
    locale,
  })
  if (filtered) return categoryName ? base : { ...base, robots: { index: false, follow: true } }
  const landing = await withSectionSeo('store', base)
  return {
    ...landing,
    twitter: { ...base.twitter, card: 'summary_large_image', title: landing.openGraph?.title, description: landing.description ?? undefined },
  }
}

export default async function ProductsRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const unfiltered = nativeFilterKeys(params).length === 0
  const metadata = unfiltered ? null : await generateMetadata({ searchParams })
  const canonical = metadata?.openGraph?.url
  const url = typeof canonical === 'string' ? new URL(canonical) : null
  const path = url ? url.pathname + url.search : null
  const indexable = metadata?.robots && typeof metadata.robots === 'object' && metadata.robots.index === true
  return <>
    {unfiltered && await isStoreEnabled() && <CollectionPageMarkup path="/products" name="فروشگاه" />}
    {indexable && path && isCanonicalListingPath(path, 'store-listing') && typeof metadata?.title === 'string' &&
      <CollectionPageMarkup path={path} name={metadata.title} description={metadata.description ?? undefined} />}
    <ProductsView searchParams={searchParams} />
  </>
}
