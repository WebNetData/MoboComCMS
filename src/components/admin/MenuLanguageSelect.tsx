'use client'

import { languageName } from '@/i18n/language-direction'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { useTranslationDocument } from '@/i18n/TranslationDocument'

export type MenuLanguage = 'fa' | TranslationLocale

export default function MenuLanguageSelect({ label, value, onChange }: {
  label: string
  value: MenuLanguage
  onChange: (language: MenuLanguage) => void
}) {
  const { codes } = useTranslationDocument()
  const languages = new Set<MenuLanguage>(['fa', 'en', ...codes, value])
  return <label className="sh-field">
    <span>{label}</span>
    <select className="sh-input" value={value} onChange={event => {
      const selected = event.target.value
      if (selected === 'fa' || isTranslationLocale(selected)) onChange(selected)
    }}>
      {[...languages].map(language => <option key={language} value={language}>{languageName(language, 'fa')}</option>)}
    </select>
  </label>
}
