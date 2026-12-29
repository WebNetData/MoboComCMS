import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import TopicListPage from '@/components/forum/TopicListPage'
import { getForumViewer, visibleCategories, type TopPeriod, type TopicFilter } from '@/modules/forum/server/forum'
import { toPublicPath } from '@/platform/routing/aliases'
import { GUEST } from '@/modules/forum/domain/community'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; filter?: string; period?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const category = (await visibleCategories(await getForumViewer())).find((c) => c.slug === slug)
  if (!category) return { robots: { index: false } }
  if (!(await visibleCategories(GUEST)).some(c => c.id === category.id)) {
    return { title: category.title, robots: { index: false, follow: false } }
  }
  return { title: `${category.title} — تالار گفتمان`, description: category.description || undefined, alternates: { canonical: toPublicPath(`/forum/c/${slug}`) } }
}

export default async function ForumCategoryPage({ params, searchParams }: Props) {
  await requireModule('forum')
  const [{ slug }, { page, filter, period }] = await Promise.all([params, searchParams])
  const category = (await visibleCategories(GUEST)).find(c => c.slug === slug)
  return <>
    {category && <CollectionPageMarkup path={`/forum/c/${slug}`} name={category.title} description={category.description} />}
    <TopicListPage categorySlug={slug} publicScopeId={category?.id} filter={(filter as TopicFilter) || 'latest'} period={period as TopPeriod | undefined} page={Number(page) || 1} />
  </>
}
