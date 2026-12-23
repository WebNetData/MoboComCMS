import { useEffect, useRef, useState } from 'react'
import { editionAuditSectionLabel, type EditionMarkupSample } from '@/modules/seo/domain/edition-audit'
import type { MarkupFinding, MarkupResult } from '@/modules/seo/domain/edition-markup'
import styles from './EditionAudit.module.css'

const labels: Record<MarkupFinding['code'], string> = {
  canonical: 'canonical گم شده، تکراری یا متفاوت است',
  alternate: 'پیوند hreflang گم شده، تکراری یا متفاوت است',
  unexpected: 'پیوند زبانی خارج از نسخه‌های منتشرشده پیدا شد',
  'outside-head': 'حداقل یک پیوند در پاسخ بیرون از head است',
  redirect: 'صفحه پاسخ تغییرمسیر داد',
  unavailable: 'پاسخ HTML عمومی دریافت نشد',
  size: 'اندازهٔ پاسخ از سقف بررسی بیشتر است',
  'schema-invalid': 'ساختار JSON-LD معتبر نیست',
  'schema-missing': 'نوع دادهٔ ساختاریافتهٔ این بخش پیدا نشد',
  'schema-reference': 'نشانی یا زبان دادهٔ ساختاریافته با نسخهٔ منتشرشده هم‌خوان نیست',
}

type MarkupRun =
  | { phase: 'idle' | 'failed' | 'cancelled' }
  | { phase: 'running'; checked: number; total: number | null }
  | { phase: 'complete'; rows: MarkupResult[]; range: boolean }

const number = new Intl.NumberFormat('fa-IR')

function runStatus(run: MarkupRun) {
  if (run.phase === 'running') return run.total === null ? 'در حال خواندن پاسخ عمومی صفحه‌ها…'
    : `${number.format(run.checked)} از ${number.format(run.total)} نشانی بررسی شد.`
  if (run.phase === 'cancelled') return 'بررسی متوقف شد.'
  if (run.phase !== 'complete') return null
  const completed = `${number.format(run.rows.length)} نشانی بررسی شد.`
  const flagged = run.rows.filter(row => row.findings.length > 0).length
  return run.range ? `${completed} ${number.format(flagged)} نشانی نیازمند بررسی است.` : completed
}

export function EditionMarkupCheck({ samples, publicOrigin }: { samples: EditionMarkupSample[]; publicOrigin: string }) {
  const [index, setIndex] = useState(0)
  const [audit, setAudit] = useState<MarkupRun>({ phase: 'idle' })
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => {
    const request = pending.current
    pending.current = null
    request?.abort()
  }, [])
  const selected = samples[index]
  if (!selected) return null
  const original = selected.alternatePaths === null
  const busy = audit.phase === 'running'

  async function run(sample?: EditionMarkupSample) {
    if (pending.current) return
    const request = new AbortController()
    pending.current = request
    setAudit({ phase: 'running', checked: 0, total: null })
    try {
      const { checkEditionMarkup, checkEditionMarkupRange } = await import('@/modules/seo/domain/edition-markup')
      const rows = sample ? await checkEditionMarkup(sample, publicOrigin, request.signal)
        : await checkEditionMarkupRange(samples, publicOrigin, request.signal, {
          onProgress: (checked, total) => {
            if (pending.current === request) setAudit({ phase: 'running', checked, total })
          },
        })
      request.signal.throwIfAborted()
      if (pending.current === request) setAudit({ phase: 'complete', rows, range: !sample })
    } catch {
      if (pending.current === request) setAudit({ phase: request.signal.aborted ? 'cancelled' : 'failed' })
    } finally {
      if (pending.current === request) pending.current = null
    }
  }

  return <section aria-labelledby="seo-markup-title">
    <h3 id="seo-markup-title">{original ? 'بررسی HTML نسخهٔ اصلی' : 'بررسی HTML نسخه‌های زبانی'}</h3>
    <div className="fa-inline fa-wrap">
      <label className="studio-field">
        <span>نمونهٔ منتشرشده</span>
        <select className="select" value={index} disabled={busy} onChange={event => {
          setIndex(Number(event.currentTarget.value))
          setAudit({ phase: 'idle' })
        }}>
          {samples.map((sample, position) => <option key={sample.section + ':' + sample.path} value={position}>
            {editionAuditSectionLabel(sample.section)} · {sample.title || sample.path}
          </option>)}
        </select>
      </label>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(selected)}>
        {original ? 'بررسی canonical و Schema' : 'بررسی canonical و hreflang و Schema'}
      </button>
      {samples.length > 1 && <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
        aria-describedby={original ? undefined : 'seo-markup-range-scope'} onClick={() => void run()}>
        بررسی همهٔ نشانی‌های این نمونه
      </button>}
      {busy && <button type="button" className="btn btn-ghost btn-sm" onClick={() => pending.current?.abort()}>توقف بررسی</button>}
    </div>
    {samples.length > 1 && !original && <p id="seo-markup-range-scope" className="muted">بررسی گروهی نشانی‌های همین زبان را می‌خواند. برای بررسی پیوند برگشت، یک نمونه را جداگانه بررسی کنید.</p>}
    <p role="status">{runStatus(audit)}</p>
    {audit.phase === 'failed' && <p role="alert">نمونه قابل بررسی نیست. گزارش را دوباره باز کنید.</p>}
    {audit.phase === 'complete' && <ul>{audit.rows.map(result => <li key={result.path}>
      <bdi dir="ltr" className={styles.markupPath}>{result.path}</bdi>
      {result.findings.length ? <ul>{result.findings.map(finding => <li key={`${finding.code}:${finding.language || ''}`}>
        {labels[finding.code]}{finding.language && <> · <bdi>{finding.language}</bdi></>}
      </li>)}</ul> : <span> · {original ? 'در بررسی canonical و Schema یافته‌ای ثبت نشد' : 'در بررسی canonical و hreflang و Schema یافته‌ای ثبت نشد'}</span>}
    </li>)}</ul>}
  </section>
}
