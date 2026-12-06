'use client'

import { useEffect } from 'react'
import type { ThemeSectionTarget } from '@/modules/site/config/types'
import { resolveSectionTheme } from '@/themes/runtime'
import { sectionThemeTokens } from '@/themes/section-tokens'
import { validateTheme } from '@/modules/site/config/validation'
import { isSectionPalette } from '@/modules/packages/domain/format'

/** The same-origin Studio frame previews the target using host tokens. */
export default function SectionThemePreview({ target, appearance }: {
  target: ThemeSectionTarget
  appearance: 'light' | 'dark'
}) {
  useEffect(() => {
    const origin = window.location.origin
    const parent = window.parent
    if (parent === window || new URLSearchParams(location.search).get('preview') !== 'studio') return
    try { if (parent.location.pathname !== '/admin/studio') return } catch { return }
    const scope = document.querySelector<HTMLElement>(`[data-section-theme-target="${target}"]`)
    if (!scope) return

    function preview(event: MessageEvent) {
      if (event.origin !== origin || event.source !== parent || !scope) return
      const { data } = event
      if (data?.type !== 'studio-section-theme' || data.target !== target) return
      if (data.themeId !== null && typeof data.themeId !== 'string') return
      let theme = resolveSectionTheme({ sectionThemes: data.themeId ? { [target]: data.themeId } : {} }, target)
      if (data.themeId && !theme) {
        const palette: unknown = data.palette
        if (!validateTheme(palette) || palette.id !== data.themeId || palette.extends !== undefined
            || !isSectionPalette(palette.colors) || !isSectionPalette(palette.lightColors)) return
        theme = palette
      }
      scope.removeAttribute('style')
      if (theme) {
        scope.dataset.sectionTheme = theme.id
        for (const [key, value] of Object.entries(sectionThemeTokens(theme, appearance))) scope.style.setProperty(key, value)
      } else {
        delete scope.dataset.sectionTheme
      }
    }

    window.addEventListener('message', preview)
    parent.postMessage({ type: 'studio-section-theme-ready', target }, origin)
    return () => window.removeEventListener('message', preview)
  }, [appearance, target])
  return null
}
