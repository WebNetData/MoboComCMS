import { cache } from 'react'
import { publicCelebrityProfile } from '@/modules/celebrities/server/celebrities'
import { catalogLanguagePaths } from './catalog-language-paths'

/** When both sources have a live copy in the same language, keep one public alternate. */
export const celebrityEditionAlternates = cache(async (cinemaPersonId: number | null, musicArtistId: number | null): Promise<Record<string, string>> => {
  const [cinema, music] = await Promise.all([
    cinemaPersonId ? catalogLanguagePaths({ type: 'person', id: cinemaPersonId }) : {},
    musicArtistId ? catalogLanguagePaths({ type: 'artist', id: musicArtistId }) : {},
  ])
  return { ...music, ...cinema }
})

export const catalogProfileRoutes = cache(async (type: string, id: number) => {
  if (type !== 'person' && type !== 'artist') return null
  const profile = await publicCelebrityProfile(type === 'person' ? { cinemaPersonId: id } : { musicArtistId: id })
  if (!profile) return null
  return {
    defaultPath: '/celebrities/' + encodeURIComponent(profile.slug),
    links: await celebrityEditionAlternates(profile.cinemaPersonId, profile.musicArtistId),
  }
})
