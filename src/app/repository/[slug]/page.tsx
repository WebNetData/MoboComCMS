import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import Link from '@/components/AppLink'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import JsonLd from '@/components/site/JsonLd'
import PublicationLanguages from '@/components/site/PublicationLanguages'
import BuyBox from '@/components/repository/BuyBox'
import { getServerTheme } from '@/i18n/server'
import { isRepositoryProductSlug } from '@/modules/repository/domain/repository'
import { publicVendorConfig, publicProduct } from '@/modules/repository/server/vendor'
import { pageMeta, siteBase } from '@/modules/site/server/seo'
import { toPublicPath } from '@/platform/routing/aliases'
import { catalogItemAlternates } from '@/modules/site/server/catalog-alternates'

export const dynamic = 'force-dynamic'

const load = cache(async (slug: string) => {
  if (!await publicVendorConfig()) return null
  const product = await publicProduct(slug, true)
  if (!product) return null
  const path = '/repository/' + encodeURIComponent(product.slug)
  const indexable = isRepositoryProductSlug(product.slug) && product.releases.length > 0
  const alternates = indexable ? await catalogItemAlternates({ type: 'repository-package', id: product.id }, path) : null
  return { product, path, indexable, alternates }
})

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const found = await load((await params).slug)
  if (!found) return { robots: { index: false, follow: false } }
  const { product, path, indexable, alternates } = found
  return pageMeta({ title: product.name, description: product.summary, path: alternates?.canonical ?? path,
    languagePaths: alternates?.languages, noIndex: !indexable, locale: 'fa' })
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const found = await load((await params).slug)
  if (!found) notFound()
  const { product, path, indexable, alternates } = found
  const url = indexable ? new URL(toPublicPath(path), await siteBase()).href : null
  return <><SiteHeader theme={await getServerTheme()} /><main className="rp-public" dir="rtl">
    {url && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Product', url, name: product.name,
      description: product.summary || undefined, category: product.kind === 'THEME' ? 'قالب' : 'افزونه' }} />}
    <p><Link href="/repository" className="sa-link">← همهٔ افزونه‌ها و قالب‌ها</Link></p>
    <header><h1>{product.name}</h1><p className="muted">{product.summary}</p><p className="sa-sub">{product.kind === 'THEME' ? 'قالب' : 'افزونه'}{product.author ? ` · ${product.author}` : ''} · {product.downloads.toLocaleString('fa-IR')} دانلود</p></header>
    {alternates?.languages && <PublicationLanguages paths={alternates.languages} current="fa" />}
    <BuyBox productId={product.id} name={product.name} priceLabel={product.priceLabel} free={product.price === '0'} />
    {product.description && <section><h2>معرفی</h2><div style={{ whiteSpace: 'pre-wrap', lineHeight: 2 }}>{product.description}</div></section>}
    <section><h2>نسخه‌ها</h2><ul className="upd-releases">{product.releases.map((r) => <li key={r.version}><b dir="ltr">{r.version}</b><span className="sa-sub">{new Date(r.publishedAt).toLocaleDateString('fa-IR')}{r.requiresCore ? ` · هسته ${r.requiresCore}` : ''}</span>{r.changelog && <span>{r.changelog}</span>}</li>)}</ul></section>
    <p className="sa-hint">هر لایسنس روی {product.siteLimit ? `${product.siteLimit.toLocaleString('fa-IR')} سایت` : 'تعداد نامحدود سایت'} فعال می‌شود و {product.supportDays ? `${product.supportDays.toLocaleString('fa-IR')} روز به‌روزرسانی` : 'به‌روزرسانی همیشگی'} دارد.</p>
  </main><SiteFooter /></>
}
