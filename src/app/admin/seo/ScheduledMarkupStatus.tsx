import { useState } from 'react'
import { editionAuditSectionLabel, type ScheduledMarkupHistory, type ScheduledMarkupLanguage, type ScheduledMarkupReport } from '@/modules/seo/domain/edition-audit'
import { translatedLocales } from '@/modules/content/domain/publication-locales'
import { languageName } from '@/i18n/language-direction'
import styles from './EditionAudit.module.css'

const number = new Intl.NumberFormat('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export function ScheduledMarkupStatus({ report, history }: { report: ScheduledMarkupReport | null; history: ScheduledMarkupHistory }) {
  const [language, setLanguage] = useState<ScheduledMarkupLanguage | ''>('')
  const languages = (['fa', ...translatedLocales] as const).filter(code => history[code])
  const selectedLanguage = language && history[language] ? language : ''
  const sample = selectedLanguage ? history[selectedLanguage] : report
  return <section className="xm-section" aria-labelledby="scheduled-markup-title">
    <details className="card">
      <summary id="scheduled-markup-title">آخرین پایش روزانهٔ سئو</summary>
      {languages.length > 0 && <label className="studio-field">
        <span>زبان گزارش پایش</span>
        <select className="select" value={selectedLanguage} onChange={event => {
          const value = event.target.value
          setLanguage(languages.find(code => code === value) ?? '')
        }}>
          <option value="">آخرین نوبت پایش</option>
          {languages.map(code => <option key={code} value={code}>{languageName(code, 'fa')}</option>)}
        </select>
      </label>}
      {sample ? <>
        <p>
          <time dateTime={sample.startedAt}>{date.format(new Date(sample.startedAt))}</time>
          {' · '}{number.format(sample.rows.length)} نشانی بررسی شد
          {!selectedLanguage && sample.translatedLocale && <> · نسخهٔ اصلی و {languageName(sample.translatedLocale, 'fa')}</>}
        </p>
        {sample.rows.length > 0 && <ul>{sample.rows.map(row => <li key={row.path}>
          {editionAuditSectionLabel(row.section)} · <bdi dir="ltr" className={styles.markupPath}>{row.path}</bdi>
          {' · '}{row.issues ? `${number.format(row.issues)} یافته` : 'بدون یافته'}
        </li>)}</ul>}
      </> : <p>هنوز نتیجه‌ای ثبت نشده است.</p>}
    </details>
  </section>
}
