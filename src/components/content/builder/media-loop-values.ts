import { formatLabel } from '@/modules/cinema/domain/formats'
import { formatDuration, formatRuntime } from '@/modules/media/domain/media'
import type { BuilderMediaFeed } from '@/modules/media/server/queries'
import type { BuilderValues } from '@/modules/site/domain/builder-surfaces'
import { contentPath } from '@/platform/routing/aliases'
import { plainText } from '@/shared/text/plain'

/** Use the media owner's existing card projection and canonical item links. */
export function mediaLoopValues(feed: BuilderMediaFeed, fa: boolean): {
  id: number
  values: BuilderValues & { title: string; url: string; category: string }
}[] {
  const locale = fa ? 'fa-IR' : 'en-US'
  const pick = (title: string, titleEn: string) => fa ? title || titleEn : titleEn || title
  const date = (value: Date) => value.toLocaleDateString(locale, { timeZone: 'UTC' })
  const year = (value: number | null) => value ? value.toLocaleString(locale, { useGrouping: false }) : ''
  const separator = fa ? '، ' : ', '

  switch (feed.kind) {
    case 'tracks':
      return feed.items.map(track => {
        const artist = pick(track.artist.name, track.artist.nameEn)
        return { id: track.id, values: {
          title: pick(track.title, track.titleEn), url: contentPath('track', track.slug, { artist: track.artist.slug }),
          category: track.genre, genre: track.genre, cover: track.cover, kind: fa ? 'آهنگ' : 'Track',
          author: artist, artist, album: track.album ? pick(track.album.title, track.album.titleEn) : '',
          duration: track.duration > 0 ? formatDuration(track.duration) : '', date: date(track.publishedAt),
        } }
      })
    case 'albums':
      return feed.items.map(album => {
        const artist = pick(album.artist.name, album.artist.nameEn)
        const title = pick(album.title, album.titleEn)
        const releaseYear = year(album.year)
        return { id: album.id, values: {
          title, url: contentPath('album', album.slug, { artist: album.artist.slug }),
          category: album.genre, genre: album.genre, cover: album.cover, kind: fa ? 'آلبوم' : 'Album',
          author: artist, artist, album: title, year: releaseYear, date: releaseYear,
          trackCount: album.trackCount.toLocaleString(locale),
        } }
      })
    case 'titles':
      return feed.items.map(item => {
        const kind = formatLabel(item, fa)
        const releaseYear = year(item.year)
        return { id: item.id, values: {
          title: pick(item.title, item.titleEn), url: contentPath('title', item.slug), kind,
          category: item.genres[0] || kind, genre: item.genres.join(separator), cover: item.poster,
          excerpt: plainText(pick(item.summary, item.summaryEn), 120), originalTitle: item.originalTitle,
          year: releaseYear, date: releaseYear, duration: item.runtime > 0 ? formatRuntime(item.runtime, fa) : '',
        } }
      })
    case 'games':
      return feed.items.map(game => ({ id: game.id, values: {
        title: pick(game.title, game.titleEn), url: contentPath('game', game.slug), kind: fa ? 'بازی' : 'Game',
        category: game.genres[0] || '', genre: game.genres.join(separator), cover: game.cover,
        excerpt: plainText(game.summary, 120), author: game.developer, developer: game.developer, publisher: game.publisher,
        platforms: game.platforms.join(separator), date: date(game.releaseDate ?? game.publishedAt),
        year: year(game.releaseDate?.getUTCFullYear() ?? null),
      } }))
    case 'software':
      return feed.items.map(item => ({ id: item.id, values: {
        title: pick(item.title, item.titleEn), url: contentPath('software', item.slug), kind: fa ? 'نرم‌افزار' : 'Software',
        category: item.category, cover: item.cover || item.icon, excerpt: plainText(item.summary, 120),
        author: item.developer, developer: item.developer, version: item.version,
        platforms: item.platforms.join(separator), date: date(item.publishedAt),
      } }))
  }
}
