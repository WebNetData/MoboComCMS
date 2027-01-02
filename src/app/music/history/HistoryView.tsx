import DesignSurface from '@/components/content/builder/DesignSurface'
import MediaThemeScope from '@/components/media/MediaThemeScope'
import Pager from '@/components/media/Pager'
import { TrackList } from '@/components/media/PlayButton'
import { toPlayerTracks } from '@/components/media/player-types'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import type { continueListening, listListeningHistory } from '@/modules/music/server/listening-history'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import ClearHistoryButton from './ClearHistoryButton'

type History = Awaited<ReturnType<typeof listListeningHistory>>
type Unfinished = Awaited<ReturnType<typeof continueListening>>

export function MusicHistoryContent({ fa, history, unfinished, sample = false }: {
  fa: boolean
  history: History
  unfinished: Unfinished
  sample?: boolean
}) {
  const tracks = toPlayerTracks(history.items.map(item => item.track), fa)
  const resumeTracks = toPlayerTracks(unfinished.map(item => item.track), fa)

  return <div className="container md-body" inert={sample || undefined}>
    <header className="md-page-head mu-personal-head">
      <div>
        <span className="md-eyebrow">{fa ? 'کتابخانهٔ شخصی' : 'Your library'}</span>
        <h1>{fa ? 'تاریخچهٔ پخش' : 'Listening history'}</h1>
        <p className="muted">{fa ? 'آهنگ‌هایی که پخش کرده‌اید فقط در حساب خودتان دیده می‌شوند.' : 'Only you can see the tracks you have played.'}</p>
      </div>
      {history.total > 0 && <ClearHistoryButton fa={fa} />}
    </header>
    {resumeTracks.length > 0 && <section className="mu-panel">
      <header className="md-shelf-head"><h2>{fa ? 'ادامهٔ شنیدن' : 'Continue listening'}</h2></header>
      <TrackList tracks={resumeTracks} numbered={false} fromAccount history={unfinished.map(item => ({
        positionSeconds: item.positionSeconds, durationSeconds: item.durationSeconds,
      }))} />
    </section>}
    <section className="mu-panel">
      <header className="md-shelf-head">
        <h2>{fa ? 'آخرین آهنگ‌ها' : 'Recently played'}</h2>
        <span className="muted">{history.total.toLocaleString(fa ? 'fa-IR' : 'en-US')}</span>
      </header>
      {tracks.length > 0
        ? <TrackList tracks={tracks} numbered={false} history={history.items.map(item => ({
          lastPlayedAt: {
            iso: item.lastPlayedAt.toISOString(),
            label: item.lastPlayedAt.toLocaleString(fa ? 'fa-IR' : 'en-US', { timeZone: 'Asia/Tehran' }),
          },
          playCount: item.playCount,
          positionSeconds: item.completedAt ? 0 : item.positionSeconds,
          durationSeconds: item.durationSeconds,
        }))} />
        : <p className="muted mu-empty">{sample
          ? (fa ? 'پیش‌نمایش حساب بدون سابقهٔ پخش' : 'Sample account with no listening history')
          : (fa ? 'هنوز آهنگی پخش نکرده‌اید.' : 'You have not played any tracks yet.')}</p>}
    </section>
    <Pager page={history.page} pages={history.pages} href={page => `/music/history?page=${page}`} fa={fa} />
  </div>
}

export async function MusicHistoryPreview({ preview }: { preview: BuilderPreview }) {
  const [locale, appearance] = await Promise.all([getServerLocale(), getServerTheme()])
  return <MediaThemeScope section="music" appearance={appearance}>
    <DesignSurface locale={locale} design={{ surface: 'music-history', entryId: 0, preview }}>
      <MusicHistoryContent fa={locale === 'fa'} history={{ items: [], total: 0, page: 1, pages: 1 }}
        unfinished={[]} sample />
    </DesignSurface>
  </MediaThemeScope>
}
