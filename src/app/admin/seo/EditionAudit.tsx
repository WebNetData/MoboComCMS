import { useEffect, useState } from 'react'
import { languageName } from '@/i18n/language-direction'
import { editionAuditSectionLabel, editionAuditSections, validEditionAuditPath, type EditionAudit, type EditionAuditSection } from '@/modules/seo/domain/edition-audit'
import styles from './EditionAudit.module.css'
import { EditionMarkupCheck } from './EditionMarkupCheck'

const labels: Record<string, string> = {
  'description-missing': 'بدون توضیح اختصاصی',
  'description-short': 'توضیح کوتاه‌تر از ۵۰ حرف',
  'description-long': 'توضیح بلندتر از ۱۷۰ حرف',
  'image-missing': 'بدون تصویر شاخص',
  'title-long': 'عنوان بلندتر از ۷۰ حرف',
  'title-duplicate': 'عنوان تکراری در نمونهٔ این بخش',
  'edition-canonical-invalid': 'نشانی canonical با مسیر این نسخه سازگار نیست',
  'edition-source-invalid': 'نشانی اصلی نسخهٔ فارسی معتبر نیست',
  'edition-alternate-self-mismatch': 'پیوند hreflang به همین نسخه گم شده یا متفاوت است',
  'edition-alternate-invalid': 'یکی از پیوندهای hreflang با زبان یا مسیر انتشار سازگار نیست',
}
const number = new Intl.NumberFormat('fa-IR')

export function EditionAuditPanel() {
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState('')
  const [section, setSection] = useState('')
  const [page, setPage] = useState(1)
  const [cursors, setCursors] = useState([0])
  const [retry, setRetry] = useState(0)
  const [response, setResponse] = useState<{ key: string; report?: EditionAudit; locales: EditionAudit['locales']; error?: string }>()
  const url = '/api/admin/seo?' + new URLSearchParams({
    view: 'editions', lang, section, page: String(page), after: String(cursors[cursors.length - 1]),
  })
  const key = url + ':' + retry
  const settled = response?.key === key ? response : undefined
  const report = settled?.report
  const languages = response?.locales ?? []
  const original = report?.locale === 'fa'

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    async function load() {
      const result = await fetch(url, { cache: 'no-store', signal: controller.signal }).catch(() => null)
      const data = await result?.json().catch(() => null)
      if (controller.signal.aborted) return
      setResponse(previous => result?.ok && data?.report
        ? { key, report: data.report, locales: data.report.locales }
        : { key, locales: previous?.locales ?? [], error: data?.error || 'گزارش نسخه‌های زبانی دریافت نشد.' })
    }
    void load()
    return () => controller.abort()
  }, [open, key, url])

  function resetSample() {
    setCursors([0])
    setPage(1)
  }

  function nextSample(group: EditionAuditSection, cursor: number | null) {
    if (cursor === null) return
    if (!lang && report?.locale) setLang(report.locale)
    setCursors(previous => [...(section === group ? previous : [0]), cursor])
    setSection(group)
    setPage(1)
  }

  return <section className="xm-section">
    <details className="card" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>سلامت سئوی نسخه‌های زبانی</summary>
      {open && <div className={styles.content}>
        {response && <div className="fa-inline fa-wrap">
          <label className="studio-field">
            <span>زبان انتشار</span>
            <select className="select" value={lang || response.report?.locale || 'fa'} onChange={event => { setLang(event.currentTarget.value); resetSample() }}>
              <option value="fa">نسخهٔ اصلی فارسی</option>
              {languages.map(code => <option key={code} value={code}>{languageName(code, 'fa')}</option>)}
            </select>
          </label>
          <label className="studio-field">
            <span>بخش انتشار</span>
            <select className="select" value={section} onChange={event => { setSection(event.currentTarget.value); resetSample() }}>
              <option value="">همهٔ بخش‌ها</option>
              {editionAuditSections.map(value => <option key={value} value={value}>{editionAuditSectionLabel(value)}</option>)}
            </select>
          </label>
        </div>}
        {!settled && <p className="muted" role="status">در حال بررسی نسخه‌های منتشرشده…</p>}
        {settled?.error && <div className="fa-inline fa-wrap">
          <p role="alert">{settled.error}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
            setLang(''); setSection(''); resetSample(); setRetry(value => value + 1)
          }}>بازخوانی با فیلتر پیش‌فرض</button>
        </div>}
        {report && !report.locale && <p className="muted">هیچ زبان انتشار فعالی وجود ندارد.</p>}
        {report?.locale && <>
          <p className="muted">{original
            ? 'نمونه‌های نسخهٔ اصلی از نشانی‌های عمومی نقشهٔ سایت انتخاب می‌شوند.'
            : 'نشانی‌ها و پیوندهای زبانی در دادهٔ نقشهٔ سایت بررسی می‌شوند.'}</p>
          {report.markupSamples.length > 0
            ? <EditionMarkupCheck samples={report.markupSamples} publicOrigin={report.publicOrigin} />
            : original && <p role="status">در این بازه نشانی عمومی برای بررسی HTML پیدا نشد.</p>}
          <div className={`table-wrap ${styles.tableRegion}`} role="region" aria-label="خلاصهٔ سئو بر اساس بخش" tabIndex={0}><table className="table">
            <thead><tr><th scope="col">بخش</th><th scope="col">در نمونهٔ نقشهٔ سایت</th>{!original && <th scope="col">یافته</th>}<th scope="col">پوشش نمونه</th></tr></thead>
            <tbody>{report.summaries.map(row => <tr key={row.section}>
              <th scope="row">{editionAuditSectionLabel(row.section)}</th>
              <td>{number.format(row.indexable)}</td>{!original && <td>{number.format(row.issues)}</td>}
              <td>{row.next === null ? 'پایان فهرست' : <button type="button" className="btn btn-ghost btn-sm"
                aria-label={`نمونهٔ بعدی ${editionAuditSectionLabel(row.section)}`}
                onClick={() => nextSample(row.section, row.next)}>نمونهٔ بعدی</button>}</td>
            </tr>)}</tbody>
          </table></div>
          {cursors.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
            setCursors(previous => previous.slice(0, -1)); setPage(1)
          }}>نمونهٔ قبلی</button>}
          {!original && (report.total === 0 ? <p className="muted" role="status">در نمونهٔ بررسی‌شده یافته‌ای ثبت نشد.</p> : <>
            <p className="muted" role="status">{number.format(report.total)} یافته در نمونه</p>
            <div className={`table-wrap ${styles.tableRegion} ${styles.findings}`} role="region" aria-label="یافته‌های سئوی نسخه‌های زبانی" tabIndex={0}><table className="table">
              <thead><tr><th scope="col">صفحه</th><th scope="col">بخش</th><th scope="col">یافته</th></tr></thead>
              <tbody>{report.findings.map(issue => <tr key={issue.path + ':' + issue.code}>
                <th scope="row">{validEditionAuditPath(issue.path)
                  ? <a href={issue.path} target="_blank" rel="noreferrer"><bdi lang={report.locale ?? undefined}>{issue.title || issue.path}</bdi></a>
                  : <bdi lang={report.locale ?? undefined}>{issue.title || issue.path}</bdi>}</th>
                <td>{editionAuditSectionLabel(issue.kind)}</td><td>{labels[issue.code] ?? issue.code}</td>
              </tr>)}</tbody>
            </table></div>
          </>)}
          {report.pages > 1 && <nav className="fa-inline fa-wrap" aria-label="صفحه‌بندی گزارش سئوی زبان">
            <button type="button" className="btn btn-ghost btn-sm" disabled={report.page === 1} onClick={() => setPage(report.page - 1)}>قبلی</button>
            <span>{number.format(report.page)} از {number.format(report.pages)}</span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={report.page === report.pages} onClick={() => setPage(report.page + 1)}>بعدی</button>
          </nav>}
        </>}
      </div>}
    </details>
  </section>
}
