import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'

export type StoreCheckoutLocale = 'fa' | 'en'

/** Keep the selected language on cart, shared cart and checkout navigation. */
export function storeCheckoutLanguagePath(path: string, locale: string) {
  if (!isTranslationLocale(locale)) return path
  const match = /^(\/cart|\/shared-cart\/[a-f0-9]{48}|\/checkout\/cart|\/(?:checkout\/product|products)\/[^/\\?#]+|\/dashboard\/orders(?:\/[1-9]\d{0,9}(?:\/gift)?)?)(\?[^#]*)?(#.*)?$/.exec(path)
  if (!match) return path
  const [, pathname, search, fragment = ''] = match
  try {
    const decoded = decodeURIComponent(pathname)
    if (/[%\\?#\s\u0000-\u001f]/.test(decoded) || decoded.split('/').length !== pathname.split('/').length
      || decoded.split('/').some((part) => part === '.' || part === '..')) return path
  } catch { return path }
  if (new URLSearchParams(search).has('locale')) return path
  return `${pathname}${search && search.length > 1 ? search + '&' : '?'}locale=${locale}${fragment}`
}

export function storeCartLocale(value: unknown): 'fa' | TranslationLocale {
  return isTranslationLocale(value) ? value : 'fa'
}

export function storeCheckoutLocale(value: unknown): StoreCheckoutLocale {
  return value === 'en' ? 'en' : 'fa'
}
