import type { ThemeManifest } from '@/modules/site/config/types'
import { readableInk, textShade } from '@/shared/color/contrast'

/** Semantic tokens for a section root. The site's document and chrome retain their own values. */
export function sectionThemeTokens(theme: ThemeManifest, appearance: 'light' | 'dark') {
  const { background, surface, accent, text, muted, border } = appearance === 'light' ? (theme.lightColors ?? theme.colors) : theme.colors
  const accentInk = textShade(accent, [background, surface])
  const onAccent = readableInk(accent)
  return {
    '--bg': background,
    '--bg-soft': surface,
    '--card': surface,
    '--card-hover': 'color-mix(in srgb, var(--card) 94%, var(--text))',
    '--text': text,
    '--muted': muted,
    '--border': border,
    '--primary': accent,
    '--primary-strong': accent,
    '--primary-warm': accent,
    '--primary-soft': 'color-mix(in srgb, var(--primary) 12%, transparent)',
    '--on-primary': onAccent,
    '--accent': accent,
    '--accent-ink': accentInk,
    '--on-accent': onAccent,
    '--sds-theme-accent': accent,
    '--sds-theme-accent-strong': accent,
    '--sds-theme-accent-on': onAccent,
    '--sds-color-background-default-default': background,
    '--sds-color-background-default-secondary': surface,
    '--sds-color-text-default-default': text,
    '--sds-color-text-default-secondary': muted,
    '--sds-color-text-brand-default': accentInk,
    '--sds-color-border-default-default': border,
    '--site-radius': `${theme.radius}px`,
  }
}
