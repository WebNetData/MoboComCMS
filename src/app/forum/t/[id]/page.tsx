import { contentPdfAvailable } from '@/modules/content/server/pdf'
import type { Metadata } from 'next'
import { categoryPath } from '@/modules/forum/domain/tree'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getForumViewer, getTopic, visibleCategories } from '@/modules/forum/server/forum'
import ForumShell from '@/components/forum/ForumShell'
import TopicView, { type TopicData } from '@/components/forum/TopicView'
import { safeJsonLd } from '@/shared/seo/json-ld'
import RecentViewTracker from '@/components/engage/RecentViewTracker'
import Link from '@/components/AppLink'
import { parseItemKey } from '@/modules/content/domain/items'
import { itemCard } from '@/modules/content/server/registry'
import { profileAddress } from '@/modules/identity/domain/profile-address'
import { shareCard } from '@/modules/site/server/seo'
import { catalogItemAlternates } from '@/modules/site/server/catalog-alternates'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string; post?: string }> }

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ id }, { page }] = await Promise.all([params, searchParams])
  const data = await getTopic(Number(id), await getForumViewer(), { page: Number(page) || 1 })
  if (!data) return { title: 'موضوع پیدا نشد', robots: { index: false } }
  const hidden = data.thread.status !== 'VISIBLE' || !data.thread.listed
  const path = `/forum/t/${data.thread.id}`
  return shareCard({
    title: `${data.thread.title} — ${data.category.title}`,
    description: data.description || undefined,
    robots: hidden ? { index: false } : undefined,
    alternates: await catalogItemAlternates({ type: 'thread', id: data.thread.id }, data.page > 1 ? `${path}?page=${data.page}` : path, !hidden && data.page === 1),
    openGraph: { type: 'article', title: data.thread.title, description: data.description || undefined },
  })
}

export default async function TopicPage({ params, searchParams }: Props) {
  await requireModule('forum')
  const [{ id }, { page, post }] = await Promise.all([params, searchParams])
  const viewer = await getForumViewer()
  const data = await getTopic(Number(id), viewer, { page: Number(page) || 1, post: Number(post) || undefined })
  if (!data) notFound()
  const relatedRef = data.thread.itemType && data.thread.itemId ? parseItemKey(`${data.thread.itemType}:${data.thread.itemId}`) : null
  const relatedItem = relatedRef ? await itemCard(relatedRef) : null
  const visible = await visibleCategories(viewer)
  // The way back up: only through forums this viewer may open.
  const trail = categoryPath(visible, data.category.id).map((step) => ({ slug: step.slug, title: step.title }))
  const categories = visible.filter((c) => c.access.create || c.id === data.category.id).map((c) => ({ id: c.id, title: c.title, color: c.color, parentId: c.parentId }))
  // Dates → strings for the client component.
  const serialized = JSON.parse(JSON.stringify(data)) as TopicData
  const first = data.posts.find((p) => p.number === 1)
  const jsonLd = first ? {
    '@context': 'https://schema.org', '@type': 'DiscussionForumPosting', headline: data.thread.title, datePublished: data.thread.createdAt, dateModified: data.thread.lastPostAt,
    author: { '@type': 'Person', name: first.author.name, url: profileAddress(first.author.username) }, text: data.description,
    interactionStatistic: [{ '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: data.thread.replyCount }, { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: data.thread.likeCount }],
  } : null
  return (
    <ForumShell viewer={viewer} category={data.category.slug} wide>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />}
      {viewer.userId && data.thread.status === 'VISIBLE' && data.thread.listed && <RecentViewTracker item={`thread:${data.thread.id}`} />}
      {relatedItem && <nav className="er-topic-context" aria-label="موضوع مرتبط"><span>{data.thread.kind === 'QUESTION' ? 'پرسش دربارهٔ' : 'گفت‌وگو دربارهٔ'}</span><Link href={relatedItem.url}>{relatedItem.title} ←</Link></nav>}
      <TopicView pdfEnabled={await contentPdfAvailable(`thread:${data.thread.id}`)} data={serialized} categories={categories} focusPost={Number(post) || undefined} trail={trail} />
    </ForumShell>
  )
}
