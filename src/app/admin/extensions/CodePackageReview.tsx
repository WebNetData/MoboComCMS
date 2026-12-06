import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { PackageRow } from './package-types'
import styles from './CodePackageReview.module.css'

type Review = {
  name: string
  version: string
  token: string
  files: { path: string; bytes: number }[]
  build?: BuildProof
  destination: { mode: 'git' | 'local' | 'off'; ready: boolean; repo?: string; branch?: string; directory: string; requestsDeployment: boolean; buildProofRequired: boolean }
}

type BuildProof = { base: string; artifact: string; dependencies: string; validatedAt: string }
type CodeApplyResult = { package: PackageRow; mode: 'git' | 'local' }

function archiveBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export default function CodePackageReview({ id, label, onClose, onApplied }: {
  id: string
  label: (english: string, persian: string) => string
  onClose: () => void
  onApplied: (pkg: PackageRow, message: string) => void
}) {
  const title = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const pending = useRef<AbortController | null>(null)
  const receiptField = useRef<HTMLTextAreaElement>(null)
  const verifiedStatus = useRef<HTMLElement>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'review' | 'input' | 'proof' | 'apply' | null>('review')
  const [receipt, setReceipt] = useState('')
  const [verified, setVerified] = useState<BuildProof | null>(null)
  const endpoint = `/api/admin/packages/${id}/apply`
  const inspect = useCallback(async () => {
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    setBusy('review')
    setError('')
    setReview(null)
    setReceipt('')
    setVerified(null)
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal: request.signal })
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        throw new Error(failure?.error || label('Could not open code review.', 'بازبینی بسته باز نشد.'))
      }
      const data = await response.json()
      if (!request.signal.aborted) setReview(data.review)
    } catch (cause) {
      if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : label('Review failed.', 'بازبینی انجام نشد.'))
    } finally {
      if (!request.signal.aborted) setBusy(null)
    }
  }, [endpoint, label])

  useEffect(() => {
    const node = dialog.current
    const trigger = document.activeElement
    if (node && !node.open) node.showModal()
    void inspect()
    return () => {
      pending.current?.abort()
      if (node?.open) node.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [inspect])

  async function downloadBuildInput() {
    if (!review || busy) return
    setBusy('input')
    setError('')
    try {
      const response = await fetch(`${endpoint}/input?reviewed=${encodeURIComponent(review.token)}`, {
        cache: 'no-store', referrerPolicy: 'no-referrer',
      })
      if (!response.ok) {
        if (response.status === 409) setReview(null)
        const failure = await response.json().catch(() => null)
        throw new Error(failure?.error || label('The build input could not be downloaded.', 'دریافت ورودی ساخت انجام نشد.'))
      }
      const descriptor = response.headers.get('x-mobocom-build-input')
      if (!descriptor) throw Error()
      const bundle = JSON.stringify({ descriptor, archive: await archiveBase64(await response.blob()) })
      const url = URL.createObjectURL(new Blob([bundle], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${id}-build-input.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : label('The build input could not be downloaded.', 'دریافت ورودی ساخت انجام نشد.'))
    } finally { setBusy(null) }
  }

  async function verifyBuild() {
    if (!review?.destination.buildProofRequired || !receipt.trim() || busy) return
    setBusy('proof')
    setError('')
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'inspect-build', buildReceipt: receipt.trim() }) })
      const data = await response.json().catch(() => null)
      if (!response.ok || data?.token !== review.token) {
        if (response.status === 409 || response.ok) setReview(null)
        throw new Error(data?.error || label('Reopen the review and check the build receipt again.', 'بازبینی بسته را تازه کنید و رسید ساخت را دوباره بررسی کنید.'))
      }
      setVerified(data.build)
      requestAnimationFrame(() => verifiedStatus.current?.focus())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : label('The build receipt could not be verified.', 'بررسی رسید ساخت انجام نشد.'))
    } finally { setBusy(null) }
  }

  async function apply() {
    if (!review?.destination.ready || busy || (review.destination.buildProofRequired && !verified)) return
    setBusy('apply')
    setError('')
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewed: review.token, ...(verified ? { buildReceipt: receipt.trim() } : {}) }) })
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        if (response.status === 409) setReview(null)
        throw new Error(failure?.error || label('Applying the staged source failed.', 'آماده‌سازی سورس انجام نشد.'))
      }
      const result: CodeApplyResult = await response.json()
      onApplied(result.package, result.mode === 'git'
        ? label('Source prepared in Git. Review the build and confirm deployment before activation.', 'سورس در Git آماده شد. پیش از فعال‌سازی، نتیجهٔ ساخت و وضعیت استقرار را بررسی کنید.')
        : label('Source written locally. Review the build and restart before activation.', 'سورس محلی نوشته شد. پیش از فعال‌سازی، نتیجهٔ ساخت را بازبینی و سرویس را دوباره راه‌اندازی کنید.'))
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : label('Applying the staged source failed.', 'آماده‌سازی سورس انجام نشد.'))
    } finally {
      setBusy(null)
    }
  }

  const build = verified ?? review?.build
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={title} aria-busy={!!busy}
    onCancel={event => { event.preventDefault(); if (busy !== 'apply') onClose() }}>
    <header>
      <h2 id={title}>{label('Review staged code', 'بازبینی بستهٔ کددار')}</h2>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy === 'apply'} onClick={onClose}>{label('Close', 'بستن')}</button>
    </header>
    <div className={styles.body} role="region" aria-label={label('Review details', 'جزئیات بازبینی')} tabIndex={0}>
    {busy === 'review' && <p role="status">{label('Reading the staged files…', 'در حال خواندن فایل‌های بسته…')}</p>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {review && <>
      <dl className={styles.summary}>
        <div><dt>{label('Package', 'بسته')}</dt><dd>{review.name} <bdi dir="ltr">v{review.version}</bdi></dd></div>
        <div><dt>{label('Destination', 'مقصد اعمال')}</dt><dd>
          {review.destination.repo && review.destination.branch && <><bdi dir="ltr">{review.destination.repo}@{review.destination.branch}</bdi><br/></>}
          <bdi dir="ltr">{review.destination.directory}</bdi>
        </dd></div>
      </dl>
      <p>{review.destination.ready
        ? label('Trusted code receives full server access after a successful build.', 'کد مورد اعتماد پس از ساخت موفق با دسترسی کامل سرور اجرا می‌شود.')
        : label('The apply destination is unavailable.', 'مقصد اعمال در دسترس نیست.')}</p>
      {review.destination.ready && review.destination.requestsDeployment && <p className={styles.callout}>
        {label('Publishing a changed Git commit also sends the configured deployment request.', 'با انتشار کامیت تازه در Git، درخواست استقرارِ پیکربندی‌شده هم ارسال می‌شود.')}
      </p>}
      {review.destination.buildProofRequired && <div className={styles.proof}>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => void downloadBuildInput()}>
          {busy === 'input' ? label('Preparing input…', 'در حال آماده‌سازی…') : label('Download build input', 'دریافت ورودی ساخت')}
        </button>
        {verified ? <div className={styles.verified}>
          <strong ref={verifiedStatus} tabIndex={-1} role="status">{label('Build receipt verified', 'رسید ساخت تأیید شد')}</strong>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => {
            setVerified(null)
            setReceipt('')
            requestAnimationFrame(() => receiptField.current?.focus())
          }}>
            {label('Replace receipt', 'تعویض رسید')}
          </button>
        </div> : <>
        <label>
          <span>{label('Signed isolated build receipt', 'رسید امضاشدهٔ ساخت ایزوله')}</span>
          <textarea ref={receiptField} className="input" rows={2} dir="ltr" maxLength={2048} value={receipt} disabled={!!busy}
            spellCheck={false} autoComplete="off" onChange={event => { setReceipt(event.target.value); setVerified(null) }}/>
        </label>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy || !receipt.trim() || !!verified} onClick={() => void verifyBuild()}>
          {busy === 'proof' ? label('Verifying…', 'در حال بررسی…') : label('Verify receipt', 'بررسی رسید')}
        </button>
        </>}
      </div>}
      {build && <dl className={styles.summary} aria-label={label('Verified isolated build', 'ساخت ایزولهٔ تأییدشده')}>
        <div><dt>{label('Validated Git base', 'نسخهٔ پایهٔ بررسی‌شده')}</dt><dd><bdi dir="ltr">{build.base}</bdi></dd></div>
        <div><dt>{label('Build artifact fingerprint', 'اثر انگشت خروجی ساخت')}</dt><dd><bdi dir="ltr">{build.artifact}</bdi></dd></div>
      </dl>}
      <ul className={styles.files} aria-label={label('Staged files', 'فایل‌های آمادهٔ اعمال')}>
        {review.files.map(file => <li key={file.path}><bdi dir="ltr">{file.path}</bdi><small>{file.bytes.toLocaleString(label('en-US', 'fa-IR'))} {label('bytes', 'بایت')}</small></li>)}
      </ul>
    </>}
    </div>
    <footer>
      {!review && busy === null && <button className="btn btn-ghost" type="button" onClick={() => void inspect()}>{label('Review the latest version', 'بازبینی نسخهٔ تازه')}</button>}
      {review && <button type="button" className="btn btn-primary" onClick={() => void apply()} disabled={!!busy || !review.destination.ready || (review.destination.buildProofRequired && !verified)}>
        {busy === 'apply' ? label('Preparing…', 'در حال آماده‌سازی…') : label('Confirm source preparation', 'تأیید آماده‌سازی سورس')}
      </button>}
    </footer>
  </dialog>
}
