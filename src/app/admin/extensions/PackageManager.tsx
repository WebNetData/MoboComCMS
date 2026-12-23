'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '@/components/site/Icon'

import type { StagedPermissionConflict } from '@/modules/packages/domain/format'
import type { ArchiveTrial } from '@/modules/packages/domain/archive-trial'
import type { PackageRow } from './package-types'
import PackageCard from './PackageCard'
import CodePackageReview from './CodePackageReview'
import ArchiveTrialPanel from './ArchiveTrialPanel'
export type { PackageRow } from './package-types'

type CodeStatus = { mode: 'git' | 'local' | 'off'; ready: boolean; detail: string; deployHook: boolean; owner: boolean }
type Builtin = { id: string; kind: 'plugin' | 'theme'; name: string }
type ArchiveReview = { id: string; name: string; version: string; kind: 'plugin' | 'theme'; runtime: 'code' | 'declarative'; files: number; token: string; installedVersion: string | null; enabled: boolean; uninstalled: boolean; permissionConflicts?: StagedPermissionConflict[]; trial?: ArchiveTrial | 'too-large' | null }

/** Uploaded plugins and themes: install from .zip, switch on, configure, edit, export or remove. */
export default function PackageManager({ fa, onChanged }: { fa: boolean; onChanged?: () => void }) {
  const L = useCallback((en: string, persian: string) => (fa ? persian : en), [fa])
  const [rows, setRows] = useState<PackageRow[]>([])
  const [code, setCode] = useState<CodeStatus | null>(null)
  const [builtins, setBuiltins] = useState<Builtin[]>([])
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState('')
  const [reviewId, setReviewId] = useState('')
  const [drag, setDrag] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [archive, setArchive] = useState<{ file: File; review: ArchiveReview } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const hasPending = rows.some(row => row.codeApply && row.codeApply.phase !== 'applied' && row.codeApply.phase !== 'cancelled')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/packages', { cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || L('Could not load packages.', 'دریافت بسته‌ها ناموفق بود.'))
      setRows(data.packages || []); setCode(data.code || null); setBuiltins(data.builtins || []); setLoadError(false)
    } catch (error) {
      setLoadError(true)
      setMessage({ text: error instanceof Error ? error.message : L('Could not load packages.', 'دریافت بسته‌ها ناموفق بود.'), error: true })
    } finally { setLoading(false) }
  }, [L])
  useEffect(() => { void load() }, [load])

  async function call(id: string, request: () => Promise<Response>, success: string) {
    setBusy(id); setMessage(null)
    try {
      const res = await request()
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || L('The request failed.', 'درخواست ناموفق بود.'))
      await load()
      onChanged?.()
      setMessage({ text: success, error: false })
      return data
    } catch (error) { await load().catch(() => {}); setMessage({ text: error instanceof Error ? error.message : String(error), error: true }) }
    finally { setBusy('') }
  }

  async function inspectArchive(file: File | undefined) {
    if (!file || hasPending || busy || loading || loadError) return
    if (input.current) input.current.value = ''
    setArchive(null)
    if (!/\.zip$/i.test(file.name)) { setMessage({ text: L('Choose a .zip package.', 'یک فایل ‎.zip انتخاب کنید.'), error: true }); return }
    setBusy('preview')
    setMessage(null)
    const form = new FormData()
    form.append('file', file)
    try {
      const response = await fetch(`/api/admin/packages?preview=1&trialLocale=${fa ? 'fa' : 'en'}`, { method: 'POST', body: form })
      if (!response.ok) {
        const problem = await response.json().catch(() => null)
        throw new Error(problem?.error || L('Could not review the archive.', 'بررسی فایل بسته ممکن نشد.'))
      }
      const review: ArchiveReview = await response.json()
      if (typeof review?.token !== 'string') throw new Error(L('Could not review the archive.', 'بررسی فایل بسته ممکن نشد.'))
      setArchive({ file, review })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : L('Could not review the archive.', 'بررسی فایل بسته ممکن نشد.'), error: true })
    } finally { setBusy('') }
  }

  async function installArchive() {
    if (!archive || hasPending || busy || loading || loadError) return
    const form = new FormData()
    form.append('file', archive.file)
    const data = await call('upload', () => fetch('/api/admin/packages', { method: 'POST', body: form, headers: { 'x-package-preflight': archive.review.token } }), L('Package installed.', 'بسته نصب شد.'))
    if (data?.package) {
      const { name, version, solutionPack, runtime, design } = data.package.manifest
      let text = L(`${name} is installed. Turn it on when you are ready.`, `«${name}» نصب شد. هر وقت آماده بودید فعالش کنید.`)
      if (data.upgraded) text = L(`${name} was updated to v${version}.`, `«${name}» به نسخهٔ ${version} به‌روز شد.`)
      else if (design?.sectionTarget) text = L(`${name} is installed. Assign it to its section in Studio.`, `«${name}» نصب شد. قالب را در استودیو برای بخش مقصد انتخاب کنید.`)
      else if (solutionPack) text = L('Solution Pack installed. Review its configuration before applying it.', 'بستهٔ راه‌اندازی نصب شد؛ پیش از اعمال، پیکربندی آن را بررسی کنید.')
      else if (runtime === 'code') text = L(`${name} was uploaded. Apply trusted source, then review the build and deployment before activation.`, `«${name}» آپلود شد. سورس مورد اعتماد را اعمال کنید و پیش از فعال‌سازی، build و استقرار را بررسی کنید.`)
      setMessage({ text, error: false })
    }
    setArchive(null)
  }

  const patch = (row: PackageRow, body: Record<string, unknown>, success: string) =>
    call(row.id, () => fetch(`/api/admin/packages/${row.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), success)
  const remove = (row: PackageRow) => {
    if (!window.confirm(L(`Uninstall ${row.manifest.name}? Its files, settings and history are retained privately. Reinstall with a validated package upload.`, `«${row.manifest.name}» حذف نصب شود؟ فایل‌ها، تنظیمات و سوابق به‌صورت خصوصی حفظ می‌شوند. نصب دوباره با بارگذاری بستهٔ معتبر انجام می‌شود.`))) return
    void call(row.id, () => fetch(`/api/admin/packages/${row.id}`, { method: 'DELETE' }), L('Uninstalled; data retained.', 'حذف نصب شد؛ داده‌ها حفظ شدند.'))
  }
  async function apply(row: PackageRow) {
    if (row.codeApply?.intent === 'cancel' && row.codeApply.phase !== 'cancelled' && row.codeApply.phase !== 'applied') {
      if (!window.confirm(L('Continue the previous cancellation?', 'لغو قبلی ادامه پیدا کند؟'))) return
      await call(row.id, () => fetch(`/api/admin/packages/${row.id}/apply`, { method: 'POST' }), L('Cancellation completed; package data and backup retained.', 'لغو کامل شد؛ داده‌ها و نسخهٔ پشتیبان بسته حفظ شدند.'))
      return
    }
    setReviewId(row.id)
  }
  async function cancelApply(row: PackageRow) {
    const local = row.codeApply?.mode === 'local'
    if (!window.confirm(local
      ? L('Cancel this apply and restore the recorded original source only if it is unchanged? Package files, settings, history and backup are retained.', 'این اعمال لغو و سورس اصلی ثبت‌شده فقط در صورت تغییرنکردن بازیابی شود؟ فایل‌ها، تنظیمات، سوابق و نسخهٔ پشتیبان بسته حفظ می‌شوند.')
      : L('Cancel this apply plan? Only a verified unpublishable plan can be cancelled; a published commit is never reverted.', 'برنامهٔ اعمال لغو شود؟ فقط برنامه‌ای که منتشرنشدنی بودن آن تأیید شده لغو می‌شود؛ commit منتشرشده بازگردانده نمی‌شود.'))) return
    await call(row.id, () => fetch(`/api/admin/packages/${row.id}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'cancel' }) }), L('Apply cancelled; package data and backup retained.', 'اعمال لغو شد؛ داده‌ها و نسخهٔ پشتیبان بسته حفظ شدند.'))
  }
  async function editBuiltin(id: string) {
    if (!id) return
    const data = await call('source', () => fetch('/api/admin/packages/source', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }), L('Source opened as a code package.', 'سورس به‌صورت بستهٔ کددار باز شد.'))
    if (data?.package) window.location.href = `/admin/extensions/editor?package=${data.package.id}`
  }

  return <section id="uploaded-packages" className="xm-section" aria-labelledby="pm-title">
    {reviewId && <CodePackageReview key={reviewId} id={reviewId} label={L} onClose={() => setReviewId('')} onApplied={(pkg, message) => {
      setRows(items => items.map(row => row.id === pkg.id ? pkg : row))
      setMessage({ text: message, error: false })
      void load()
      onChanged?.()
    }}/>}
    <h2 id="pm-title">{L('Uploaded plugins & themes', 'افزونه‌ها و قالب‌های آپلودی')}</h2>
    <div className={`pm-drop${drag ? ' is-drag' : ''}`} onDragOver={event => { event.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={event => { event.preventDefault(); setDrag(false); void inspectArchive(event.dataTransfer.files?.[0]) }} aria-busy={busy === 'preview' || busy === 'upload'}>
      <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={event => void inspectArchive(event.target.files?.[0])} disabled={!!busy || hasPending || loading || loadError}/>
      <Icon name="upload" size={22}/>
      <div><strong>{busy === 'preview' ? L('Reviewing archive…', 'در حال بررسی بسته…') : busy === 'upload' ? L('Installing…', 'در حال نصب…') : drag ? L('Drop the package here', 'بسته را اینجا رها کنید') : L('Review a plugin or theme', 'بررسی افزونه یا قالب')}</strong>
      <small>{L('Choose a zip archive to review compatibility before installation.', 'فایل زیپ را برای بررسی سازگاری پیش از نصب انتخاب کنید.')}</small></div>
      <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || hasPending || loading || loadError} onClick={() => input.current?.click()}>{L('Choose zip file', 'انتخاب فایل zip')}</button>
      {hasPending && <small>{L('Resume or cancel the pending apply before uploading packages.', 'پیش از بارگذاری بسته، اعمال ناتمام را ادامه دهید یا لغو کنید.')}</small>}
    </div>
    {archive && <section className="card pm-archive-review" aria-labelledby="pm-archive-title">
      <h3 id="pm-archive-title">{L('Archive review', 'بررسی بسته')}</h3>
      <p role="status">{L('Ready for confirmation', 'آمادهٔ تأیید')} · <bdi>{archive.review.name} v{archive.review.version}</bdi> · {L(`${archive.review.files} files`, `${archive.review.files.toLocaleString('fa-IR')} فایل`)}</p>
      <p className="muted">{archive.review.kind === 'theme' ? L('Theme', 'قالب') : L('Plugin', 'افزونه')} · <bdi>{archive.review.id}</bdi></p>
      {archive.review.installedVersion && <p>{L('Existing version', 'نسخهٔ موجود')} <bdi>v{archive.review.installedVersion}</bdi>{archive.review.enabled && <> · {L('Active package', 'بستهٔ فعال')}</>}</p>}
      {archive.review.runtime === 'code' && <p className="muted">{L('Code is staged for build and activation review.', 'کد برای ساخت و بازبینی فعال‌سازی آماده می‌شود.')}</p>}
      {archive.review.trial === 'too-large'
        ? <p className="muted">{L('The archive passed validation. Its content exceeds the preview limit.', 'اعتبارسنجی بسته انجام شد. حجم محتوا از سقف پیش‌نمایش بیشتر است.')}</p>
        : archive.review.trial && <ArchiveTrialPanel trial={archive.review.trial} label={L} />}
      {!!archive.review.permissionConflicts?.length && <div>
        <p><strong>{L('Resolve shared permission IDs before applying these plugins.', 'پیش از اعمال این افزونه‌ها، تداخل شناسه‌های مجوز را برطرف کنید.')}</strong></p>
        <ul>{archive.review.permissionConflicts.map(({ packageId, permissionIds }) => <li key={packageId}>
          <bdi>{packageId}</bdi> · <bdi>{permissionIds.join(', ')}</bdi>
        </li>)}</ul>
      </div>}
      <div className="pm-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || hasPending || loading || loadError} onClick={() => void installArchive()}>
          {archive.review.uninstalled ? L('Reinstall reviewed package', 'نصب دوبارهٔ بسته') : archive.review.installedVersion ? L('Update reviewed package', 'به‌روزرسانی بسته') : L('Install reviewed package', 'نصب بستهٔ بررسی‌شده')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => setArchive(null)}>{L('Cancel', 'لغو')}</button>
      </div>
    </section>}
    {message && <div className={`xm-notice${message.error ? ' is-error' : ''}`} role="status">{message.text}</div>}
    {code && <details className="pm-code"><summary>{L('Edit built-in source', 'ویرایش سورس داخلی')}</summary>
      <span className={`xm-chip${code.ready ? '' : ' is-warn'}`}>{L('Code packages', 'بسته‌های کددار')}: {code.mode === 'git' ? `Git · ${code.detail}` : code.mode === 'local' ? L('local source', 'سورس محلی') : L('off', 'غیرفعال')}</span>
      {!code.ready && <small className="muted">{code.mode === 'off' ? L('Installing code packages is off on this server. To turn it on, set PACKAGE_APPLY_MODE to git or local (see docs/packages).', 'نصب بستهٔ کددار روی این سرور خاموش است. برای روشن‌کردن، PACKAGE_APPLY_MODE را روی git یا local تنظیم کنید (راهنما: docs/packages).') : code.detail}</small>}
      {code.owner && code.ready && builtins.length > 0 && <label className="pm-builtin"><span>{L('Edit code of a built-in theme/plugin', 'ویرایش کد قالب/افزونهٔ داخلی')}</span><select className="input" value="" disabled={!!busy || hasPending} onChange={event => void editBuiltin(event.target.value)}><option value="">{L('Choose…', 'انتخاب…')}</option>{builtins.map(item => <option key={item.id} value={item.id}>{item.kind === 'theme' ? L('Theme', 'قالب') : L('Plugin', 'افزونه')} · {item.name}</option>)}</select></label>}
    </details>}
    {loading ? <div className="tb-empty" role="status">{L('Loading packages…', 'در حال دریافت بسته‌ها…')}</div>
      : loadError ? <div className="tb-empty"><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setLoading(true); setMessage(null); void load() }}>{L('Retry', 'تلاش دوباره')}</button></div>
      : !rows.length ? <div className="tb-empty">{L('No packages uploaded yet. Sample packages live in docs/packages/examples.', 'هنوز بسته‌ای آپلود نشده است. نمونه‌ها در docs/packages/examples هستند.')}</div>
      : <div className="pm-grid">{rows.map(row => <PackageCard key={row.id} row={row} fa={fa} code={code} busy={busy} open={open} L={L} setOpen={setOpen} patch={patch} remove={remove} apply={apply} cancelApply={cancelApply} onSolutionApplied={() => { void load(); onChanged?.() }}/>)}</div>}
  </section>
}
