import { useEffect, useRef, useState } from 'react'
import { languageName } from '@/i18n/language-direction'
import { editionAuditSectionLabel, editionAuditSections, editorialLinkSectionLabels, forumLinkSectionLabels, forumLinkSectionUnits,
  isEditorialLinkSection, isForumLinkSection, localizedLinkSections, nativeLinkSections } from '@/modules/seo/domain/edition-audit'
import { nativeCatalogAuditKind } from '@/modules/seo/domain/native-catalog-audit'

const ISSUE_LABEL: Record<string, string> = {
  'description-missing': 'بدون توضیح (meta description)', 'description-short': 'توضیح کوتاه‌تر از ۵۰ حرف', 'description-long': 'توضیح بلندتر از ۱۷۰ حرف',
  'image-missing': 'بدون تصویر شاخص', 'thin-content': 'متن کم (زیر ۱۲۰ کلمه)', 'title-long': 'عنوان بلندتر از ۷۰ حرف', 'title-duplicate': 'عنوان تکراری',
}
const KIND_LABEL: Record<string, string> = { post: 'مجله', product: 'محصول', software: 'نرم‌افزار', page: 'صفحه', form: 'فرم', game: 'بازی', cinema: 'فیلم و سریال' }
const OLDER_SOURCE_LABEL: Record<string, string> = { page: 'برگه‌های قدیمی‌تر', post: 'مقاله‌های قدیمی‌تر', product: 'محصولات قدیمی‌تر' }
const LINK_LABEL: Record<string, string> = { 'link-missing': 'مقصد در رکوردهای محتوا پیدا نشد', 'link-private': 'مقصد عمومی نیست', 'body-bounded': 'بخشی از متن نیازمند بررسی دستی است', 'page-inbound-missing': 'در متن‌ها و منوهای بررسی‌شده پیوند ورودی پیدا نشد', 'body-duplicate': 'متن یکسان', 'body-near-duplicate': 'متن بسیار مشابه' }
const LINK_MODE = 'internal-links'
const STRUCTURE_MODE = 'link-structure'
const ROUTE_LABEL: Record<string, string> = { 'link-redirect': 'پیوند به نشانی قدیمی', 'link-redirect-chain': 'پیوند با چند تغییر مسیر' }
const HTTP_LABEL: Record<string, string> = {
  'http-missing': 'صفحهٔ مقصد پیدا نشد', 'http-private': 'مقصد برای بازدیدکننده باز نیست',
  'http-unavailable': 'پاسخ مقصد موقتاً در دسترس نیست', 'http-unverified': 'صفحهٔ مقصد قابل تأیید نبود',
  'http-redirect': 'تغییر مسیر مقصد', 'http-redirect-chain': 'چند تغییر مسیر تا مقصد',
  'http-redirect-unresolved': 'مقصد پس از تغییر مسیر قابل بررسی نبود',
}
const DUPLICATE_MODE = 'body-duplicate'
const ORPHAN_MODE = 'orphan-pages'
const textAuditKinds = (mode: string) => mode === LINK_MODE ? ['post', 'page', 'product'] : ['post', 'page', 'form']
const EDIT_LINK: Record<string, string> = { post: '/admin/posts', product: '/admin/store/products', software: '/admin/software/titles', page: '/admin/pages', form: '/admin/forms', game: '/admin/games', cinema: '/admin/cinema/titles' }

export type AuditFindings = {
  issues: { severity: 'error' | 'warning'; code: string; kind: string; title: string; path: string; targets?: string[]; redirects?: string[][];
    target?: string; trail?: string[]; status?: number; posts?: number[] }[]
  issuePage: number
  issuePages: number
  issueTotal: number
  limitedSections: string[]
  inspected?: number
  compared?: number
  boundedBodies?: number
  unavailableBodies?: number
  routeAuditUnavailable?: boolean
  sourceWindows?: { kind: string; nextBefore: number | null }[]
  httpCoverage?: { checked: number; skipped: number; offset: number; total: number; nextOffset: number | null; boundedSources?: number }
  linkLocales?: string[]
  localizedUnavailable?: boolean
  orphanIndexUnavailable?: boolean
  invalidLinkPath?: boolean
  linkPathUnavailable?: boolean
  forumUnavailable?: boolean
  mediaUnavailable?: boolean
  linkStructure?: { path: string; title: string; inspected: number; bounded: boolean
    incoming: { path: string; title: string; via: string[]; posts?: number[] }[]; outgoing: string[]
    topicWindow?: { next: number | null; inspected: number; outgoing: string[]; bounded: boolean } }
  editionWindow?: { next: number | null; unavailable: string[]; native: boolean }
}

export function ContentAudit({ initial }: { initial: AuditFindings }) {
  const [query, setQuery] = useState({ q: '', linkPath: '', kind: '', code: '', severity: '', page: '1', sourceBefore: '', targetBefore: '', http: '', httpOffset: '', lang: 'fa', includeNavigation: '' })
  const [search, setSearch] = useState('')
  const [linkPathInput, setLinkPathInput] = useState('')
  const [revision, setRevision] = useState(0)
  const [response, setResponse] = useState<{ key: string; audit?: AuditFindings; error?: string }>()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const { q, kind, code, severity, page, sourceBefore, http, lang, includeNavigation } = query
  const linkMode = code === LINK_MODE
  const structureMode = code === STRUCTURE_MODE
  const editionMode = linkMode && lang !== 'fa'
  const duplicateMode = code === DUPLICATE_MODE
  const localizedDuplicate = duplicateMode && lang !== 'fa'
  const orphanMode = code === ORPHAN_MODE
  const articleMode = linkMode || structureMode || duplicateMode || orphanMode
  const isDefault = !q && !kind && !code && !severity && page === '1' && !sourceBefore
  const view = structureMode ? STRUCTURE_MODE : linkMode ? 'links' : duplicateMode ? 'duplicate-bodies' : orphanMode ? 'orphan-pages' : 'issues'
  const url = `/api/admin/seo?${new URLSearchParams({ view, ...query })}`
  const key = `${url}:${revision}`
  const audit = isDefault ? initial : response?.key === key ? response.audit : undefined
  const error = !isDefault && response?.key === key ? response.error : undefined
  const editionLocales = response?.audit?.linkLocales ?? []
  const orphanCoverageIncomplete = orphanMode && (audit?.orphanIndexUnavailable || audit?.localizedUnavailable)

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

  const filter = (patch: Partial<typeof query>) => setQuery({ ...query, page: '1', httpOffset: '', ...(patch.linkPath !== undefined && { targetBefore: '' }), ...patch })
  const selectSourceWindow = (section: string, before: number | null) => {
    filter({ kind: orphanMode ? '' : section, sourceBefore: before === null ? '' : String(before) })
    titleRef.current?.focus()
  }
  const forumUnit = (structureMode || linkMode) && isForumLinkSection(kind) ? forumLinkSectionUnits[kind] : undefined
  const sourceUnit = (structureMode || linkMode) && isEditorialLinkSection(kind) ? 'متن' : forumUnit
  const contentSections = structureMode || linkMode
    ? (lang === 'fa' ? nativeLinkSections : localizedLinkSections)
    : editionAuditSections
  const kinds = structureMode || editionMode || duplicateMode || (linkMode && http === '1') ? contentSections
    .filter(section => !duplicateMode || section === 'page' || section === 'post' || section === 'form' || localizedDuplicate || nativeCatalogAuditKind(section))
    .map(section => [section, isForumLinkSection(section) ? forumLinkSectionLabels[section]
      : isEditorialLinkSection(section) ? editorialLinkSectionLabels[section] : editionAuditSectionLabel(section)] as const)
    : Object.entries(KIND_LABEL).filter(([value]) => !articleMode || textAuditKinds(code).includes(value))

  return <section className="xm-section" aria-labelledby="seo-content-title">
    <h2 id="seo-content-title" ref={titleRef} tabIndex={-1}>بررسی محتوا</h2>
    <form className="fa-inline fa-wrap" role="search" aria-label="فیلترهای بررسی محتوا" onSubmit={(event) => {
      event.preventDefault()
      filter(structureMode ? { linkPath: linkPathInput.trim(), sourceBefore: '' } : { q: search.trim(), sourceBefore: '' })
    }}>
      {structureMode
        ? <label className="studio-field"><span>نشانی عمومی مورد بررسی</span><input className="input" type="search" dir="ltr" value={linkPathInput} maxLength={512} placeholder="/p/about" onChange={event => setLinkPathInput(event.target.value)} /></label>
        : <label className="studio-field"><span>عنوان یا نشانی</span><input className="input" type="search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>}
      <button type="submit" className="btn btn-primary">{structureMode ? 'بررسی پیوندها' : 'جست‌وجو'}</button>
      {!orphanMode && <label className="studio-field"><span>{structureMode ? 'بخش مبدأ پیوندهای ورودی' : 'بخش محتوا'}</span><select className="select" value={structureMode ? kind || 'page' : kind} onChange={(event) => {
        const selected = event.target.value
        filter({ kind: selected, sourceBefore: '', ...(linkMode && (isEditorialLinkSection(selected) || isForumLinkSection(selected)) && { includeNavigation: '' }) })
      }}>{!structureMode && !editionMode && includeNavigation !== '1' && <option value="">{duplicateMode ? 'برگه‌ها و مقاله‌ها' : 'همهٔ بخش‌ها'}</option>}{kinds.map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label>}
      {(linkMode || structureMode || duplicateMode || orphanMode) && <label className="studio-field"><span>{structureMode ? 'زبان مبدأ پیوندهای ورودی' : orphanMode ? 'زبان برگه‌ها' : duplicateMode ? 'زبان متن' : 'زبان متن مبدأ'}</span><select className="select" value={lang} onChange={event => {
        const selected = event.target.value
        const nextKind = structureMode ? 'page' : orphanMode ? '' : duplicateMode ? (selected !== 'fa' || textAuditKinds(DUPLICATE_MODE).includes(kind) ? kind : '') : selected === 'fa' ? '' : 'page'
        filter({ lang: selected, kind: nextKind, sourceBefore: '', http: '', includeNavigation: '' })
      }}><option value="fa">فارسی</option>{editionLocales.map(locale => <option value={locale} key={locale}>{languageName(locale, 'fa')}</option>)}</select></label>}
      {!articleMode && <label className="studio-field"><span>شدت مشکل</span><select className="select" value={severity} onChange={(event) => filter({ severity: event.target.value })}><option value="">همه</option><option value="error">خطا</option><option value="warning">هشدار</option></select></label>}
      <label className="studio-field"><span>نوع مشکل</span><select className="select" value={code} onChange={(event) => {
        const selected = event.target.value
        const useTextAudit = selected === LINK_MODE || selected === DUPLICATE_MODE
        const nextKind = useTextAudit && textAuditKinds(selected).includes(kind) ? kind : ''
        filter({ code: selected, kind: nextKind, sourceBefore: '', http: '', lang: 'fa', includeNavigation: '',
          ...(useTextAudit || selected === ORPHAN_MODE || selected === STRUCTURE_MODE ? { severity: '' } : { kind }) })
      }}><option value="">همه</option><option value={LINK_MODE}>پیوندهای داخلی نیازمند بررسی</option><option value={STRUCTURE_MODE}>پیوندهای ورودی و خروجی</option><option value={DUPLICATE_MODE}>متن تکراری</option><option value={ORPHAN_MODE}>بررسی برگه‌های یتیم</option>{Object.entries(ISSUE_LABEL).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label>
    </form>
    {linkMode && <p className="xm-notice">{sourceUnit ? 'پاسخ HTTP پیوندهای درج‌شده در محتوای عمومی انتخاب‌شده بررسی می‌شود.' : includeNavigation === '1' ? 'پیوندهای محتوای اصلی، سربرگ، منوها و پابرگ از HTML همان صفحه خوانده می‌شوند.' : editionMode ? 'پیوندهای داخلی از متن نسخه‌های منتشرشدهٔ این زبان خوانده و پاسخ HTTP آن‌ها بررسی می‌شود.' : http === '1' ? 'با انتخاب یک بخش دیگر، پیوندهای HTML صفحات عمومی آن بخش بررسی می‌شوند.' : 'پیوندهای داخلی برگه‌ها، مقاله‌ها و محصولات عمومی در بازهٔ انتخابی بررسی می‌شوند.'}</p>}
    {linkMode && !editionMode && <label className="fa-inline">
      <input type="checkbox" checked={http === '1'} onChange={event => {
        const checked = event.target.checked
        const needsReset = !checked && kind && !textAuditKinds(LINK_MODE).includes(kind)
        filter({ http: checked ? '1' : '', includeNavigation: '', ...(needsReset && { kind: '', sourceBefore: '' }) })
      }} />
      بررسی پاسخ HTTP مقصدها
    </label>}
    {(structureMode || linkMode && !sourceUnit && (editionMode || http === '1')) && <label className="fa-inline">
      <input type="checkbox" checked={includeNavigation === '1'} onChange={event => {
        filter({ includeNavigation: event.target.checked ? '1' : '', kind: kind || 'page', sourceBefore: '' })
      }} />
      {sourceUnit ? 'بررسی سربرگ، منوها و پابرگ در مقصد انتخاب‌شده' : 'بررسی پیوندهای سربرگ، منوها و پابرگ'}
    </label>}
    {audit?.mediaUnavailable && <p className="xm-notice" role="status">متن عمومی این بخش در حال حاضر برای بررسی در دسترس نیست.</p>}
    {audit?.forumUnavailable && <p className="xm-notice" role="status">انجمن برای بازدیدکننده در دسترس نیست.</p>}
    {(editionMode || structureMode || duplicateMode || orphanMode) && audit?.localizedUnavailable && <p className="xm-notice" role="status">زبان یا بخش انتخابی برای بررسی در دسترس نیست.</p>}
    {(linkMode || orphanMode) && audit?.routeAuditUnavailable && <p className="xm-notice" role="status">تنظیمات تغییرنشانی در دسترس نبود و مسیرهای قدیمی ممکن است در یافته‌ها پوشش داده نشده باشند.</p>}
    {duplicateMode && <p className="xm-notice">متن‌های بازهٔ انتخابی با برگه‌ها، مقاله‌ها، فرم‌های عمومی و متن بخش‌های قابل بررسی کاتالوگ در همان زبان مقایسه می‌شوند. حداقل طول متن ۱۲۰ کلمه است.{audit && !!audit.compared && ` برای مقایسه ${audit.compared.toLocaleString('fa-IR')} متن بررسی شد.`}{audit?.boundedBodies ? ` ${audit.boundedBodies.toLocaleString('fa-IR')} متن به سقف اندازهٔ بررسی رسید.` : ''}</p>}
    {duplicateMode && !!audit?.unavailableBodies && <p className="xm-notice" role="status">متن {audit.unavailableBodies.toLocaleString('fa-IR')} فرم برای بررسی در دسترس نبود.</p>}
    {orphanMode && <p className="xm-notice">{lang === 'fa'
      ? 'برای برگه‌های این بازه، پیوندهای منو و پابرگ، متن‌های عمومی و صفحه‌های فهرست و ورودی بخش‌ها بررسی می‌شوند.'
      : 'پیوندهای ورودی به نشانی‌های همین زبان از صفحه‌ها و منوهای عمومی و فهرست‌ها بررسی می‌شوند.'}
      {audit?.boundedBodies ? ` در ${audit.boundedBodies.toLocaleString('fa-IR')} متن، بخشی از پیوندها نیازمند بررسی دستی است.` : ''}</p>}
    {orphanMode && audit?.orphanIndexUnavailable && <p className="xm-notice" role="status">بررسی صفحه‌های عمومی و ناوبری کامل نشد. وضعیت برگه‌های باقی‌مانده در این بازه نامشخص است. <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRevision(value => value + 1)}>تلاش دوباره</button></p>}
    {!audit?.sourceWindows && audit?.limitedSections.length ? <p className="xm-notice">پوشش بررسی محدود است. سقف نمونه در این بخش‌ها پر شد: {audit.limitedSections.map((section) => KIND_LABEL[section]).join('، ')}.</p> : null}
    {error && <div className="xm-notice is-error" role="alert">{error} <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRevision((value) => value + 1)}>تلاش دوباره</button></div>}
    {!audit && !error && <div className="tb-empty" role="status">در حال بررسی…</div>}
    {audit && <>
      {structureMode && <LinkStructureResult audit={audit} unit={sourceUnit} targetCursor={Boolean(query.targetBefore)} onTargetWindow={cursor => {
        filter({ targetBefore: cursor === null ? '' : String(cursor) })
        titleRef.current?.focus()
      }} />}
      {!structureMode && !orphanCoverageIncomplete && !audit.mediaUnavailable && !audit.forumUnavailable && <p className="muted" role="status">{audit.issueTotal.toLocaleString('fa-IR')} یافته با این فیلترها{audit.inspected !== undefined && ` از ${audit.inspected.toLocaleString('fa-IR')} متن بررسی‌شده`}</p>}
      {audit.httpCoverage && <HttpCoverage coverage={audit.httpCoverage} onOffset={offset => {
        titleRef.current?.focus()
        filter({ httpOffset: String(offset) })
      }} />}
      {audit.editionWindow && <EditionSourceWindow window={audit.editionWindow} hasCursor={Boolean(sourceBefore)} unit={sourceUnit}
        onChange={cursor => selectSourceWindow(kind, cursor)} />}
      {audit.sourceWindows && (sourceBefore || audit.sourceWindows.some(window => window.nextBefore !== null)) &&
        <nav className="fa-inline fa-wrap" aria-label="بازه‌های محتوای سئو">
          {sourceBefore && <button type="button" className="btn btn-ghost btn-sm" onClick={() => selectSourceWindow(kind, null)}>بازگشت به تازه‌ترین موارد</button>}
          {audit.sourceWindows.map(({ kind: section, nextBefore }) => nextBefore !== null &&
            <button type="button" className="btn btn-ghost btn-sm" key={section} onClick={() => selectSourceWindow(section, nextBefore)}>{OLDER_SOURCE_LABEL[section]}</button>)}
        </nav>}
      {audit.issues.length ? <div className="card table-wrap"><table className="table">
        <thead><tr><th>مورد</th><th>بخش</th><th>مشکل</th><th>مدیریت</th></tr></thead>
        <tbody>{audit.issues.map((issue) => <tr key={`${issue.kind}:${issue.path}:${issue.code}:${issue.target ?? ''}`}>
          <td><a href={issue.path} target="_blank" rel="noreferrer">{issue.title}</a>
            {issue.posts && <ForumPostLinks path={issue.path} title={issue.title} posts={issue.posts} />}</td>
          <td>{kinds.find(([kind]) => kind === issue.kind)?.[1] ?? KIND_LABEL[issue.kind] ?? issue.kind}</td>
          <td><span className={`badge ${issue.severity === 'error' ? 'badge-red' : 'badge-amber'}`}>{ISSUE_LABEL[issue.code] || LINK_LABEL[issue.code] || ROUTE_LABEL[issue.code] || HTTP_LABEL[issue.code] || issue.code}</span>
            {issue.trail && <div><bdi dir="ltr" className="break-all">{issue.trail.join(' → ')}{issue.status !== undefined && ` (HTTP ${issue.status})`}</bdi></div>}
            {issue.redirects?.length ? <ul>{issue.redirects.map(chain => <li key={chain[0]}><bdi dir="ltr" className="break-all">{chain.join(' → ')}</bdi></li>)}</ul>
              : !!issue.targets?.length && <ul>{issue.targets.map(target => <li key={target}><bdi dir="ltr" className="break-all">{target}</bdi></li>)}</ul>}</td>
          <td>{EDIT_LINK[issue.kind] && <a className="btn btn-ghost btn-sm" href={EDIT_LINK[issue.kind]} aria-label={`مدیریت بخش ${KIND_LABEL[issue.kind]} برای ${issue.title}`}>رفتن به بخش</a>}</td>
        </tr>)}</tbody>
      </table></div> : !orphanCoverageIncomplete && !structureMode && !audit.mediaUnavailable && !audit.forumUnavailable && <div className="tb-empty">با این فیلترها مشکلی پیدا نشد.</div>}
      {audit.issuePages > 1 && <nav className="fa-inline fa-wrap" aria-label="صفحه‌بندی یافته‌های سئو">
        <button type="button" className="btn btn-ghost btn-sm" disabled={audit.issuePage <= 1} onClick={() => filter({ page: String(audit.issuePage - 1), httpOffset: query.httpOffset })}>قبلی</button>
        <span>{audit.issuePage.toLocaleString('fa-IR')} از {audit.issuePages.toLocaleString('fa-IR')}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={audit.issuePage >= audit.issuePages} onClick={() => filter({ page: String(audit.issuePage + 1), httpOffset: query.httpOffset })}>بعدی</button>
      </nav>}
    </>}
  </section>
}

function LinkStructureResult({ audit, unit = 'صفحه', targetCursor, onTargetWindow }: { audit: AuditFindings; unit?: string;
  targetCursor: boolean; onTargetWindow: (cursor: number | null) => void }) {
  if (audit.localizedUnavailable) return null
  if (audit.invalidLinkPath) return <p className="xm-notice" role="status">نشانی یک صفحهٔ عمومی را از ابتدای مسیر وارد کنید.</p>
  if (audit.linkPathUnavailable) return <p className="xm-notice" role="status">صفحهٔ انتخاب‌شده برای بازدیدکننده در دسترس بررسی نیست.</p>
  const result = audit.linkStructure
  if (!result) return null
  return <>
    <p className="muted" role="status">{result.title} <bdi dir="ltr" className="break-all">{result.path}</bdi> · {result.inspected.toLocaleString('fa-IR')} {unit} در این بازه بررسی شد.</p>
    {result.bounded && <p className="xm-notice" role="status">تعداد پیوندهای بخشی از محتوا از سقف بررسی عبور کرد.</p>}
    <section aria-labelledby="seo-inbound-links">
      <h3 id="seo-inbound-links">مبدأهای ورودی در این بازه</h3>
      {result.incoming.length ? <ul>{result.incoming.map(source => <li key={source.path}>
        <a href={source.path}>{source.title}</a> <bdi dir="ltr" className="break-all">{source.path}</bdi>
        {source.posts && <ForumPostLinks path={source.path} title={source.title} posts={source.posts} />}
        {source.via.some(path => path !== result.path) && <ul>{source.via.filter(path => path !== result.path).map(path => <li key={path}>
          <span>نشانی درج‌شده </span><bdi dir="ltr" className="break-all">{path}</bdi>
        </li>)}</ul>}
      </li>)}</ul> : <p className="muted">در محتوای بررسی‌شدهٔ این بازه پیوند ورودی پیدا نشد.</p>}
    </section>
    <section aria-labelledby="seo-outbound-links">
      <h3 id="seo-outbound-links">مقصدهای درج‌شده در صفحه</h3>
      {result.outgoing.length ? <ul>{result.outgoing.map(path => <li key={path}>
        <a href={path}><bdi dir="ltr" className="break-all">{path}</bdi></a>
      </li>)}</ul> : <p className="muted">پیوند خروجی داخلی در بخش‌های بررسی‌شده پیدا نشد.</p>}
    </section>
    {result.topicWindow && <section aria-labelledby="seo-topic-outbound-links">
      <h3 id="seo-topic-outbound-links">پیوندهای نوشته‌های عمومی موضوع</h3>
      <p className="muted">{result.topicWindow.inspected.toLocaleString('fa-IR')} نوشته در این بازه بررسی شد.</p>
      {result.topicWindow.bounded && <p className="xm-notice" role="status">بخشی از پیوندهای نوشته‌ها نیازمند بررسی دستی است.</p>}
      {result.topicWindow.outgoing.length ? <ul>{result.topicWindow.outgoing.map(path => <li key={path}>
        <a href={path}><bdi dir="ltr" className="break-all">{path}</bdi></a>
      </li>)}</ul> : <p className="muted">در نوشته‌های این بازه پیوند خروجی پیدا نشد.</p>}
      {(targetCursor || result.topicWindow.next !== null) && <nav className="fa-inline fa-wrap" aria-label="بازه‌های پیوند خروجی موضوع">
        {targetCursor && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onTargetWindow(null)}>از نخستین نوشته‌های موضوع</button>}
        {result.topicWindow.next !== null && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onTargetWindow(result.topicWindow!.next)}>نوشته‌های بعدی موضوع</button>}
      </nav>}
    </section>}
  </>
}

function ForumPostLinks({ path, title, posts }: { path: string; title: string; posts: number[] }) {
  return <ul aria-label="نوشته‌های دارای پیوند">{posts.map(number => <li key={number}>
    <a href={`${path}?post=${number}#post-${number}`} aria-label={`${title}، نوشتهٔ ${number.toLocaleString('fa-IR')}`}>نوشتهٔ {number.toLocaleString('fa-IR')}</a>
  </li>)}</ul>
}

function EditionSourceWindow({ window, hasCursor, onChange, unit }: { window: NonNullable<AuditFindings['editionWindow']>;
  hasCursor: boolean; onChange: (cursor: number | null) => void; unit?: string }) {
  const { next, unavailable, native } = window
  const subject = unit ?? (native ? 'صفحه' : 'نسخه')
  return <>
    {unavailable.length > 0 && <p className="xm-notice" role="status">متن {unavailable.length.toLocaleString('fa-IR')} {subject} از این بازه در دسترس نبود.</p>}
    {(hasCursor || next !== null) && <nav className="fa-inline fa-wrap" aria-label={unit ? `بازه‌های ${unit}‌های عمومی` : native ? 'بازه‌های صفحات عمومی' : 'بازه‌های نسخهٔ زبانی'}>
      {hasCursor && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>از نخستین {subject}‌ها</button>}
      {next !== null && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(next)}>{subject}‌های بعدی</button>}
    </nav>}
  </>
}

function HttpCoverage({ coverage, onOffset }: { coverage: NonNullable<AuditFindings['httpCoverage']>; onOffset: (offset: number) => void }) {
  const { checked, skipped, offset, total, nextOffset, boundedSources } = coverage
  return <div>
    <p role="status" className="muted">{(offset + checked).toLocaleString('fa-IR')} از {total.toLocaleString('fa-IR')} مقصد قابل بررسی در این بازه پیمایش شد.{skipped > 0 && ` ${skipped.toLocaleString('fa-IR')} پیوند نیازمند بررسی دستی است.`}</p>
    {!!boundedSources && <p className="muted">در {boundedSources.toLocaleString('fa-IR')} صفحه، بخشی از پیوندها به سقف بررسی رسیدند.</p>}
    {(offset > 0 || nextOffset !== null) && <nav className="fa-inline fa-wrap" aria-label="بازه‌های مقصد HTTP">
      {offset > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOffset(0)}>از نخستین مقصد</button>}
      {nextOffset !== null && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOffset(nextOffset)}>مقصدهای بعدی</button>}
    </nav>}
  </div>
}
