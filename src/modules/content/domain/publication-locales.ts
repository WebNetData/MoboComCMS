import { languageTag } from '@/i18n/language-direction'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { isItemType } from './items'
export { isTranslationLocale, translatedLocales, type TranslationLocale } from '@/i18n/publication-languages'

export const PUBLICATION_LOCALE_HEADER = 'x-mobocom-publication-locale'
export type TranslationKind = 'pages' | 'posts'

const segments = { pages: 'p', posts: 'blog' } as const

export function isTranslationKind(input: unknown): input is TranslationKind {
  return input === 'pages' || input === 'posts'
}

export function translationSlug(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const slug = input.trim().normalize('NFC').toLowerCase()
  return slug.length <= 120 && /^[\p{L}\p{N}\p{M}]+(?:-[\p{L}\p{N}\p{M}]+)*$/u.test(slug) ? slug : null
}

export function localizedPath(locale: TranslationLocale, kind: TranslationKind, slug?: string) {
  return `/${locale}/${segments[kind]}${slug ? '/' + encodeURIComponent(slug) : ''}`
}

export function localizedRequest(path: string) {
  const [, locale, section, ...rest] = path.split('/')
  if (!isTranslationLocale(locale)) return null
  if (section === 'sitemap.xml' && rest.length === 0) return { locale, guardPath: '/' }
  const guardPath = !section && rest.length === 0 ? '/'
    : section === 'catalog' && rest.length === 2 && isItemType(rest[0]) && rest[0] !== 'post' && /^[1-9]\d{0,9}$/.test(rest[1]) ? '/'
    : section === 'blog' && rest.length < 2 ? '/blog'
    : section === 'forms' && rest.length === 1 && /^[a-z0-9-]{1,100}$/.test(rest[0]) ? '/forms'
    : section === 'p' && rest.length === 1 && rest[0] ? '/p' : null
  if (guardPath) return {
    locale, guardPath,
    ...(locale === 'en' ? {} : { rewrite: '/en' + path.slice(locale.length + 1) }),
  }
  return null
}

export function publicationAlternates(defaultPath: string, translations: Record<string, string>) {
  if (!Object.keys(translations).length) return undefined
  return {
    fa: defaultPath,
    ...Object.fromEntries(Object.entries(translations).map(([code, path]) => [languageTag(code), path])),
    'x-default': defaultPath,
  }
}
