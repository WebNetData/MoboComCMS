import type { ReactNode } from 'react'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import music from './MusicThemeScope.module.css'
import cinema from './CinemaThemeScope.module.css'
import games from './GamesThemeScope.module.css'
import software from './SoftwareThemeScope.module.css'

import forum from './ForumThemeScope.module.css'
import community from './CommunityThemeScope.module.css'

const scopes = {
  music: music.scope,
  cinema: cinema.scope,
  games: games.scope,
  software: software.scope,
  forum: forum.scope,
  community: community.scope,
}

export default async function MediaThemeScope({ section, appearance, children }: {
  section?: string
  appearance: 'light' | 'dark'
  children: ReactNode
}) {
  if (!section || !Object.hasOwn(scopes, section)) return children

  const target = section as keyof typeof scopes
  const site = await getPublicSiteConfig()
  return <SectionThemeScope target={target} site={site} appearance={appearance}
    className={scopes[target]}>
    {children}
  </SectionThemeScope>
}
