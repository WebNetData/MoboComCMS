import type { ThemeManifest } from '@/modules/site/config/types'
import { sectionThemeTokens } from '@/themes/section-tokens'

/** SectionThemeFrame's inline styles are owned by the active section palette. */
export function applySectionThemePreview(scope: HTMLElement, theme: ThemeManifest | undefined, appearance: 'light' | 'dark') {
  scope.removeAttribute('style')
  if (!theme) {
    delete scope.dataset.sectionTheme
    return
  }
  scope.dataset.sectionTheme = theme.id
  for (const [key, value] of Object.entries(sectionThemeTokens(theme, appearance))) scope.style.setProperty(key, value)
}
