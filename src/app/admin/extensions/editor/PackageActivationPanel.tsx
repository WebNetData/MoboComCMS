'use client'

import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import Icon from '@/components/site/Icon'
import styles from './PackageActivationPanel.module.css'

type Action = 'promote' | 'rollback'
type Item = {
  operationId: string
  headSha: string
  artifact: string
  state: 'ready' | 'pending' | 'active' | 'rolled-back'
  action: Action | null
  approvedAction: Action | null
  expiresAt: number | null
}
type Label = (english: string, persian: string) => string
type Snapshot = { items: Item[]; freshSession: boolean }
type Selection = { item: Item; action: Action; revision: string }
type Notice = { tone: 'error' | 'success' | 'conflict' }
type ReviewResponse = { snapshot: Snapshot | null; forbidden?: boolean }

const stateLabels: Record<Item['state'], [string, string]> = {
  ready: ['Ready for approval', 'آمادهٔ تأیید'],
  pending: ['Awaiting host', 'در انتظار میزبان'],
  active: ['Activated by host', 'فعال‌شده روی میزبان'],
  'rolled-back': ['Rollback recorded', 'بازگشت نسخه ثبت شد'],
}
const noticeLabels: Record<Notice['tone'], [string, string]> = {
  success: ['Approval recorded. Refresh to check the host status.', 'تأیید ثبت شد. برای دیدن نتیجه، وضعیت میزبان را تازه‌سازی کنید.'],
  conflict: ['The operation changed. Review the current status before confirming again.', 'وضعیت عملیات تغییر کرد. پیش از تأیید دوباره وضعیت فعلی را بررسی کنید.'],
  error: ['Approval could not be recorded. Check your session and try again.', 'تأیید ثبت نشد. نشست خود را بررسی کنید و دوباره تلاش کنید.'],
}
const dateOptions = { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' } as const
const dateFormat = {
  fa: new Intl.DateTimeFormat('fa-IR', dateOptions),
  en: new Intl.DateTimeFormat('en-US', dateOptions),
}

function actionLabel(action: Action, label: Label) {
  return action === 'promote' ? label('Approve activation', 'تأیید فعال‌سازی') : label('Approve rollback', 'تأیید بازگشت نسخه')
}

async function readActivation(endpoint: string, signal: AbortSignal): Promise<ReviewResponse> {
  const reply = await fetch(endpoint, { signal, cache: 'no-store' })
  if (reply.status === 403) return { snapshot: null, forbidden: true }
  return { snapshot: reply.ok ? await reply.json() : null }
}

function useActivationReview(packageId: string, endpoint: string, request: string) {
  const [response, setResponse] = useState<(ReviewResponse & { packageId: string; request: string }) | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    const accept = (data: ReviewResponse) => {
      if (!controller.signal.aborted) setResponse({ packageId, request, ...data })
    }
    void readActivation(endpoint, controller.signal).then(accept).catch(() => accept({ snapshot: null }))
    return () => controller.abort()
  }, [endpoint, packageId, request])

  const current = response?.request === request ? response : null
  const refreshingVisible = response?.packageId === packageId && Boolean(response.snapshot?.items.length)
  const visible = current
    ? !current.forbidden && current.snapshot?.items.length !== 0
    : refreshingVisible
  return { snapshot: current?.snapshot, loading: !current, visible }
}

function ActivationRow({ item, confirmation, disabled, saving, locale, label, confirmationText, onSelect, onCancel, onApprove }: {
  item: Item
  confirmation: Selection | null
  disabled: boolean
  saving: boolean
  locale: 'fa' | 'en'
  label: Label
  confirmationText: RefObject<HTMLParagraphElement | null>
  onSelect: (trigger: HTMLButtonElement, item: Item, action: Action) => void
  onCancel: () => void
  onApprove: (confirmation: Selection) => void
}) {
  return <li className={styles.release}>
    <div className={styles.releaseHead}>
      <span className={styles.badge} data-state={item.state}>{label(...stateLabels[item.state])}</span>
      <bdi dir="ltr" className={styles.commit} title={item.headSha}>{item.headSha.slice(0, 12)}</bdi>
      {item.action && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={!!confirmation} disabled={disabled}
        onClick={event => {
          if (confirmation) onCancel()
          else if (item.action) onSelect(event.currentTarget, item, item.action)
        }}>{actionLabel(item.action, label)}</button>}
    </div>
    {item.expiresAt !== null && item.approvedAction && <p className={styles.receipt}>
      {item.approvedAction === 'promote' ? label('Activation approval expires', 'مهلت تأیید فعال‌سازی') : label('Rollback approval expires', 'مهلت تأیید بازگشت نسخه')}{' '}
      <time dateTime={new Date(item.expiresAt).toISOString()}>{dateFormat[locale].format(item.expiresAt)}</time>
    </p>}
    {(confirmation || item.approvedAction) && <dl className={styles.identity}>
      <div><dt>{label('Operation ID', 'شناسهٔ عملیات')}</dt><dd><bdi dir="ltr">{item.operationId}</bdi></dd></div>
      <div><dt>{label('Git commit', 'کامیت Git')}</dt><dd><bdi dir="ltr">{item.headSha}</bdi></dd></div>
      <div><dt>{label('Build fingerprint', 'اثر انگشت خروجی ساخت')}</dt><dd><bdi dir="ltr">{item.artifact}</bdi></dd></div>
    </dl>}
    {confirmation && <div className={styles.confirm}>
      <p ref={confirmationText} tabIndex={-1}>{confirmation.action === 'promote'
        ? label('Confirm approval for this exact build.', 'فعال‌سازی همین خروجی ساخت را تأیید کنید.')
        : label('Confirm approval to restore the previous healthy version.', 'بازگشت به نسخهٔ سالم قبلی را تأیید کنید.')}</p>
      <div className={styles.actions}>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => onApprove(confirmation)}>
          {saving ? label('Recording approval…', 'در حال ثبت تأیید…') : label('Record approval', 'ثبت تأیید')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={onCancel}>{label('Cancel', 'انصراف')}</button>
      </div>
    </div>}
  </li>
}

export default function PackageActivationPanel({ packageId, sourceRevision, label }: {
  packageId: string
  sourceRevision: string
  label: Label
}) {
  const heading = useId()
  const endpoint = `/api/admin/packages/${encodeURIComponent(packageId)}/activation`
  const [revision, setRevision] = useState(0)
  const request = `${endpoint}/${sourceRevision}/${revision}`
  const { snapshot, loading, visible } = useActivationReview(packageId, endpoint, request)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [notice, setNotice] = useState<{ packageId: string; value: Notice } | null>(null)
  const [saving, setSaving] = useState(false)
  const activeRequest = useRef<AbortController | null>(null)
  const confirmationText = useRef<HTMLParagraphElement>(null)
  const refreshButton = useRef<HTMLButtonElement>(null)
  const actionButton = useRef<HTMLButtonElement | null>(null)

  useEffect(() => () => activeRequest.current?.abort(), [])

  const shownSelection = selection?.revision === request ? selection : null
  useEffect(() => {
    if (shownSelection) confirmationText.current?.focus()
  }, [shownSelection])

  const feedback = notice?.packageId === packageId ? notice.value : null
  const locale = label('en', 'fa') === 'fa' ? 'fa' : 'en'

  function refresh() {
    if (loading || saving) return
    setNotice(null)
    setRevision(value => value + 1)
  }

  function choose(trigger: HTMLButtonElement, item: Item, action: Action) {
    actionButton.current = trigger
    setSelection({ item, action, revision: request })
  }

  function cancel() {
    setSelection(null)
    requestAnimationFrame(() => (actionButton.current?.isConnected ? actionButton.current : refreshButton.current)?.focus())
  }

  async function approve(candidate: Selection) {
    if (activeRequest.current || candidate.revision !== request || !snapshot?.freshSession) return
    const controller = new AbortController()
    activeRequest.current = controller
    setNotice(null)
    setSaving(true)
    const { operationId, headSha, artifact } = candidate.item
    try {
      const reply = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ operationId, headSha, artifact, action: candidate.action }),
      })
      if (controller.signal.aborted) return
      setNotice({ packageId, value: { tone: reply.ok ? 'success' : reply.status === 409 ? 'conflict' : 'error' } })
    } catch {
      if (!controller.signal.aborted) setNotice({ packageId, value: { tone: 'error' } })
    } finally {
      setSaving(false)
      if (!controller.signal.aborted) {
        activeRequest.current = null
        setSelection(null)
        setRevision(value => value + 1)
        refreshButton.current?.focus()
      }
    }
  }

  if (!visible && !feedback) return null

  return <section className={styles.panel} aria-labelledby={heading}>
    <header className={styles.header}>
      <Icon name="shield" size={20} />
      <div>
        <h2 id={heading}>{label('Package activation', 'فعال‌سازی بسته')}</h2>
        <p>{label('Owner approval is recorded here. The host checks it again before changing the active version.', 'تأیید مالک اینجا ثبت می‌شود. میزبان پیش از تغییر نسخهٔ فعال دوباره آن را بررسی می‌کند.')}</p>
      </div>
      <button ref={refreshButton} type="button" className="btn btn-ghost btn-sm" onClick={refresh} aria-disabled={loading || saving}>
        {label('Refresh status', 'تازه‌سازی وضعیت')}
      </button>
    </header>

    {feedback && <p className={styles.notice} data-tone={feedback.tone} role={feedback.tone === 'success' ? 'status' : 'alert'}>
      {label(...noticeLabels[feedback.tone])}
    </p>}
    <div aria-busy={loading || saving}>
      {loading && <p className={styles.notice} role="status">{label('Checking activation status…', 'در حال بررسی وضعیت فعال‌سازی…')}</p>}
      {!loading && !snapshot && <p className={styles.notice} data-tone="error" role="alert">{label('Activation status is unavailable. Refresh to retry.', 'وضعیت فعال‌سازی در دسترس نیست. دوباره تازه‌سازی کنید.')}</p>}
      {snapshot && !snapshot.freshSession && snapshot.items.some(item => item.action) && <p className={styles.notice}>
        {label('Sign in again before confirming an activation or rollback.', 'پیش از تأیید فعال‌سازی یا بازگشت نسخه، دوباره وارد حساب شوید.')}
      </p>}
      {!!snapshot?.items.length && <ul className={styles.list}>
        {snapshot.items.map(item => {
          const confirmation = shownSelection?.item.operationId === item.operationId ? shownSelection : null
          return <ActivationRow key={item.operationId} item={item} confirmation={confirmation}
            disabled={!snapshot.freshSession || Boolean(shownSelection && !confirmation) || saving} saving={saving} label={label} locale={locale}
            confirmationText={confirmationText} onSelect={choose} onCancel={cancel} onApprove={candidate => void approve(candidate)} />
        })}
      </ul>}
    </div>
  </section>
}
