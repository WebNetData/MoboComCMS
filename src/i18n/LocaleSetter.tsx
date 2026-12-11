'use client'

import { useEffect } from 'react'
import { dirOf } from './config'
import type { Locale } from './dictionaries'

export default function LocaleSetter({ locale, theme, documentLanguage = locale }: { locale: Locale; theme: string; documentLanguage?: string }) {
  useEffect(() => {
    const html = document.documentElement
    const language = html.hasAttribute('data-translation-failed') ? locale : documentLanguage
    html.setAttribute('lang', language)
    html.setAttribute('data-theme', theme)
    // While the page is translated (layout: data-translated), the translation's direction stays.
    const translated = html.getAttribute('data-translated')
    const dir = translated === 'ltr' || translated === 'rtl' ? translated : dirOf(language)
    html.setAttribute('dir', dir)
    document.cookie = `theme=${theme};path=/;max-age=31536000`
  }, [locale, theme, documentLanguage])
  return null
}
