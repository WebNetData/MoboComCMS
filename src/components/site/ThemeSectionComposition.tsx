import type { ReactNode } from 'react'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import { resolveCodeThemeId } from '@/themes/runtime'
import { resolveSectionComposition } from '@/themes/section-compositions'
import type { ThemeSectionProps } from '@/themes/types'

export default async function ThemeSectionComposition({ fallbackIntro, ...props }: ThemeSectionProps & { fallbackIntro?: ReactNode }) {
  const site = await getPublicSiteConfig()
  const Section = await resolveSectionComposition(resolveCodeThemeId(site))
  return Section ? <Section {...props} /> : <>{fallbackIntro}{props.children}</>
}
