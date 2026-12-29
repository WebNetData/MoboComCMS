import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import TopicListPage from '@/components/forum/TopicListPage'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import type { TopPeriod, TopicFilter } from '@/modules/forum/server/forum'
import { toPublicPath } from '@/platform/routing/aliases'


// /forum/top, /forum/unread, /forum/new-topics, /forum/bookmarks, /forum/mine, /forum/unanswered, /forum/solved
const FILTERS: Record<string, { filter: TopicFilter; title: string; index: boolean }> = {
  latest: { filter: 'latest', title: 'همهٔ موضوع‌ها', index: true },
  top: { filter: 'top', title: 'برترین موضوع‌ها', index: true },
  unread: { filter: 'unread', title: 'خوانده‌نشده‌ها', index: false },
  'new-topics': { filter: 'new', title: 'موضوع‌های تازه', index: false },
  bookmarks: { filter: 'bookmarks', title: 'نشان‌شده‌ها', index: false },
  mine: { filter: 'mine', title: 'فعالیت من', index: false },
  unanswered: { filter: 'unanswered', title: 'موضوع‌های بی‌پاسخ', index: true },
  solved: { filter: 'solved', title: 'موضوع‌های حل‌شده', index: true },
}

type Props = { params: Promise<{ filter: string }>; searchParams: Promise<{ page?: string; period?: string }> }

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ filter }, query] = await Promise.all([params, searchParams])
  const robots = { index: false, follow: false }
  if (!Object.hasOwn(FILTERS, filter)) return { robots }
  const entry = FILTERS[filter]
  return { title: `${entry.title} — تالار گفتمان`, robots: entry.index && !Object.keys(query).length ? undefined : robots,
    alternates: { canonical: toPublicPath(`/forum/${filter}`) } }
}

export type BrowseProps = Props
export default async function ForumFilterPage({ params, searchParams, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('forum')
  const [{ filter }, query] = await Promise.all([params, searchParams])
  if (!Object.hasOwn(FILTERS, filter)) notFound()
  const entry = FILTERS[filter]
  return <>
    {entry.index && !Object.keys(query).length && <CollectionPageMarkup path={`/forum/${filter}`} name={entry.title} />}
    <TopicListPage preview={preview} filter={entry.filter} period={query.period as TopPeriod | undefined} page={Number(query.page) || 1} />
  </>
}
