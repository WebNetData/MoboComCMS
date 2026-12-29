import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import type { Metadata } from 'next'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { listingMeta } from '@/modules/seo/domain/seo'
import { toPublicPath } from '@/platform/routing/aliases'
import { requireModule } from '@/extensions/server/modules'
import { getServerLocale } from '@/i18n/server'
import { browseMusicAlbums } from '@/modules/media/server/queries'
import MusicDirectory from '@/components/media/MusicDirectory'
import { AlbumCard } from '@/components/media/MediaCards'

export type BrowseProps = { searchParams: Promise<Search> }
type Search = { q?: string; page?: string }

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const [params, locale] = await Promise.all([searchParams, getServerLocale()])
  const seo = listingMeta('/music/albums', params, ['page'])
  return { title: locale === 'fa' ? 'آلبوم‌های موزیک' : 'Music albums', alternates: { canonical: toPublicPath(seo.canonical) },
    robots: seo.index ? undefined : { index: false, follow: true } }
}

export default async function MusicAlbumsPage({ searchParams, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('music')
  const [params, locale] = await Promise.all([searchParams, getServerLocale()])
  const fa = locale === 'fa'
  const result = await browseMusicAlbums({ q: params.q, page: Number(params.page) })
  return <>
    <CollectionPageMarkup path={listingMeta('/music/albums', params, ['page']).canonical} name={fa ? 'آلبوم‌های موزیک' : 'Music albums'} />
    <MusicDirectory preview={preview} kind="albums" title={fa ? 'آلبوم‌ها' : 'Albums'} count={result.total} q={String(params.q || '').slice(0, 100)} page={result.page} pages={result.pages} fa={fa}>
      {result.albums.map((album) => <AlbumCard key={album.id} album={album} fa={fa} />)}
    </MusicDirectory>
  </>
}
