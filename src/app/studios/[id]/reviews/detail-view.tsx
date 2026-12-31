import type { Metadata } from 'next'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { studioCatalogs } from '../catalogs'
import Link from '@/components/AppLink'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import MediaShell from '@/components/media/MediaShell'
import { studioProfile } from '@/modules/studios/server/queries'
import { studioProductReviews } from '@/modules/studios/server/reviews'
import { StudioReviewCards } from '@/components/studios/StudioReviews'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { toPublicPath } from '@/platform/routing/aliases'
import { cache } from 'react'
import '../../studios.css'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }>; preview?: BuilderPreview }

const reviewArchive = cache(async (id: number, page: number, preview = false) => {
  const { games, software } = await studioCatalogs(preview)
  const profile = await studioProfile(id, { games, software })
  if (!profile) return null
  const { studio } = profile
  const reviews = await studioProductReviews(studio.id, { games, software }, { page, size: 20 })
  return { studio, reviews, software, path: `/studios/${studio.id}/reviews`, title: `دیدگاه‌های محصولات ${studio.name}` }
})

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ id }, { page }] = await Promise.all([params, searchParams])
  const archive = await reviewArchive(Number(id), Number(page))
  if (!archive) return { robots: { index: false } }
  if (!archive.reviews.total) return { title: archive.title, robots: { index: false, follow: false } }
  return {
    title: archive.title, alternates: { canonical: toPublicPath(archive.path) },
    ...(page === undefined ? {} : { robots: { index: false, follow: true } }),
  }
}

export default async function StudioReviewArchive({ params, searchParams, preview }: Props) {
  await requireModule('reviews')
  const [{ id }, { page }] = await Promise.all([params, searchParams])
  const archive = await reviewArchive(Number(id), Number(page), !!preview)
  if (!archive) notFound()
  const { studio, reviews, software, path, title } = archive
  return <MediaShell section={software ? 'software' : 'games'} design={{
    surface: 'studio-reviews', entryId: studio.id, preview, values: {
      title, author: studio.name, cover: studio.logo, url: toPublicPath(path), excerpt: studio.summary.slice(0, 320),
      studioReviews: reviews.total.toLocaleString('fa-IR'),
    },
  }}><div className="container org-page">
    {!!reviews.total && page === undefined && <CollectionPageMarkup path={path} name={title} />}
    <nav className="org-crumbs" aria-label="مسیر صفحه"><Link href="/studios">سازندگان و ناشران</Link><span>›</span><Link href={`/studios/${studio.id}`}>{studio.name}</Link><span>›</span><span>دیدگاه‌ها</span></nav>
    <header className="org-heading"><div><p>تجربهٔ کاربران</p><h1>{title}</h1><span>{reviews.total.toLocaleString('fa-IR')} دیدگاه تأییدشده</span></div></header>
    {reviews.items.length ? <StudioReviewCards reviews={reviews.items} /> : <div className="org-empty">هنوز دیدگاه تأییدشده‌ای برای این محصولات ثبت نشده است.</div>}
    {reviews.pages > 1 && <nav className="org-review-pages" aria-label="صفحه‌بندی دیدگاه‌ها">{reviews.page > 1 && <Link href={`/studios/${id}/reviews?page=${reviews.page - 1}`}>صفحهٔ قبل</Link>}<span>صفحهٔ {reviews.page.toLocaleString('fa-IR')} از {reviews.pages.toLocaleString('fa-IR')}</span>{reviews.page < reviews.pages && <Link href={`/studios/${id}/reviews?page=${reviews.page + 1}`}>صفحهٔ بعد</Link>}</nav>}
  </div></MediaShell>
}
