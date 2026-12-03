'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SECURE_DOCUMENT_MAX_BYTES, SECURE_DOCUMENT_MAX_VERSIONS, SECURE_DOCUMENT_REASONS, type SecureRequestView } from '@/modules/store/domain/secure-request'
import s from './SecureRequests.module.css'

const DOCUMENT_STATUS: Record<string, string> = {
  SUBMITTED: 'دریافت شد، در انتظار بررسی',
  RETURNED: 'نیازمند اصلاح',
  ACCEPTED: 'تأیید شد',
  CLOSED: 'پایان‌یافته',
}

export default function SecureDocumentRequest({ item, endpoint, staff, active, disabled, refresh }: {
  item: SecureRequestView
  endpoint: string
  staff: boolean
  active: boolean
  disabled: boolean
  refresh: () => Promise<void>
}) {
  const [picked, setPicked] = useState<{ file: File; key: string } | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const command = useRef<AbortController | null>(null)
  const history = item.documents ?? []
  const latest = history.at(-1)
  const labelId = `secure-document-note-${item.id}`
  useEffect(() => () => command.current?.abort(), [])

  async function send(url: string, request: RequestInit) {
    if (disabled || !active || command.current) return
    const controller = new AbortController()
    command.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await fetch(url, { ...request, method: 'POST', signal: controller.signal, cache: 'no-store' })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        if (response.status === 409) await refresh()
        throw new Error(result?.error || 'عملیات مدرک انجام نشد.')
      }
      setPicked(null)
      setReason('')
      await refresh()
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'ارتباط با بخش درخواست امن برقرار نشد.')
    } finally {
      command.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!picked) return
    if (picked.file.size < 1 || picked.file.size > SECURE_DOCUMENT_MAX_BYTES) {
      setError('فایل باید بزرگ‌تر از صفر و حداکثر ۲ مگابایت باشد.')
      return
    }
    void send(`${endpoint}?document=${item.id}&expected=${latest?.id ?? 0}`, {
      body: picked.file, headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-Key': picked.key },
    })
  }

  function review(action: 'document-accept' | 'document-correct') {
    if (!latest) return
    void send(endpoint, {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, id: item.id, documentId: latest.id, reason }),
    })
  }

  return <div className={s.document} aria-busy={busy}>
    {history.length > 0 && <ol className={s.documentHistory} aria-label="نسخه‌های مدرک">
      {history.map(version => <li key={version.id}>
        <b>نسخهٔ {version.version.toLocaleString('fa-IR')}</b>
        <span>{version.status === 'SUBMITTED' && !active ? DOCUMENT_STATUS.CLOSED : DOCUMENT_STATUS[version.status]}</span>
        {version.correction && <span>{SECURE_DOCUMENT_REASONS[version.correction]}</span>}
      </li>)}
    </ol>}
    {error && <p className={s.error} role="alert">{error}</p>}
    {!staff && active && item.status === 'OPEN' && <form className={s.form} onSubmit={upload}>
      <label><span>{latest ? 'نسخهٔ اصلاح‌شدهٔ مدرک' : 'فایل مدرک'}</span>
        <input key={latest?.id ?? 'first'} className="input" type="file" accept=".pdf,.png,.jpg,.jpeg" required disabled={disabled || busy}
          aria-describedby={labelId}
          onChange={event => {
            const file = event.target.files?.[0]
            setPicked(file ? { file, key: crypto.randomUUID() } : null)
            setError('')
          }} />
        <small id={labelId}>PDF، PNG یا JPEG، حداکثر ۲ مگابایت</small>
      </label>
      <button className="btn btn-primary" type="submit" disabled={disabled || busy || !picked}>{busy ? 'در حال ارسال…' : 'ارسال امن مدرک'}</button>
    </form>}
    {staff && active && item.status === 'ANSWERED' && latest?.status === 'SUBMITTED' && <div className={s.documentActions}>
      {!disabled && <a className="btn btn-secondary" href={`${endpoint}?request=${item.id}&document=${latest.id}`} download>دریافت فایل مدرک</a>}
      <button className="btn btn-primary" type="button" disabled={disabled || busy} onClick={() => review('document-accept')}>تأیید مدرک</button>
      {latest.version < SECURE_DOCUMENT_MAX_VERSIONS && <form className={s.form} onSubmit={event => { event.preventDefault(); review('document-correct') }}>
        <label><span>دلیل اصلاح</span><select className="input" required value={reason} disabled={disabled || busy} onChange={event => setReason(event.target.value)}>
          <option value="">انتخاب دلیل</option>
          {Object.entries(SECURE_DOCUMENT_REASONS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select></label>
        <button className="btn btn-secondary" type="submit" disabled={disabled || busy || !reason}>درخواست اصلاح مدرک</button>
      </form>}
    </div>}
  </div>
}
