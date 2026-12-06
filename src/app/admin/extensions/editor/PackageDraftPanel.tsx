import { useEffect, useRef, useState } from 'react'
import Icon from '@/components/site/Icon'
import styles from './PackageDraftPanel.module.css'

type PrivateDraft = { content: string; baseToken: string; version: string; updatedAt: string; stale: boolean }
type Notice = { text: string; error?: boolean; reload?: boolean } | null

const time = {
  fa: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }),
  en: new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }),
}

export default function PackageDraftPanel({ id, path, content, baseToken, dirty, disabled, fa, onStored, onRecover }: {
  id: string
  path: string
  content: string
  baseToken: string
  dirty: boolean
  disabled: boolean
  fa: boolean
  onStored: (version: string | null) => void
  onRecover: (content: string, version: string, trigger: HTMLButtonElement) => void
}) {
  const [stored, setStored] = useState<PrivateDraft | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState<Notice>(null)
  const pending = useRef<AbortController | null>(null)
  const endpoint = `/api/admin/packages/${id}/draft`
  const query = `file=${encodeURIComponent(path)}`
  const label = (english: string, persian: string) => fa ? persian : english

  useEffect(() => {
    const request = new AbortController()
    async function read() {
      try {
        const response = await fetch(`${endpoint}?${query}`, { cache: 'no-store', signal: request.signal })
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (!request.signal.aborted) setStored(data.draft)
      } catch {
        if (!request.signal.aborted) setNotice({ text: fa ? 'خواندن پیش‌نویس خصوصی ناموفق بود.' : 'Could not load the private draft.', error: true, reload: true })
      } finally {
        if (!request.signal.aborted) setLoading(false)
      }
    }
    void read()
    return () => { request.abort(); pending.current?.abort() }
  }, [endpoint, fa, query, refresh])

  async function mutate(remove: boolean) {
    if (remove && (!stored || !window.confirm(label('Discard this saved draft?', 'پیش‌نویس ذخیره‌شده حذف شود؟')))) return
    const request = new AbortController()
    pending.current = request
    setSaving(true)
    setNotice(null)
    const fallback = label('The draft action failed.', 'عملیات پیش‌نویس انجام نشد.')
    try {
      const response = remove
        ? await fetch(`${endpoint}?${query}&version=${stored?.version}`, { method: 'DELETE', signal: request.signal })
        : await fetch(endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: path, content, baseToken, expectedDraft: stored?.version ?? null }), signal: request.signal })
      if (!response.ok) {
        const error = await response.json().catch(() => null)
        if (response.status === 409 && !request.signal.aborted) {
          setNotice({ text: error?.error || fallback, error: true, reload: true })
          return
        }
        throw new Error(error?.error || fallback)
      }
      const data = await response.json()
      if (request.signal.aborted) return
      setStored(data.draft ?? null)
      onStored(data.draft?.version ?? null)
      setNotice({ text: remove ? label('Draft discarded.', 'پیش‌نویس پاک شد.') : label('Private draft saved.', 'پیش‌نویس خصوصی ذخیره شد.') })
    } catch (error) {
      if (!request.signal.aborted) setNotice({ text: error instanceof Error ? error.message : fallback, error: true })
    } finally {
      if (!request.signal.aborted) setSaving(false)
    }
  }

  if (!dirty && !stored && !notice) return null
  const blocked = disabled || loading || saving
  return <section className={styles.panel} aria-label={label('Private file draft', 'پیش‌نویس خصوصی فایل')} aria-busy={loading || saving}>
    <div className={styles.head}>
      <Icon name="file" size={17} />
      <span>{label('Private draft', 'پیش‌نویس خصوصی')}</span>
      {stored && <time dateTime={stored.updatedAt}>{time[fa ? 'fa' : 'en'].format(new Date(stored.updatedAt))}</time>}
    </div>
    {stored?.stale && <p className={styles.notice}>{label('Review this draft against the current file before saving it.', 'نسخهٔ فعلی فایل تغییر کرده است. پیش‌نویس را پیش از ذخیره با آن مقایسه کنید.')}</p>}
    {notice && <p className={styles.notice} data-error={notice.error || undefined} role="status">{notice.text}</p>}
    <div className={styles.actions}>
      <button type="button" className="btn btn-ghost btn-sm" disabled={blocked || !dirty || !!notice?.reload || stored?.content === content && stored.baseToken === baseToken} onClick={() => void mutate(false)}>
        {stored ? label('Update private draft', 'به‌روزرسانی پیش‌نویس') : label('Save private draft', 'ذخیرهٔ پیش‌نویس خصوصی')}
      </button>
      {stored && <>
        <button type="button" className="btn btn-ghost btn-sm" disabled={blocked || !!notice?.reload} onClick={event => onRecover(stored.content, stored.version, event.currentTarget)}>{label('Open and compare draft', 'باز کردن و مقایسهٔ پیش‌نویس')}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={blocked || !!notice?.reload} onClick={() => void mutate(true)}>{label('Discard draft', 'پاک کردن پیش‌نویس')}</button>
      </>}
      {notice?.reload && <button type="button" className="btn btn-ghost btn-sm" disabled={blocked} onClick={() => { setNotice(null); setLoading(true); setRefresh(value => value + 1) }}>{label('Refresh draft status', 'تازه‌سازی وضعیت پیش‌نویس')}</button>}
    </div>
  </section>
}
