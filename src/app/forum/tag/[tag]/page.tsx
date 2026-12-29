import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import TopicListPage from '@/components/forum/TopicListPage'
import type { TopPeriod, TopicFilter } from '@/modules/forum/server/forum'
import { toPublicPath } from '@/platform/routing/aliases'
import { notFound } from 'next/navigation'
import { isPublicForumSeoTag, publicForumTagId } from '@/modules/forum/server/seo-sources'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ tag: string }>; searchParams: Promise<{ page?: string; filter?: string; period?: string }> }

function parseTag(value: string) {
  try {
    const tag = decodeURIComponent(value).toLowerCase()
    return tag.length >= 2 && tag.length <= 30 && !/[^\p{L}\p{N}_-]/u.test(tag) ? tag : null
  } catch { return null }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ tag: value }, query] = await Promise.all([params, searchParams])
  const tag = parseTag(value)
  if (!tag) return { robots: { index: false } }
  const title = `#${tag} — تالار گفتمان`
  if (!await isPublicForumSeoTag(tag)) return { title, robots: { index: false, follow: false } }
  return {
    title, alternates: { canonical: toPublicPath(`/forum/tag/${encodeURIComponent(tag)}`) },
    ...(Object.keys(query).length ? { robots: { index: false, follow: true } } : {}),
  }
}

export default async function ForumTagPage({ params, searchParams }: Props) {
  await requireModule('forum')
  const [{ tag: value }, query] = await Promise.all([params, searchParams])
  const tag = parseTag(value)
  if (!tag) notFound()
  const publicScopeId = await publicForumTagId(tag)
  const indexable = !Object.keys(query).length && !!publicScopeId
  return <>
    {indexable && <CollectionPageMarkup path={`/forum/tag/${encodeURIComponent(tag)}`} name={`#${tag} — تالار گفتمان`} />}
    <TopicListPage tag={tag} publicScopeId={publicScopeId} filter={(query.filter as TopicFilter) || 'latest'} period={query.period as TopPeriod | undefined} page={Number(query.page) || 1} />
  </>
}
