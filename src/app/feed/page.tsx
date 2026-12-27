import { nativeFilterKeys } from '@/modules/site/domain/builder-grid'
import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import { getViewer } from '@/modules/membership/server/membership'
import { FeedPage } from '@/modules/community/server/pages/feed'
import { communityTagPath, normalizeTag } from '@/modules/community/domain/community'
import { hasPublicCommunityTag } from '@/modules/community/server/community'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import { toPublicPath } from '@/platform/routing/aliases'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'

export const dynamic = 'force-dynamic'
type Search = { mode?: string; tag?: string | string[] }

const publicTag = async (value: Search['tag']) => {
  const tag = typeof value === 'string' ? normalizeTag(value) : ''
  return tag && await hasPublicCommunityTag(tag) ? tag : ''
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { tag, mode } = await searchParams
  const canonicalTag = await publicTag(tag)
  if (canonicalTag) return { title: `#${canonicalTag}`, alternates: { canonical: toPublicPath(communityTagPath(canonicalTag)) } }
  if (tag !== undefined || mode === 'following') return { robots: { index: false, follow: true }, alternates: { canonical: toPublicPath('/feed') } }
  return withSectionSeo('community', { title: 'تازه‌ها — جامعهٔ موبوکام', description: 'پست‌ها و فعالیت‌های کاربران موبوکام دربارهٔ بازی، فیلم، موزیک و نرم‌افزار', alternates: { canonical: toPublicPath('/feed') } })
}

export default async function FeedRoute({ searchParams }: { searchParams: Promise<Search> }) {
  await requireModule('community')
  const [viewer, params] = await Promise.all([getViewer(), searchParams])
  const tag = await publicTag(params.tag)
  return <>
    {tag && <CollectionPageMarkup path={communityTagPath(tag)} name={`#${tag}`} />}
    {params.tag === undefined && !params.mode && <CollectionPageMarkup path="/feed" name="تازه‌ها — جامعهٔ موبوکام" />}
    <FeedPage unfiltered={!nativeFilterKeys(params).length} viewerId={viewer.userId ?? null} mode={params.mode} tag={typeof params.tag === 'string' ? params.tag : undefined} />
  </>
}
