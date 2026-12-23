export type StoreCheckoutLocale = 'fa' | 'en'

/** Localize the public checkout views at their existing addresses. */
export function storeCheckoutLanguagePath(path: string, locale: string) {
  if (locale !== 'en') return path
  const match = /^(\/cart|\/checkout\/cart|\/checkout\/product\/[^/\\?#]+)(\?[^#]*)?(#.*)?$/.exec(path)
  if (!match) return path
  const [, pathname, search, fragment = ''] = match
  try {
    const decoded = decodeURIComponent(pathname)
    if (/[%\\?#\s\u0000-\u001f]/.test(decoded) || decoded.split('/').length !== pathname.split('/').length
      || decoded.split('/').some((part) => part === '.' || part === '..')) return path
  } catch { return path }
  if (new URLSearchParams(search).has('locale')) return path
  return `${pathname}${search && search.length > 1 ? search + '&' : '?'}locale=en${fragment}`
}

export function storeCheckoutLocale(value: unknown): StoreCheckoutLocale {
  return value === 'en' ? 'en' : 'fa'
}
