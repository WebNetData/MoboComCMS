import { contentPdfAvailable } from '@/modules/content/server/pdf'
import type { Metadata } from 'next'
import { categoryPath } from '@/modules/forum/domain/tree'
import { GUEST } from '@/modules/forum/domain/community'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getForumViewer, getTopic, visibleCategories } from '@/modules/forum/server/forum'
import ForumShell from '@/components/forum/ForumShell'
import TopicView, { type TopicData } from '@/components/forum/TopicView'
import JsonLd from '@/components/site/JsonLd'
import RecentViewTracker from '@/components/engage/RecentViewTracker'
import Link from '@/components/AppLink'
import { parseItemKey } from '@/modules/content/domain/items'
import { itemCard } from '@/modules/content/server/registry'
import { profileAddress } from '@/modules/identity/domain/profile-address'
import { shareCard, siteBase } from '@/modules/site/server/seo'
import { catalogItemAlternates } from '@/modules/site/server/catalog-alternates'
import { toPublicPath } from '@/platform/routing/aliases'

import { browseDesign } from '@/modules/site/server/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { publicForumTopicRows } from '@/modules/forum/server/seo-sources'
export type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string; post?: string }> }
type Topic = NonNullable<Awaited<ReturnType<typeof getTopic>>>

async function publicTopic(data: Topic) {
  return data.thread.status === 'VISIBLE' && data.thread.listed &&
    (await visibleCategories(GUEST)).some(category => category.id === data.category.id)
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ id }, { page, post }, viewer] = await Promise.all([params, searchParams, getForumViewer()])
  const data = await getTopic(Number(id), viewer, { page: Number(page) || 1, post: Number(post) || undefined, trackRead: false })
  if (!data) return { title: 'موضوع پیدا نشد', robots: { index: false } }
  const indexable = await publicTopic(data)
  const path = `/forum/t/${data.thread.id}`
  const description = indexable && data.posts[0]?.status === 'VISIBLE' ? data.description || undefined : undefined
  return shareCard({
    title: `${data.thread.title} — ${data.category.title}`,
    description,
    robots: indexable ? undefined : { index: false, follow: false },
    alternates: await catalogItemAlternates({ type: 'thread', id: data.thread.id }, data.page > 1 ? `${path}?page=${data.page}` : path, indexable && data.page === 1),
    openGraph: { type: 'article', title: data.thread.title, description },
  })
}

export default async function TopicPage({ params, searchParams, preview }: Props & { preview?: BuilderPreview }) {
  await requireModule('forum')
  const [{ id }, { page, post }, viewer] = await Promise.all([params, searchParams, preview ? GUEST : getForumViewer()])
  const data = await getTopic(Number(id), viewer, {
    page: Number(page) || 1, post: Number(post) || undefined, trackRead: !preview,
  })
  if (!data) notFound()
  const first = data.page === 1 && data.posts.find(item => item.number === 1 && item.status === 'VISIBLE')
  const eligible = data.page === 1 ? !!first && await publicTopic(data)
    : (await publicForumTopicRows(1, { ids: [data.thread.id] })).length > 0
  if (preview && !eligible) notFound()
  const path = `/forum/t/${data.thread.id}`
  const design = eligible ? browseDesign('browse-forum-topic', data.thread.title, preview, path, data.thread.id) : undefined
  const relatedRef = data.thread.itemType && data.thread.itemId ? parseItemKey(`${data.thread.itemType}:${data.thread.itemId}`) : null
  const [relatedItem, visible, pdfEnabled] = await Promise.all([
    relatedRef ? itemCard(relatedRef) : null, visibleCategories(viewer),
    preview ? false : contentPdfAvailable(`thread:${data.thread.id}`),
  ])
  // The way back up: only through forums this viewer may open.
  const trail = categoryPath(visible, data.category.id).map((step) => ({ slug: step.slug, title: step.title }))
  const categories = visible.filter((c) => c.access.create || c.id === data.category.id).map((c) => ({ id: c.id, title: c.title, color: c.color, parentId: c.parentId }))
  // Dates → strings for the client component.
  const serialized = JSON.parse(JSON.stringify(data)) as TopicData
  const base = first && eligible && !preview ? await siteBase() : null
  const jsonLd = first && base ? {
    '@context': 'https://schema.org', '@type': 'DiscussionForumPosting', headline: data.thread.title, datePublished: data.thread.createdAt, dateModified: data.thread.lastPostAt,
    url: new URL(toPublicPath(`/forum/t/${data.thread.id}`), base).href, inLanguage: 'fa',
    author: { '@type': 'Person', name: first.author.name, url: new URL(toPublicPath(profileAddress(first.author.username)), base).href }, text: data.description,
    interactionStatistic: [{ '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: data.thread.replyCount }, { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: data.thread.likeCount }],
  } : null
  return (
    <ForumShell design={design} viewer={viewer} category={data.category.slug} wide>
      {jsonLd && <JsonLd data={jsonLd} />}
      {!preview && viewer.userId && data.thread.status === 'VISIBLE' && data.thread.listed && <RecentViewTracker item={`thread:${data.thread.id}`} />}
      {relatedItem && <nav className="er-topic-context" aria-label="موضوع مرتبط"><span>{data.thread.kind === 'QUESTION' ? 'پرسش دربارهٔ' : 'گفت‌وگو دربارهٔ'}</span><Link href={relatedItem.url}>{relatedItem.title} ←</Link></nav>}
      <TopicView preview={!!preview} pdfEnabled={pdfEnabled} data={serialized} categories={categories} focusPost={Number(post) || undefined} trail={trail} />
    </ForumShell>
  )
}
