'use client'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter, useSearchParams } from '@/platform/routing/navigation'
import Icon from '@/components/site/Icon'
import { useI18n } from '@/i18n/LocaleProvider'
import type { PackageRow } from '../PackageManager'
import CodePackageReview from '../CodePackageReview'
import PackageActivationPanel from './PackageActivationPanel'
import SourceEditor, { type SourceEditorHandle } from './SourceEditor'
import PackageComparison, { type PackageComparisonData } from './PackageComparison'
import PackageHistory, { type PackageRevisionRow } from './PackageHistory'
import ManifestPreview from './ManifestPreview'
import PackageSearch from './PackageSearch'
import PackageDraftPanel from './PackageDraftPanel'

type Status = { text: string; error: boolean } | null
type Recovery = { content: string; version: string; trigger: HTMLButtonElement }

const NEW_FILE_TEMPLATES: Record<string, string> = {
  html: '<section class="my-block">\n  <h2>{{site.brand}}</h2>\n  <p>…</p>\n</section>\n',
  css: '/* Styles for this package */\n',
  md: '# Notes\n',
  json: '{\n}\n',
  tsx: "'use client'\n\nexport default function Component() {\n  return null\n}\n",
  ts: 'export {}\n',
}

/**
 * WordPress-style file editor for uploaded packages. Declarative packages take
 * effect as soon as a file is saved; code packages are staged until they are
 * applied and rebuilt. Every save is validated server-side and kept in the
 * revision history, so any change can be rolled back.
 */
export default function PackageEditor() {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = useCallback((en: string, persian: string) => (fa ? persian : en), [fa])
  const params = useSearchParams()
  const router = useRouter()
  const id = params.get('package') || ''
  const [pkg, setPkg] = useState<PackageRow | null>(null)
  const [packages, setPackages] = useState<PackageRow[]>([])
  const [path, setPath] = useState(() => params.get('file') || 'manifest.json')
  const [content, setContent] = useState('')
  const [saved, setSaved] = useState('')
  const [fileToken, setFileToken] = useState('')
  const draftVersion = useRef<string | null>(null)
  const [revisions, setRevisions] = useState<PackageRevisionRow[]>([])
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState(false)
  const [reviewId, setReviewId] = useState('')
  const [loadingFile, setLoadingFile] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const searchId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const searchButton = useRef<HTMLButtonElement>(null)
  const area = useRef<SourceEditorHandle>(null)
  const loadRequest = useRef(0)
  const compareRequest = useRef(0)
  const compareButton = useRef<HTMLButtonElement>(null)
  const comparisonTrigger = useRef<HTMLButtonElement>(null)
  const [comparison, setComparison] = useState<PackageComparisonData | null>(null)
  const [showDraft, setShowDraft] = useState(false)
  const dirty = content !== saved
  const visibleComparison = showDraft ? { path, previous: saved, current: content } : comparison

  const loadList = useCallback(async () => {
    const res = await fetch('/api/admin/packages', { cache: 'no-store' })
    if (res.ok) setPackages((await res.json()).packages || [])
  }, [])
  const loadFile = useCallback(async (target: string, recovery?: Recovery) => {
    if (!id) return
    const request = ++loadRequest.current
    setLoadingFile(true)
    try {
      const res = await fetch(`/api/admin/packages/${id}?file=${encodeURIComponent(target)}&revisions=1`, { cache: 'no-store' })
      if (!res.ok) {
        const error = await res.json().catch(() => null)
        throw new Error(error?.error || L('Could not open the package.', 'باز کردن بسته ناموفق بود.'))
      }
      const data = await res.json()
      if (request !== loadRequest.current) return
      setPkg(data.package)
      setRevisions(data.revisions || [])
      const text = data.file?.content ?? ''
      setFileToken(data.file?.token || '')
      setContent(recovery?.content ?? text); setSaved(text)
      if (recovery) {
        comparisonTrigger.current = recovery.trigger
        draftVersion.current = recovery.version
        setComparison(null)
        setShowDraft(true)
      }
    } catch (error) {
      if (request === loadRequest.current) setStatus({ text: error instanceof Error ? error.message : String(error), error: true })
    } finally { if (request === loadRequest.current) setLoadingFile(false) }
  }, [id, L])
  useEffect(() => { void loadList() }, [loadList])
  useEffect(() => {
    void loadFile(path)
    return () => { loadRequest.current++; compareRequest.current++ }
  }, [loadFile, path])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault() } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const current = pkg?.files.find(file => file.path === path)
  const signed = pkg?.manifest.design?.distribution === 'repository'
  const editable = !signed && (current ? current.editable : true)
  const code = pkg?.manifest.runtime === 'code'

  function selectFile(target: string) {
    loadRequest.current++; compareRequest.current++
    setComparison(null); setShowDraft(false); setFileToken(''); draftVersion.current = null
    setSearchOpen(false)
    setLoadingFile(true)
    setPath(target)
    router.replace(`/admin/extensions/editor?package=${id}&file=${encodeURIComponent(target)}`, { scroll: false })
  }

  function open(target: string) {
    if (target === path || busy || (dirty && !window.confirm(L('Discard unsaved changes?', 'تغییرات ذخیره‌نشده کنار گذاشته شود؟')))) return
    setStatus(null)
    selectFile(target)
  }

  async function mutate(request: () => Promise<Response>, success: string) {
    setBusy(true); setStatus(null)
    try {
      const res = await request()
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || L('Saving failed.', 'ذخیره ناموفق بود.'))
      setStatus({ text: success, error: false })
      return data
    } catch (error) { setStatus({ text: error instanceof Error ? error.message : String(error), error: true }); return null }
    finally { setBusy(false) }
  }

  async function save() {
    if (!dirty || !editable || busy || loadingFile || !fileToken) return
    const data = await mutate(() => fetch(`/api/admin/packages/${id}/files`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, content, expected: fileToken, ...(draftVersion.current ? { draftVersion: draftVersion.current } : {}) }) }),
      code ? L('Saved. The staged files are ready for review.', 'ذخیره شد. فایل‌ها برای بازبینی آماده‌اند.') : L('Saved — the change is live.', 'ذخیره شد و تغییر روی سایت اعمال شد.'))
    if (data) { setSaved(content); setPkg(data.package); draftVersion.current = null; setShowDraft(false); setComparison(null); void loadFile(path) }
  }

  async function createFile() {
    if (signed || busy || loadingFile) return
    if (dirty && !window.confirm(L('Discard unsaved changes?', 'تغییرات ذخیره‌نشده کنار گذاشته شود؟'))) return
    const name = window.prompt(L('New file path (e.g. slots/footer.html, style.css)', 'مسیر فایل جدید (مثلاً slots/footer.html یا style.css)'))?.trim()
    if (!name) return
    const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
    const data = await mutate(async () => {
      const read = await fetch(`/api/admin/packages/${id}?file=${encodeURIComponent(name)}`, { cache: 'no-store' })
      if (!read.ok) return read
      const { package: opened, file } = await read.json()
      if (opened.files.some((item: PackageRow['files'][number]) => item.path === name)) throw new Error(L('This file already exists.', 'این فایل از قبل وجود دارد.'))
      return fetch(`/api/admin/packages/${id}/files`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: name, content: NEW_FILE_TEMPLATES[ext] ?? '', expected: file.token }) })
    }, L('File created.', 'فایل ساخته شد.'))
    if (data) {
      setPkg(data.package)
      if (name === path) void loadFile(path)
      else selectFile(name)
    }
  }

  async function deleteFile() {
    if (!fileToken || !editable || path === 'manifest.json' || !window.confirm(L(`Delete ${path}?`, `فایل ${path} حذف شود؟`))) return
    const query = new URLSearchParams({ path, expected: fileToken })
    const data = await mutate(() => fetch(`/api/admin/packages/${id}/files?${query}`, { method: 'DELETE' }), L('File deleted. It can be restored from the history.', 'فایل حذف شد و از تاریخچه قابل بازگردانی است.'))
    if (data) { setPkg(data.package); setSaved(''); setContent(''); selectFile('manifest.json') }
  }

  async function restore(index: number) {
    const revision = revisions[index]
    if (!revision?.token || signed || (dirty && !window.confirm(L('Discard unsaved changes?', 'تغییرات ذخیره‌نشده کنار گذاشته شود؟')))) return
    if (!window.confirm(L(`Restore ${revision.path} to how it was before this change?`, `فایل ${revision.path} به حالت قبل از این تغییر برگردد؟`))) return
    const data = await mutate(() => fetch(`/api/admin/packages/${id}/revisions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index, expected: revision.token }) }), L('Restored.', 'بازگردانی شد.'))
    if (data) {
      setPkg(data.package); setShowDraft(false); setComparison(null); draftVersion.current = null
      if (revision.path === path) void loadFile(path)
      else selectFile(revision.path)
    }
  }

  async function compareRevision(token: string, trigger: HTMLButtonElement) {
    const request = ++compareRequest.current
    comparisonTrigger.current = trigger
    setShowDraft(false); setStatus(null)
    try {
      const response = await fetch(`/api/admin/packages/${id}?compare=${token}`, { cache: 'no-store' })
      const data = await response.json()
      if (request !== compareRequest.current) return
      if (!response.ok) throw new Error(data.error)
      setComparison(data.comparison)
    } catch (error) {
      if (request === compareRequest.current) setStatus({ text: error instanceof Error ? error.message : String(error), error: true })
    }
  }

  function closeComparison() {
    compareRequest.current++
    setShowDraft(false); setComparison(null)
    const trigger = comparisonTrigger.current
    if (trigger?.isConnected) trigger.focus()
    else area.current?.focus()
  }

  function recoverDraft(content: string, version: string, trigger: HTMLButtonElement) {
    if (dirty && !window.confirm(L('Replace the open text with the private draft?', 'متن باز با پیش‌نویس خصوصی جایگزین شود؟'))) return
    compareRequest.current++
    setStatus(null)
    void loadFile(path, { content, version, trigger })
  }

  function applyCode() {
    if (dirty) { setStatus({ text: L('Save your changes first.', 'ابتدا تغییرات را ذخیره کنید.'), error: true }); return }
    setReviewId(id)
  }

  function showSearch() {
    setSearchOpen(true)
    requestAnimationFrame(() => { searchInput.current?.focus(); searchInput.current?.select() })
  }

  function closeSearch() {
    setSearchOpen(false)
    searchButton.current?.focus()
  }

  const tree = useMemo(() => {
    const groups = new Map<string, PackageRow['files']>()
    for (const file of pkg?.files || []) {
      const folder = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : ''
      groups.set(folder, [...(groups.get(folder) || []), file])
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [pkg])
  const previewHref = pkg?.manifest.pages?.[0] ? `/ext/${pkg.id}/${pkg.manifest.pages[0].slug}` : '/'

  if (!id) return <div className="xm-page pe-page" dir={fa ? 'rtl' : 'ltr'}>
    <header className="tb-hero"><div><span className="tb-eyebrow">ویرایشگر کد</span><h1>{L('Package editor', 'ویرایشگر افزونه و قالب')}</h1><p>{L('Pick an uploaded plugin or theme to edit its files.', 'یک افزونه یا قالب آپلودی را برای ویرایش فایل‌هایش انتخاب کنید.')}</p></div></header>
    <div className="xm-grid">{packages.map(row => <Link key={row.id} href={`/admin/extensions/editor?package=${row.id}`} className="xm-card"><div className="xm-card-head"><span className="xm-icon"><Icon name={row.manifest.kind === 'theme' ? 'palette' : 'code'} size={20}/></span><div className="xm-title"><h3>{fa ? row.manifest.name : row.manifest.nameEn || row.manifest.name}</h3><small dir="ltr">{row.id} · v{row.manifest.version}</small></div></div></Link>)}</div>
    {!packages.length && <div className="tb-empty">{L('Upload a package in Extensions first.', 'ابتدا از بخش افزونه‌ها یک بسته آپلود کنید.')} <Link href="/admin/extensions">{L('Go to Extensions', 'رفتن به افزونه‌ها')}</Link></div>}
  </div>

  return <div className="pe-page" dir={fa ? 'rtl' : 'ltr'}>
    {reviewId === id && <CodePackageReview key={id} id={id} label={L} onClose={() => setReviewId('')} onApplied={(sourcePackage, message) => {
      setPkg(sourcePackage)
      setStatus({ text: message, error: false })
      void loadFile(path)
    }}/>}
    <header className="pe-bar">
      <div className="pe-title">
        <Link href="/admin/extensions" className="btn btn-ghost btn-sm" aria-label={L('Back to extensions', 'بازگشت به افزونه‌ها')}><Icon name="arrow" size={16}/></Link>
        <div><h1>{pkg ? (fa ? pkg.manifest.name : pkg.manifest.nameEn || pkg.manifest.name) : id}</h1><small dir="ltr">{id}{pkg ? ` · v${pkg.manifest.version} · ${pkg.manifest.kind} · ${pkg.manifest.runtime}` : ''}</small></div>
      </div>
      <div className="pe-actions">
        <select className="input" value={id} aria-label={L('Package', 'بسته')} disabled={busy} onChange={event => {
          if (dirty && !window.confirm(L('Discard unsaved changes?', 'تغییرات ذخیره‌نشده کنار گذاشته شود؟'))) return
          loadRequest.current++; compareRequest.current++
          setPath('manifest.json'); setFileToken(''); draftVersion.current = null; setShowDraft(false); setComparison(null); setSearchOpen(false)
          router.push(`/admin/extensions/editor?package=${event.target.value}`)
        }}>{packages.map(row => <option key={row.id} value={row.id}>{row.manifest.name}</option>)}</select>
        {!code && <a className="btn btn-ghost btn-sm" href={previewHref} target="_blank" rel="noreferrer">{L('View site', 'مشاهدهٔ سایت')} ↗</a>}
        {code && <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" disabled={busy || pkg?.codeStatus === 'applied'} onClick={applyCode}>{pkg?.codeStatus === 'applied' ? L('Applied', 'اعمال‌شده') : L('Review to apply', 'بازبینی برای اعمال')}</button>}
        {dirty && editable && <button ref={compareButton} type="button" className="btn btn-ghost btn-sm" onClick={() => {
          comparisonTrigger.current = compareButton.current
          compareRequest.current++; setComparison(null); setShowDraft(true)
        }}>{L('Compare draft', 'مقایسهٔ پیش‌نویس')}</button>}
        <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || !editable || busy || loadingFile || !fileToken} onClick={() => void save()}>{busy ? L('Saving…', 'در حال ذخیره…') : L('Save (Ctrl+S)', 'ذخیره (Ctrl+S)')}</button>
      </div>
    </header>
    {code && <div className="xm-notice pe-notice">{L('Saved files go to a private staging area. Review the source and build before activation.', 'فایل‌ها در فضای خصوصی ذخیره می‌شوند. پیش از فعال‌سازی، سورس و نتیجهٔ ساخت را بررسی کنید.')}</div>}
    {status && <div className={`xm-notice pe-notice${status.error ? ' is-error' : ''}`} role="status">{status.text}</div>}
    {code && pkg?.codeApply && <PackageActivationPanel key={id} packageId={id} label={L} sourceRevision={`${pkg.updatedAt}:${pkg.codeApply.id}:${pkg.codeApply.phase}`} />}
    {signed && <div className="xm-notice pe-notice" role="status">{L('Install a newer signed release from Repository to change this palette.', 'برای تغییر این پالت، نسخهٔ تازهٔ امضاشده را از مخزن نصب کنید.')}</div>}
    {visibleComparison && <PackageComparison comparison={visibleComparison} draft={showDraft} label={L} onClose={closeComparison} />}
    {path === 'manifest.json' && editable && fileToken && <ManifestPreview key={fileToken} id={id} content={content} expected={fileToken} fa={fa} />}
    <div className="pe-layout">
      <aside className="pe-files" aria-label={L('Files', 'فایل‌ها')}>
        <div className="pe-files-head"><strong>{L('Files', 'فایل‌ها')}</strong>{!signed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void createFile()} disabled={busy || loadingFile}><Icon name="plus" size={15}/>{L('New', 'جدید')}</button>}</div>
        {tree.map(([folder, files]) => <div key={folder || '/'} className="pe-folder">
          {folder && <span className="pe-folder-name" dir="ltr">{folder}/</span>}
          {files.map(file => <button key={file.path} type="button" className={`pe-file${file.path === path ? ' is-on' : ''}${file.editable ? '' : ' is-binary'}`} onClick={() => open(file.path)} disabled={busy} dir="ltr" aria-current={file.path === path ? 'true' : undefined}><Icon name="file" size={14}/><span>{file.path.split('/').pop()}</span>{file.path === path && dirty && <i aria-label={L('unsaved', 'ذخیره‌نشده')}>●</i>}</button>)}
        </div>)}
        <details className="pe-help"><summary>{L('Placeholders & rules', 'راهنما و قوانین')}</summary><p dir="auto">{L('Use {{site.brand}}, {{locale}} and {{settings.key}} in HTML. Scripts, inline styles, iframes and forms are removed when rendering; style with CSS files. Relative image paths such as assets/logo.png point to files in this package.', 'در HTML از {{site.brand}}، {{locale}} و {{settings.key}} استفاده کنید. اسکریپت، style درون‌خطی، iframe و فرم هنگام نمایش حذف می‌شوند؛ ظاهر را با فایل CSS بسازید. مسیرهای نسبی مثل assets/logo.png به فایل‌های همین بسته اشاره می‌کنند.')}</p><p>{L('Press Alt+I to indent and Tab to move to the next control.', 'برای تورفتگی Alt+I و برای رفتن به کنترل بعدی Tab را بزنید.')}</p></details>
      </aside>
      <section className="pe-editor" aria-busy={loadingFile}>
        <div>
          <div className="pe-editor-head"><span dir="ltr">{path}</span>
            {editable && <div className="pe-editor-actions">
              {/\.(?:[jt]sx?|css|html?)$/i.test(path) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => area.current?.complete()} disabled={busy || loadingFile || !fileToken}>{L('Code suggestions', 'پیشنهاد کد')}</button>}
              <button ref={searchButton} type="button" className="btn btn-ghost btn-sm" onClick={searchOpen ? closeSearch : showSearch} disabled={busy || loadingFile || !fileToken} aria-expanded={searchOpen} aria-controls={searchOpen ? searchId : undefined}>{L('Find in file', 'جست‌وجو در فایل')}</button>
              {path !== 'manifest.json' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void deleteFile()} disabled={busy || loadingFile}>{L('Delete file', 'حذف فایل')}</button>}
            </div>}
          </div>
          {searchOpen && editable && <PackageSearch id={searchId} content={content} fa={fa} focusRef={searchInput} disabled={busy || loadingFile || !fileToken} onClose={closeSearch} onDraftChange={setContent} onReveal={(start, end) => area.current?.reveal(start, end)} />}
          {editable && fileToken && <PackageDraftPanel key={`${id}:${path}:${fileToken}`} id={id} path={path} content={content} baseToken={fileToken} dirty={dirty} disabled={busy || loadingFile} fa={fa} onStored={version => { draftVersion.current = version }} onRecover={recoverDraft} />}
        </div>
        {editable ? <SourceEditor key={`${id}:${path}`} ref={area} path={path} content={content} fa={fa}
          disabled={loadingFile || busy || !fileToken} onChange={setContent} onSave={() => void save()} onSearch={showSearch}/>
          : <div className="pe-binary">{/\.(png|jpe?g|webp|gif|avif|svg|ico)$/i.test(path) && pkg && !code ? <img src={`/api/public/packages/${pkg.id}/files/${path}`} alt=""/> : <Icon name="file" size={40}/>}<p>{L('Media files are replaced by uploading a new version of the package.', 'فایل‌های رسانه با آپلود نسخهٔ جدید بسته جایگزین می‌شوند.')}</p></div>}
      </section>
      <PackageHistory revisions={revisions} fa={fa} label={L} disabled={busy || loadingFile} onCompare={(token, trigger) => void compareRevision(token, trigger)} onRestore={index => void restore(index)} />
    </div>
  </div>
}
