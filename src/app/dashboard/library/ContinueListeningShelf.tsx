import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { PlayButton } from '@/components/media/PlayButton'
import { toPlayerTracks } from '@/components/media/player-types'
import { contentPath } from '@/platform/routing/aliases'
import { sized } from '@/shared/media/image'
import type { libraryMusicProgress } from '@/modules/music/server/library-progress'

type Item = NonNullable<Awaited<ReturnType<typeof libraryMusicProgress>>>['items'][number]
const percentFa = new Intl.NumberFormat('fa-IR', { style: 'percent' })
const percentEn = new Intl.NumberFormat('en-US', { style: 'percent' })

export default function ContinueListeningShelf({ items, fa }: { items: Item[]; fa: boolean }) {
  if (!items.length) return null
  const tracks = toPlayerTracks(items.map(item => item.track), fa)
  const percent = fa ? percentFa : percentEn
  return <section className="ud-card" aria-labelledby="lb-continue-listening-title">
    <header className="ud-card-head">
      <h2 id="lb-continue-listening-title">{fa ? 'ادامهٔ شنیدن' : 'Continue listening'}</h2>
      <Link href="/music/history">{fa ? 'تاریخچهٔ پخش' : 'Listening history'}</Link>
    </header>
    <ul className="ulib-items ulib-listening">
      {tracks.map((track, index) => <li key={track.id}>
        <Link href={contentPath('track', track.slug, { artist: track.artistSlug })} prefetch={false}>
          {track.cover ? <img src={sized(track.cover, 160)} alt="" loading="lazy" /> : <span className="ulib-noart" aria-hidden="true"><Icon name="music" size={18} /></span>}
          <span><b>{track.title}</b><small><bdi>{track.artist}</bdi> · {fa
            ? `${percent.format(items[index].positionSeconds / items[index].durationSeconds)} شنیده شده`
            : `${percent.format(items[index].positionSeconds / items[index].durationSeconds)} played`}</small></span>
        </Link>
        <PlayButton tracks={tracks} index={index} fromAccount label={fa ? 'ادامهٔ شنیدن' : 'Resume listening to'} />
      </li>)}
    </ul>
  </section>
}
