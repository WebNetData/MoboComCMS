import TopicListPage from '@/components/forum/TopicListPage'
import TopicPage from '@/app/forum/t/[id]/BrowseView'
import EntityTopicsPage from '@/app/forum/related/[type]/[id]/BrowseView'
import ForumLayout from '@/app/forum/layout'
import UsersPage from '@/app/forum/users/BrowseView'
import ForumCategoriesPage from '@/app/forum/categories/BrowseView'
import LeaderboardPage from '@/app/forum/leaderboard/BrowseView'
import BadgesPage from '@/app/forum/badges/BrowseView'
import BadgePage from '@/app/forum/badges/[slug]/BrowseView'
import ClubsPage from '@/app/forum/clubs/BrowseView'
import ForumSearchPage from '@/app/forum/search/BrowseView'
import ForumActivityPage from '@/app/forum/activity/BrowseView'
import GroupsPage from '@/app/forum/g/BrowseView'
import GroupPage from '@/app/forum/g/[slug]/BrowseView'
import ForumStaffPage from '@/app/forum/staff/BrowseView'
import ForumFilterPage from '@/app/forum/[filter]/BrowseView'
import GameFranchise from '@/app/games/franchise/[slug]/BrowseView'
import MusicPlaylist from '@/app/music/playlist/[slug]/BrowseView'
import CinemaCategory from '@/app/cinema/category/[...slug]/BrowseView'
import MusicCategory from '@/app/music/category/[...slug]/BrowseView'
import MusicLanguages from '@/app/music/language/[[...slug]]/BrowseView'
import GamesCategory from '@/app/games/category/[...slug]/BrowseView'
import SoftwareCategory from '@/app/software/category/[...slug]/BrowseView'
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
import { SoftwareReleasePreview } from '@/app/software/[slug]/releases/[id]/ReleaseView'
import { isForumBrowse, type BrowseSurface } from '@/modules/site/domain/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

/** Route to the same owner as the public page. Visitor parameters cannot select a template. */
export default function BrowsePreview({ surface, preview, q, sample }: {
  surface: BrowseSurface
  preview: BuilderPreview
  q?: string
  sample?: string
}) {
  const search = { preview, searchParams: Promise.resolve({ q }) }
  const defaults = { preview, searchParams: Promise.resolve({}) }
  if (isForumBrowse(surface)) {
    const views = {
      'browse-forum-users': () => <UsersPage {...search} />,
      'browse-forum-categories': () => <ForumCategoriesPage preview={preview} />,
      'browse-forum-leaderboard': () => <LeaderboardPage {...defaults} />,
      'browse-forum-badges': () => <BadgesPage preview={preview} />,
      'browse-forum-badge': () => sample && <BadgePage preview={preview} params={Promise.resolve({ slug: sample })} />,
      'browse-forum-clubs': () => <ClubsPage preview={preview} />,
      'browse-forum-search': () => <ForumSearchPage {...search} />,
      'browse-forum-activity': () => <ForumActivityPage {...defaults} />,
      'browse-forum-groups': () => <GroupsPage preview={preview} />,
      'browse-forum-group': () => sample && <GroupPage {...defaults} params={Promise.resolve({ slug: sample })} />,
      'browse-forum-topic': () => sample && <TopicPage {...defaults} params={Promise.resolve({ id: sample })} />,
      'browse-forum-game': () => sample && <EntityTopicsPage {...defaults} params={Promise.resolve({ type: 'game', id: sample })} />,
      'browse-forum-software': () => sample && <EntityTopicsPage {...defaults} params={Promise.resolve({ type: 'software', id: sample })} />,
      'browse-forum-studio': () => sample && <EntityTopicsPage {...defaults} params={Promise.resolve({ type: 'studio', id: sample })} />,
      'browse-forum-staff': () => <ForumStaffPage preview={preview} />,
      'browse-forum-category': () => sample && <TopicListPage categorySlug={sample} preview={preview} />,
      'browse-forum-tag': () => sample && <TopicListPage tag={sample} preview={preview} />,
      'browse-forum-latest': () => <ForumFilterPage {...defaults} params={Promise.resolve({ filter: 'latest' })} />,
      'browse-forum-top': () => <ForumFilterPage {...defaults} params={Promise.resolve({ filter: 'top' })} />,
      'browse-forum-unanswered': () => <ForumFilterPage {...defaults} params={Promise.resolve({ filter: 'unanswered' })} />,
      'browse-forum-solved': () => <ForumFilterPage {...defaults} params={Promise.resolve({ filter: 'solved' })} />,
    }
    return <ForumLayout>{views[surface]()}</ForumLayout>
  }
  const category = { ...defaults, params: Promise.resolve({ slug: sample?.split('/') ?? [] }) }
  switch (surface) {
    case 'browse-games-franchise': return sample && <GameFranchise preview={preview} params={Promise.resolve({ slug: sample })} />
    case 'browse-music-playlist': return sample && <MusicPlaylist preview={preview} params={Promise.resolve({ slug: sample })} />
    case 'browse-cinema-category': return <CinemaCategory {...category} />
    case 'browse-music-category': return <MusicCategory {...category} />
    case 'browse-music-languages': return <MusicLanguages {...defaults} params={Promise.resolve({})} />
    case 'browse-music-language': return <MusicLanguages {...category} />
    case 'browse-games-category': return <GamesCategory {...category} />
    case 'browse-software-category': return <SoftwareCategory {...category} />
    case 'browse-games': return <GamesBrowse {...search} />
    case 'browse-music': return <MusicBrowse {...search} />
    case 'browse-software': return <SoftwareBrowse {...search} />
    case 'browse-music-albums': return <Albums {...search} />
    case 'browse-music-playlists': return <Playlists {...search} />
    case 'browse-software-releases': return <Releases {...search} />
    case 'browse-software-release': return sample && <SoftwareReleasePreview id={Number(sample)} preview={preview} />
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
