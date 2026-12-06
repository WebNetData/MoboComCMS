import type { CSSProperties, ReactNode } from 'react'
import type { ThemeManifest, ThemeSectionTarget } from '@/modules/site/config/types'
import { sectionThemeTokens } from '@/themes/section-tokens'
import { sectionThemeProbeProperty } from '@/themes/section-status'
import AppearanceRuntimeProbe from './AppearanceRuntimeProbe'
import SectionThemePreview from './SectionThemePreview'

export default function SectionThemeFrame({ target, theme, appearance, className, children }: {
  target: ThemeSectionTarget
  theme?: ThemeManifest
  appearance: 'light' | 'dark'
  className: string
  children: ReactNode
}) {
  const tokens = theme ? { ...sectionThemeTokens(theme, appearance), [sectionThemeProbeProperty]: target } as CSSProperties : undefined
  return <div className={className} data-section-theme-target={target} data-section-theme={theme?.id} style={tokens}>
    <SectionThemePreview target={target} appearance={appearance} />
    {theme && <AppearanceRuntimeProbe scope={target} />}
    {children}
  </div>
}
