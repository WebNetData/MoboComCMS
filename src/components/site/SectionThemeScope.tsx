import type { ComponentProps } from 'react'
import type { SiteConfig } from '@/modules/site/config/types'
import { resolveSectionThemeForRender } from '@/modules/packages/server/section-themes'
import SectionThemeFrame from './SectionThemeFrame'

export default async function SectionThemeScope({ target, site, ...frame }: Omit<ComponentProps<typeof SectionThemeFrame>, 'theme'> & {
  site: Pick<SiteConfig, 'sectionThemes'>
}) {
  const theme = await resolveSectionThemeForRender(site, target)
  return <SectionThemeFrame {...frame} target={target} theme={theme} />
}
