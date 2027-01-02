import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getServerLocale } from '@/i18n/server'
import { getViewer } from '@/modules/membership/server/membership'
import { watchHistory } from '@/modules/cinema/server/progress'
import MediaShell from '@/components/media/MediaShell'
import { cinemaNav } from '@/components/media/nav'
import { CinemaHistoryContent } from './HistoryView'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'تاریخچهٔ تماشا | Watch history', robots: { index: false, follow: false } }

export default async function CinemaHistoryPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireModule('cinema')
  const [viewer, locale, query] = await Promise.all([getViewer(), getServerLocale(), searchParams])
  if (!viewer.userId) redirect('/login?next=/cinema/history')
  const fa = locale === 'fa'
  const history = await watchHistory(viewer.userId, Number(query.page))
  return <MediaShell section="cinema" active="history" nav={cinemaNav(fa)}
    search={{ action: '/cinema/browse', placeholder: fa ? 'جست‌وجوی فیلم و سریال' : 'Search films and series' }}
    design={{ surface: 'cinema-history', entryId: 0 }}>
    <CinemaHistoryContent fa={fa} history={history} />
  </MediaShell>
}
