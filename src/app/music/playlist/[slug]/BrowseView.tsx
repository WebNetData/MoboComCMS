import PdfDownload from '@/components/content/PdfDownload'
import { contentRouteParams } from '@/shared/routing/params'
import type { Metadata } from 'next'
import ManageBar from '@/components/admin/ManageBar'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getPlaylist, playlistIndexable } from '@/modules/media/server/queries'
import { getViewer } from '@/modules/membership/server/membership'
import { formatDuration } from '@/modules/media/domain/media'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import { getServerLocale } from '@/i18n/server'
import MediaShell from '@/components/media/MediaShell'
import { musicNav } from '@/components/media/nav'
import { VipBadge, VipGate } from '@/components/media/MediaCards'
import { PlayButton, TrackList } from '@/components/media/PlayButton'
import { toPlayerTracks } from '@/components/media/player-types'
import { toPublicPath } from '@/platform/routing/aliases'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'

export type BrowseProps = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: BrowseProps): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([contentRouteParams(params), getServerLocale()])
  const data = await getPlaylist(slug)
  if (!data) return { robots: { index: false } }
  const fa = locale === 'fa'
  const title = fa ? `پلی‌لیست ${data.playlist.title}` : `${data.playlist.titleEn || data.playlist.title} playlist`
  if (!playlistIndexable(data.playlist)) return { title, robots: { index: false, follow: false } }
  return { title, description: data.playlist.description || undefined,
    alternates: { canonical: toPublicPath(`/music/playlist/${encodeURIComponent(data.playlist.slug)}`) } }
}

export default async function PlaylistPage({ params, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('music')
  const [{ slug }, locale, viewer] = await Promise.all([preview ? params : contentRouteParams(params), getServerLocale(), getViewer()])
  const data = await getPlaylist(slug, { publicOnly: !!preview })
  if (!data) notFound()
  const fa = locale === 'fa'
  const { playlist } = data
  const locked = playlist.access === 'MEMBERS' && !viewer.opens
  // Non-members get a short preview of a members-only playlist.
  const tracks = toPlayerTracks(locked ? data.tracks.slice(0, 3) : data.tracks, fa)
  const total = data.tracks.reduce((sum, t) => sum + (t.duration || 0), 0)
  const name = fa ? playlist.title : playlist.titleEn || playlist.title
  const path = `/music/playlist/${encodeURIComponent(playlist.slug)}`
  const indexable = playlistIndexable(playlist)
  const design = indexable ? browseDesign('browse-music-playlist', name, preview, path, playlist.id) : undefined
  const cover = playlist.cover || data.tracks[0]?.cover || ''
  return (
    <MediaShell design={design} section="music" active="playlists" nav={musicNav(fa)} search={{ action: '/music/browse', placeholder: fa ? 'جست‌وجوی آهنگ یا خواننده…' : 'Search songs or artists…' }}>
      {indexable && <CollectionPageMarkup path={path} name={name} description={playlist.description || undefined} />}
      <ManageBar title="مدیریت پلی‌لیست" anyOf={['music.manage']} links={[{ href: `/admin/music/library?tab=playlists&edit=${playlist.id}`, label: 'ویرایش پلی‌لیست' }, { href: '/admin/music/library?tab=playlists', label: 'همهٔ پلی‌لیست‌ها' }]} />
      <div className="container content-pdf-actions"><PdfDownload item={`playlist:${playlist.id}`}/></div>
      <section className="mu-detail-hero is-playlist">
        <div className="mu-hero-bg" style={cover ? { backgroundImage: `url("${cover.replace(/"/g, '%22')}")` } : undefined} aria-hidden="true" />
        <div className="container mu-detail-inner">
          <div className="mu-detail-cover is-album">{cover ? <img src={cover} alt={name} /> : <span className="mu-noart">♫</span>}</div>
          <div className="mu-detail-info">
            <span className="md-eyebrow">{fa ? 'پلی‌لیست' : 'Playlist'}</span>
            <h1>{name}</h1>
            {playlist.description && <div className="mu-detail-desc prose" dangerouslySetInnerHTML={{ __html: playlist.descriptionHtml }} />}
            <div className="mu-hero-tags">
              <span>{data.tracks.length.toLocaleString(fa ? 'fa-IR' : 'en-US')} {fa ? 'آهنگ' : 'tracks'}</span>
              {total > 0 && <span dir="ltr">⏱ {formatDuration(total)}</span>}
              {playlist.access === 'MEMBERS' && <VipBadge fa={fa} />}
            </div>
            <div className="mu-hero-actions">{tracks.length > 0 && <PlayButton tracks={tracks} index={0} variant="big" label={fa ? 'پخش همه' : 'Play all'} />}</div>
          </div>
        </div>
      </section>
      <div className="container md-body">
        {locked && <VipGate fa={fa} loggedIn={!!viewer.userId} next={`/music/playlist/${playlist.slug}`} title={fa ? 'این پلی‌لیست مخصوص اعضای VIP است' : 'This playlist is for VIP members'} />}
        <section className="mu-panel"><TrackList tracks={tracks} /></section>
      </div>
    </MediaShell>
  )
}
