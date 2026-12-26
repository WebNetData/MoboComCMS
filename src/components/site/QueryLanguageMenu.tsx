'use client'

import LanguageMenu from '@/components/site/LanguageMenu'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'

export default function QueryLanguageMenu({ current, languages, explicitSource = false, canonicalPath }: {
  current: 'fa' | TranslationLocale
  languages: TranslationLocale[]
  explicitSource?: boolean
  canonicalPath?: string
}) {
  const choices = [...new Set(['fa', current, ...languages])]
  if (choices.length < 2) return null
  return <LanguageMenu current={current} languages={choices} choose={code => {
    if (code === current || !choices.includes(code)) return
    const url = new URL(canonicalPath ?? window.location.href, window.location.origin)
    if (url.origin !== window.location.origin) return
    if (isTranslationLocale(code) || explicitSource) url.searchParams.set('locale', code)
    else url.searchParams.delete('locale')
    window.location.assign(url.href)
  }} />
}
