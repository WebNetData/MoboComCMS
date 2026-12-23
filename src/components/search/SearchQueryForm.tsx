'use client'

import { useState } from 'react'
import { languageName } from '@/i18n/language-direction'
import Icon from '@/components/site/Icon'
import LiveSearchInput from './LiveSearchInput'
import styles from './SearchPage.module.css'

export default function SearchQueryForm({ query, locale, codes, type }: {
  query: string
  locale: string | null
  codes: string[]
  type: string
}) {
  const [language, setLanguage] = useState(locale || '')
  const scopedType = language === (locale || '') && type !== 'all' ? type : ''
  return <form className={styles.searchForm} role="search" aria-label="جست‌وجو در موبوکام" action="/search">
    <div className={styles.inputWrap}>
      <Icon name="search" size={22} />
      <LiveSearchInput action="/search" defaultValue={query} searchLocale={language} types={scopedType ? [scopedType] : []}
        className={styles.liveInput} maxLength={100} inputLabel="عبارت جست‌وجو" describedBy="search-help"
        placeholder="نرم‌افزار، بازی، فیلم، آهنگ، محصول یا مقاله…" />
    </div>
    {scopedType && <input type="hidden" name="type" value={scopedType} />}
    {codes.length > 0 && <label className={styles.editionSelect}>
      <span>زبان محتوا</span>
      <select name="lang" value={language} onChange={event => setLanguage(event.target.value)}>
        <option value="">نسخه‌های اصلی</option>
        {codes.map(code => <option key={code} value={code}>{languageName(code, 'fa')}</option>)}
      </select>
    </label>}
    <button type="submit" className={styles.primaryButton}>جست‌وجو<Icon name="arrow" size={18} /></button>
  </form>
}
