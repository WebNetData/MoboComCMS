import CinemaBrowse from '@/app/cinema/browse/BrowseView'
import GamesBrowse from '@/app/games/browse/BrowseView'
import MusicBrowse from '@/app/music/browse/BrowseView'
import SoftwareBrowse from '@/app/software/browse/BrowseView'
import CinemaCalendar from '@/app/cinema/calendar/BrowseView'
import GamesCalendar from '@/app/games/calendar/BrowseView'
import GamesTop from '@/app/games/top/BrowseView'
import Franchises from '@/app/games/franchises/BrowseView'
import Albums from '@/app/music/albums/BrowseView'
import Playlists from '@/app/music/playlists/BrowseView'
import Releases from '@/app/software/releases/BrowseView'
import type { BrowseSurface } from '@/modules/site/domain/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

/** Route to the same owner as the public page. Visitor parameters cannot select a template. */
export default function BrowsePreview({ surface, preview, q }: {
  surface: BrowseSurface
  preview: BuilderPreview
  q?: string
}) {
  const search = { preview, searchParams: Promise.resolve({ q }) }
  const defaults = { preview, searchParams: Promise.resolve({}) }
  switch (surface) {
    case 'browse-games': return <GamesBrowse {...search} />
    case 'browse-music': return <MusicBrowse {...search} />
    case 'browse-software': return <SoftwareBrowse {...search} />
    case 'browse-music-albums': return <Albums {...search} />
    case 'browse-music-playlists': return <Playlists {...search} />
    case 'browse-software-releases': return <Releases {...search} />
    case 'browse-games-franchises': return <Franchises preview={preview} />
    case 'browse-games-top': return <GamesTop {...defaults} />
    case 'browse-games-calendar': return <GamesCalendar {...defaults} />
    case 'browse-episodes-calendar': return <CinemaCalendar {...defaults} />
    case 'browse-films-calendar': return <CinemaCalendar preview={preview} searchParams={Promise.resolve({ kind: 'films' })} />
    case 'browse-cinema': return <CinemaBrowse {...search} />
    case 'browse-movie':
    case 'browse-series': {
      const kind = surface === 'browse-movie' ? 'MOVIE' : 'SERIES'
      return <CinemaBrowse preview={preview} searchParams={Promise.resolve({ q, kind })} />
    }
  }
  const unknownSurface: never = surface
  return unknownSurface
}
