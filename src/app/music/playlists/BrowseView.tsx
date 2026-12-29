import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import type { Metadata } from 'next'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { listingMeta } from '@/modules/seo/domain/seo'
import { toPublicPath } from '@/platform/routing/aliases'
import { requireModule } from '@/extensions/server/modules'
import { getServerLocale } from '@/i18n/server'
import { browseMusicPlaylists } from '@/modules/media/server/queries'
import MusicDirectory from '@/components/media/MusicDirectory'
import { PlaylistCard } from '@/components/media/MediaCards'

export type BrowseProps = { searchParams: Promise<Search> }
type Search = { q?: string; page?: string }

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const [params, locale] = await Promise.all([searchParams, getServerLocale()])
  const seo = listingMeta('/music/playlists', params, ['page'])
  return { title: locale === 'fa' ? 'پلی‌لیست‌های موزیک' : 'Music playlists', alternates: { canonical: toPublicPath(seo.canonical) },
    robots: seo.index ? undefined : { index: false, follow: true } }
}

export default async function MusicPlaylistsPage({ searchParams, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('music')
  const [params, locale] = await Promise.all([searchParams, getServerLocale()])
  const fa = locale === 'fa'
  const result = await browseMusicPlaylists({ q: params.q, page: Number(params.page) })
  return <>
    <CollectionPageMarkup path={listingMeta('/music/playlists', params, ['page']).canonical} name={fa ? 'پلی‌لیست‌های موزیک' : 'Music playlists'} />
    <MusicDirectory preview={preview} kind="playlists" title={fa ? 'پلی‌لیست‌ها' : 'Playlists'} count={result.total} q={String(params.q || '').slice(0, 100)} page={result.page} pages={result.pages} fa={fa}>
      {result.playlists.map((playlist, index) => <PlaylistCard key={playlist.id} playlist={playlist} fa={fa} index={index} />)}
    </MusicDirectory>
  </>
}
