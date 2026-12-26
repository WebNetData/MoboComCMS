'use client'

import { useEffect, useRef, useState } from 'react'
import { languageName } from '@/i18n/language-direction'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import s from '@/components/Growth.module.css'
import { EditionCoverageError, readCoveragePage, type CoverageScope } from './edition-coverage-reader'
import type { NotificationCoverageModule } from '@/modules/notifications/domain/translation-coverage'

type PendingTranslations = { missing: number; unpublished: number; stale: number }
type Counts = { total: number; live: Partial<Record<TranslationLocale, number>>;
  pending?: Partial<Record<TranslationLocale, PendingTranslations>>; modules?: NotificationCoverageModule[] }
export type ModuleCoverageGroup = { id: string; label: string; unit?: 'text' | 'notice'; detail?: string } & (
  { scopes: CoverageScope[]; snapshot?: never } | { snapshot: Counts; scopes?: never }
)
type Scan = { group: number; source: number; after: number; until?: number; current: Counts; finished: (Counts | 'unavailable')[] }
const emptyCounts: Counts = { total: 0, live: {} }
const initial: Scan = { group: 0, source: 0, after: 0, current: emptyCounts, finished: [] }
const formatNumber = new Intl.NumberFormat('fa-IR')
const formatPercent = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 1 })

function appendNotificationModules(current: NotificationCoverageModule[] = [], page: NotificationCoverageModule[]) {
  const grouped = new Map(current.map(row => [row.id, row]))
  for (const row of page) {
    const previous = grouped.get(row.id)
    grouped.set(row.id, { ...row, total: row.total + (previous?.total ?? 0), english: row.english + (previous?.english ?? 0),
      localizedSupport: row.localizedSupport + (previous?.localizedSupport ?? 0),
      localized: row.localized + (previous?.localized ?? 0) })
  }
  return [...grouped.values()].sort((a, b) => a.label.localeCompare(b.label, 'fa'))
}

export default function ModuleEditionCoverage({ groups, codes, initialLocale }: {
  groups: ModuleCoverageGroup[]; codes: TranslationLocale[]; initialLocale: TranslationLocale
}) {
  const [locale, setLocale] = useState(initialLocale)
  const [report, setReport] = useState(initial)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function scan(start: Scan) {
    if (pending.current) return
    const request = new AbortController()
    pending.current = request
    setRunning(true)
    setError('')
    setReport(start)
    let result = start
    const finishGroup = (counts: Counts | 'unavailable'): Scan => ({
      group: result.group + 1, source: 0, after: 0, current: emptyCounts, finished: [...result.finished, counts],
    })
    try {
      while (result.group < groups.length && !request.signal.aborted) {
        const group = groups[result.group]
        if (group.snapshot) {
          result = finishGroup(group.snapshot)
          setReport(result)
          continue
        }
        const { scopes } = group
        const scope = scopes[result.source]
        const notifications = 'kind' in scope && scope.kind === 'notifications'
        const page = await readCoveragePage(scope, result.after, request.signal, result.until).catch(error => {
          if (error instanceof EditionCoverageError && (error.status === 404 || (notifications && error.status === 403))) return null
          throw error
        })
        if (request.signal.aborted) return
        if (!page) {
          result = finishGroup('unavailable')
        } else {
          if (page.counts.length !== codes.length || codes.some(code => !page.counts.some(count => count.code === code))) {
            setReport(initial)
            setError('زبان‌های انتشار تغییر کرده‌اند. صفحه را دوباره بارگذاری کنید.')
            return
          }
          const current = { total: result.current.total + page.total, live: { ...result.current.live },
            pending: { ...result.current.pending },
            ...(page.modules && { modules: appendNotificationModules(result.current.modules, page.modules) }) }
          for (const { code, live, missing, unpublished, stale } of page.counts) {
            current.live[code] = (current.live[code] ?? 0) + live
            const previous = current.pending[code]
            current.pending[code] = {
              missing: (previous?.missing ?? 0) + missing,
              unpublished: (previous?.unpublished ?? 0) + unpublished,
              stale: (previous?.stale ?? 0) + (stale ?? 0),
            }
          }
          if (page.nextAfter !== null) result = { ...result, current, after: page.nextAfter, until: page.until }
          else if (result.source + 1 < scopes.length) result = { ...result, current, source: result.source + 1, after: 0, until: undefined }
          else result = finishGroup(current)
        }
        setReport(result)
      }
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof EditionCoverageError && [401, 403].includes(error.status)) setReport(initial)
      setError((error instanceof Error && error.message) || 'گزارش کامل نشد. دوباره تلاش کنید.')
    } finally {
      pending.current = null
      setRunning(false)
    }
  }

  const done = report.group === groups.length
  const canResume = !done && (report.group > 0 || report.source > 0 || report.after > 0)
  return <section className={s.desk} data-hue="sea" aria-labelledby="module-edition-coverage">
    <h2 id="module-edition-coverage">پوشش ترجمهٔ ماژول‌ها</h2>
    <p>پوشش زبان انتخابی در محتوا، رابط کاربری و صندوق اعلان.</p>
    <div className={s.tools}>
      <label>زبان گزارش<select value={locale} onChange={event => {
        if (isTranslationLocale(event.target.value)) setLocale(event.target.value)
      }}>
        {codes.map(code => <option key={code} value={code}>{languageName(code)}</option>)}
      </select></label>
      {running ? <button type="button" onClick={() => pending.current?.abort()}>توقف بررسی</button> : <>
        <button type="button" className={s.primary} onClick={() => void scan(initial)}>بررسی همهٔ ماژول‌ها</button>
        {canResume && <button type="button" onClick={() => void scan(report)}>ادامهٔ بررسی</button>}
      </>}
    </div>
    <p role="status">{running ? 'در حال بررسی ' + (groups[report.group]?.label ?? '') : done ? 'بررسی پایان یافت' :
      canResume ? 'بررسی متوقف شد' : 'آمادهٔ بررسی'}</p>
    {error && <p role="alert">{error}</p>}
    <ul className={s.coverageModules} role="list" aria-label="گزارش ماژول‌ها">
      {groups.map(({ id, label, unit, snapshot, detail }, index) => {
        const entry = snapshot ?? report.finished[index]
        const live = typeof entry === 'object' ? entry.live[locale] ?? 0 : 0
        const remaining = typeof entry === 'object' ? entry.pending?.[locale] : undefined
        return <li className={s.row} key={id}>
          <div>
            <strong>{label}</strong>
            {!entry ? <small>در انتظار بررسی</small> : entry === 'unavailable' ? <small>در دسترس نیست</small> :
              entry.total === 0 ? <small>{unit === 'notice' ? 'اعلان قابل بررسی ندارد' : unit === 'text' ? 'متن قابل بررسی ندارد' : 'محتوای عمومی ندارد'}</small> : <>
                <small>{formatNumber.format(live)} از {formatNumber.format(entry.total)} {unit === 'notice' ? 'اعلان با نسخهٔ مستقل' : snapshot ? 'متن مستقل' : unit === 'text' ? 'متن با ترجمهٔ به‌روز' : 'محتوای با ترجمهٔ به‌روز'}</small>
                {remaining && unit !== 'notice' && live < entry.total && <small>
                  {formatNumber.format(remaining.missing)} فاقد ترجمه · {formatNumber.format(remaining.unpublished)} بدون انتشار معتبر · {formatNumber.format(remaining.stale)} انتشار قدیمی
                </small>}
                <progress value={live} max={entry.total} aria-label={label + ' · ' + languageName(locale)} />
              </>}
            {detail && <small>{detail}</small>}
            {entry && entry !== 'unavailable' && !!entry.modules?.length && <details>
              <summary>پوشش اعلان به تفکیک ماژول</summary>
              <ul>{entry.modules.map(row => <li key={row.id}>
                {row.label} · {formatNumber.format(locale === 'en' ? row.english : row.localized)} از {formatNumber.format(row.total)}
              </li>)}</ul>
            </details>}
          </div>
          {!!entry && entry !== 'unavailable' && entry.total > 0 && <strong>{formatPercent.format(live / entry.total)}</strong>}
        </li>
      })}
    </ul>
  </section>
}
