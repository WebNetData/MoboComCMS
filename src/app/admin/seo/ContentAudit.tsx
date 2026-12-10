import { useEffect, useState } from 'react'

const ISSUE_LABEL: Record<string, string> = {
  'description-missing': 'بدون توضیح (meta description)', 'description-short': 'توضیح کوتاه‌تر از ۵۰ حرف', 'description-long': 'توضیح بلندتر از ۱۷۰ حرف',
  'image-missing': 'بدون تصویر شاخص', 'thin-content': 'متن کم (زیر ۱۲۰ کلمه)', 'title-long': 'عنوان بلندتر از ۷۰ حرف', 'title-duplicate': 'عنوان تکراری',
}
const KIND_LABEL: Record<string, string> = { post: 'مجله', product: 'محصول', software: 'نرم‌افزار', page: 'صفحه', game: 'بازی', cinema: 'فیلم و سریال' }
const EDIT_LINK: Record<string, string> = { post: '/admin/posts', product: '/admin/store/products', software: '/admin/software/titles', page: '/admin/pages', game: '/admin/games', cinema: '/admin/cinema/titles' }

export type AuditFindings = {
  issues: { severity: 'error' | 'warning'; code: string; kind: string; title: string; path: string }[]
  issuePage: number
  issuePages: number
  issueTotal: number
  limitedSections: string[]
}

export function ContentAudit({ initial }: { initial: AuditFindings }) {
  const [query, setQuery] = useState({ q: '', kind: '', code: '', severity: '', page: '1' })
  const [search, setSearch] = useState('')
  const [revision, setRevision] = useState(0)
  const [response, setResponse] = useState<{ key: string; audit?: AuditFindings; error?: string }>()
  const { q, kind, code, severity, page } = query
  const isDefault = !q && !kind && !code && !severity && page === '1'
  const url = `/api/admin/seo?${new URLSearchParams({ view: 'issues', ...query })}`
  const key = `${url}:${revision}`
  const audit = isDefault ? initial : response?.key === key ? response.audit : undefined
  const error = !isDefault && response?.key === key ? response.error : undefined

  useEffect(() => {
    if (isDefault) return
    const controller = new AbortController()
    async function load() {
      const request = await fetch(url, { cache: 'no-store', signal: controller.signal }).catch(() => null)
      const body = await request?.json().catch(() => null)
      if (controller.signal.aborted) return
      setResponse(request?.ok && body?.audit
        ? { key, audit: body.audit }
        : { key, error: body?.error || 'دریافت یافته‌های سئو انجام نشد.' })
    }
    void load()
    return () => controller.abort()
  }, [initial, isDefault, key, url])

  const filter = (patch: Partial<typeof query>) => setQuery({ ...query, page: '1', ...patch })

  return <section className="xm-section" aria-labelledby="seo-content-title">
    <h2 id="seo-content-title">بررسی محتوا</h2>
    <form className="fa-inline fa-wrap" role="search" aria-label="فیلترهای بررسی محتوا" onSubmit={(event) => { event.preventDefault(); filter({ q: search.trim() }) }}>
      <label className="studio-field"><span>عنوان یا نشانی</span><input className="input" type="search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">جست‌وجو</button>
      <label className="studio-field"><span>بخش محتوا</span><select className="select" value={kind} onChange={(event) => filter({ kind: event.target.value })}><option value="">همهٔ بخش‌ها</option>{Object.entries(KIND_LABEL).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label>
      <label className="studio-field"><span>شدت مشکل</span><select className="select" value={severity} onChange={(event) => filter({ severity: event.target.value })}><option value="">همه</option><option value="error">خطا</option><option value="warning">هشدار</option></select></label>
      <label className="studio-field"><span>نوع مشکل</span><select className="select" value={code} onChange={(event) => filter({ code: event.target.value })}><option value="">همه</option>{Object.entries(ISSUE_LABEL).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label>
    </form>
    {audit?.limitedSections.length ? <p className="xm-notice">پوشش بررسی محدود است. سقف نمونه در این بخش‌ها پر شد: {audit.limitedSections.map((section) => KIND_LABEL[section]).join('، ')}.</p> : null}
    {error && <div className="xm-notice is-error" role="alert">{error} <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRevision((value) => value + 1)}>تلاش دوباره</button></div>}
    {!audit && !error && <div className="tb-empty" role="status">در حال بررسی…</div>}
    {audit && <>
      <p className="muted" role="status">{audit.issueTotal.toLocaleString('fa-IR')} یافته با این فیلترها</p>
      {audit.issues.length ? <div className="card table-wrap"><table className="table">
        <thead><tr><th>مورد</th><th>بخش</th><th>مشکل</th><th>مدیریت</th></tr></thead>
        <tbody>{audit.issues.map((issue) => <tr key={`${issue.kind}:${issue.path}:${issue.code}`}>
          <td><a href={issue.path} target="_blank" rel="noreferrer">{issue.title}</a></td>
          <td>{KIND_LABEL[issue.kind]}</td>
          <td><span className={`badge ${issue.severity === 'error' ? 'badge-red' : 'badge-amber'}`}>{ISSUE_LABEL[issue.code] || issue.code}</span></td>
          <td><a className="btn btn-ghost btn-sm" href={EDIT_LINK[issue.kind]} aria-label={`مدیریت بخش ${KIND_LABEL[issue.kind]} برای ${issue.title}`}>رفتن به بخش</a></td>
        </tr>)}</tbody>
      </table></div> : <div className="tb-empty">با این فیلترها مشکلی پیدا نشد.</div>}
      {audit.issuePages > 1 && <nav className="fa-inline fa-wrap" aria-label="صفحه‌بندی یافته‌های سئو">
        <button type="button" className="btn btn-ghost btn-sm" disabled={audit.issuePage <= 1} onClick={() => filter({ page: String(audit.issuePage - 1) })}>قبلی</button>
        <span>{audit.issuePage.toLocaleString('fa-IR')} از {audit.issuePages.toLocaleString('fa-IR')}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={audit.issuePage >= audit.issuePages} onClick={() => filter({ page: String(audit.issuePage + 1) })}>بعدی</button>
      </nav>}
    </>}
  </section>
}
