import type { TranslationLocale } from '@/i18n/publication-languages'

const labels = {
  label: ['جست‌وجو در سایت', 'Search the site'],
  suggestions: ['پیشنهادها', 'Suggestions'],
  close: ['بستن', 'Close'],
  examples: ['نرم‌افزار، بازی، فیلم، آهنگ، محصول…', 'Software, games, films, music, products…'],
  query: ['عبارت جست‌وجو', 'Search query'],
  empty: ['نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کنید.', 'No results. Try a different query.'],
  loading: ['در حال جست‌وجو…', 'Searching…'],
  loadError: ['پیشنهادها بارگیری نشدند.', 'Suggestions could not be loaded.'],
  full: ['نمایش همهٔ نتایج', 'Show all results'],
  trigger: ['جست‌وجو', 'Search'],
} as const

const types: Readonly<Record<string, readonly [persian: string, english: string]>> = {
  software: ['نرم‌افزار', 'Software'], game: ['بازی', 'Game'], title: ['فیلم و سریال', 'Film & TV'],
  album: ['آلبوم', 'Album'], track: ['آهنگ', 'Track'], artist: ['هنرمند', 'Artist'],
  product: ['محصول', 'Product'], post: ['مقاله', 'Article'], thread: ['تالار', 'Forum'],
}

export function searchDialogCopy(language: 'fa' | 'en') {
  const index = language === 'fa' ? 0 : 1
  const text = (key: keyof typeof labels) => labels[key][index]
  const itemType = (type: string) => Object.hasOwn(types, type) ? types[type][index] : type
  return { text, itemType }
}

export function searchDialogCoverage(locales: readonly TranslationLocale[]) {
  const entries = [...Object.values(labels), ...Object.values(types)]
  return { total: entries.length, live: Object.fromEntries(locales.map(locale => [locale, locale === 'en' ? entries.filter(([, copy]) => copy.trim()).length : 0])) }
}
