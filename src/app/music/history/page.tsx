import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getViewer } from '@/modules/membership/server/membership'
import { getServerLocale } from '@/i18n/server'
import { continueListening, listeningSectionOpen, listListeningHistory } from '@/modules/music/server/listening-history'
import MediaShell from '@/components/media/MediaShell'
import { musicNav } from '@/components/media/nav'
import { MusicHistoryContent } from './HistoryView'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'تاریخچهٔ پخش | Listening history', robots: { index: false } }
type Props = { searchParams: Promise<{ page?: string }> }

export default async function MusicHistoryPage({ searchParams }: Props) {
  await requireModule('music')
  const [viewer, locale, search] = await Promise.all([getViewer(), getServerLocale(), searchParams])
  if (!viewer.userId) redirect('/login?next=/music/history')
  if (!await listeningSectionOpen(viewer.userId)) notFound()
  const fa = locale === 'fa'
  const [history, unfinished] = await Promise.all([listListeningHistory(viewer.userId, search.page), continueListening(viewer.userId)])

  return <MediaShell section="music" active="history" nav={musicNav(fa)} design={{ surface: 'music-history', entryId: 0 }}>
    <MusicHistoryContent fa={fa} history={history} unfinished={unfinished} />
  </MediaShell>
}
