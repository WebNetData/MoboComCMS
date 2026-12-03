'use client'

import { useEffect, useRef, useState } from 'react'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import { PAUSE_DECLINE_REASONS, PAUSE_REQUEST_REASONS, type OrderPauseRequestsView, type PauseRequestView } from '@/modules/store/domain/pause-requests'
import styles from './OrderPauseRequests.module.css'

type Command = { action: 'REQUEST'; workVersion: number; reason: keyof typeof PAUSE_REQUEST_REASONS; until: string; requestKey: string }
  | { action: 'CANCEL'; id: number; version: number }
  | { action: 'ACCEPT'; id: number; version: number; workVersion: number }
  | { action: 'REJECT'; id: number; version: number; reason: keyof typeof PAUSE_DECLINE_REASONS }
const labels: Record<PauseRequestView['status'], string> = { REQUESTED: 'در انتظار تصمیم کارشناس', ACCEPTED: 'پذیرفته شده', REJECTED: 'پذیرفته نشد', CANCELLED: 'لغو شده', EXPIRED: 'مهلت تصمیم پایان یافته', OBSOLETE: 'دیگر قابل اجرا نیست' }
const formatter = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const showDate = (value: string) => { const date = new Date(value); return Number.isFinite(date.getTime()) ? formatter.format(date) : 'زمان نامشخص' }

export default function OrderPauseRequests({ orderId, role, revision = 0, onChanged }: { orderId: number; role: 'customer' | 'staff'; revision?: number; onChanged?: () => void }) {
  const endpoint = role === 'customer' ? `/api/store/orders/${orderId}/pause-requests` : `/api/admin/store/orders/${orderId}/pause-requests`
  const [data, setData] = useState<OrderPauseRequestsView | null>(null)
  const [readFailed, setReadFailed] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [refresh, setRefresh] = useState(0)
  const [reason, setReason] = useState<keyof typeof PAUSE_REQUEST_REASONS>('CUSTOMER_UNAVAILABLE')
  const [decline, setDecline] = useState<keyof typeof PAUSE_DECLINE_REASONS>('CANNOT_INTERRUPT')
  const [until, setUntil] = useState(''), [pending, setPending] = useState(false)
  const attempt = useRef<Command | null>(null), mounted = useRef(false), writing = useRef(false), writeController = useRef<AbortController | null>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; writeController.current?.abort() } }, [])
  useEffect(() => { setData(null); setPending(false); setBusy(false); setError(''); setNotice(''); attempt.current = null; writing.current = false; return () => { writeController.current?.abort(); writeController.current = null } }, [endpoint])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setReadFailed(false); setUnavailable(false)
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json().catch(() => null)
      if (response.status === 404) { if (!controller.signal.aborted) { setUnavailable(true); setData(null) } return }
      if (!response.ok || body?.version !== 1 || !Array.isArray(body?.requests)) throw Error(body?.error || 'درخواست‌های توقف دریافت نشد')
      if (!controller.signal.aborted) setData(body)
    }).catch(reason => { if (!controller.signal.aborted) { setReadFailed(true); setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') } }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [endpoint, refresh, revision])
  async function send(command: Command) {
    if (writing.current) return
    writing.current = true; attempt.current = command; setBusy(true); setError(''); setNotice('')
    const controller = new AbortController(); writeController.current = controller
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command), signal: controller.signal })
      const body = await response.json().catch(() => null)
      if (!mounted.current || controller.signal.aborted) return
      if (!response.ok) {
        if (response.status < 500 && response.status !== 429) { attempt.current = null; setPending(false); setRefresh(value => value + 1); setError(body?.error || 'درخواست انجام نشد؛ وضعیت را دوباره بررسی کنید') }
        else { setPending(true); setError('نتیجهٔ درخواست مشخص نیست؛ همان درخواست را دوباره بررسی کنید') }
        return
      }
      if (body?.version !== 1 || !Array.isArray(body?.requests)) { setPending(true); setError('نتیجهٔ درخواست مشخص نیست؛ همان درخواست را دوباره بررسی کنید'); return }
      attempt.current = null; setPending(false); setData(body); setUntil(''); setNotice(command.action === 'ACCEPT' ? 'درخواست پذیرفته شد و کار متوقف شد.' : command.action === 'REJECT' ? 'نپذیرفتن درخواست ثبت شد.' : command.action === 'CANCEL' ? 'درخواست لغو شد.' : 'درخواست برای بررسی کارشناس ثبت شد.'); setRefresh(value => value + 1); onChanged?.()
    } catch { if (mounted.current && !controller.signal.aborted) { setPending(true); setError('ارتباط قطع شد و نتیجه مشخص نیست؛ همان درخواست را دوباره بررسی کنید') } }
    finally { if (writeController.current === controller) { writing.current = false; writeController.current = null; if (mounted.current && !controller.signal.aborted) setBusy(false) } }
  }
  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!data?.canRequest || !data.work || busy || pending) return
    const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(until) ? new Date(`${until}:00+03:30`) : new Date(NaN)
    const distance = instant.getTime() - Date.now()
    if (!Number.isFinite(distance) || distance < 5 * 60_000 || distance > 7 * 86_400_000) { setError('زمان پیشنهادی باید بین ۵ دقیقه تا ۷ روز آینده به وقت تهران باشد'); return }
    void send({ action: 'REQUEST', workVersion: data.work.version, reason, until: instant.toISOString(), requestKey: crypto.randomUUID() })
  }
  if (unavailable) return null
  if (!data && !error) return loading ? <p className={styles.loading} role="status">در حال دریافت درخواست‌های توقف…</p> : null
  if (data && !data.requests.length && !data.canRequest && !error && !pending) return null
  const live = data?.requests.filter(row => row.status === 'REQUESTED' || row.status === 'OBSOLETE') || []
  const history = data?.requests.filter(row => row.status !== 'REQUESTED' && row.status !== 'OBSOLETE') || []
  const locked = busy || pending || loading || readFailed
  const row = (item: PauseRequestView) => <li key={item.id}>
    <strong>{labels[item.status] || 'وضعیت نامشخص'}</strong>
    <p>{PAUSE_REQUEST_REASONS[item.reason] || 'دلیل ثبت‌شده'}</p>
    <p>زمان پیشنهادی پیگیری: <time dateTime={item.until}>{showDate(item.until)}</time> · به وقت تهران</p>
    {item.status === 'REQUESTED' && <p className={styles.hint}>مهلت تصمیم: <time dateTime={item.expiresAt}>{showDate(item.expiresAt)}</time></p>}
    {item.decisionReason && <p>{PAUSE_DECLINE_REASONS[item.decisionReason] || 'دلیل ثبت‌شده'}</p>}
    {item.status === 'ACCEPTED' && <p className={styles.hint}>{data?.work?.status === 'HELD' && data.work.version === item.appliedWorkVersion ? 'این پذیرش با توقف فعلی کار مطابقت دارد.' : 'این پذیرش در سابقه ثبت شده و توقف فعلی کار را نشان نمی‌دهد.'}</p>}
    {(item.status === 'REQUESTED' || item.status === 'OBSOLETE') && Date.parse(item.expiresAt) > Math.max(Date.now(), Date.parse(data?.asOf || '') || 0) && <div className={styles.actions}>
      {role === 'customer' && <button type="button" disabled={locked} onClick={() => void send({ action: 'CANCEL', id: item.id, version: item.version })}>لغو درخواست</button>}
      {role === 'staff' && data?.canDecide && <>{item.status === 'REQUESTED' && <button type="button" disabled={locked || !data.canAccept || !data.work} onClick={() => data.work && void send({ action: 'ACCEPT', id: item.id, version: item.version, workVersion: data.work.version })}>پذیرش و توقف کار</button>}<label>دلیل نپذیرفتن<select value={decline} disabled={locked} onChange={event => setDecline(event.target.value as keyof typeof PAUSE_DECLINE_REASONS)}>{Object.entries(PAUSE_DECLINE_REASONS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label><button type="button" disabled={locked} onClick={() => void send({ action: 'REJECT', id: item.id, version: item.version, reason: decline })}>نپذیرفتن درخواست</button></>}
    </div>}
  </li>
  return <section id="order-pause-requests" className={styles.panel} dir="rtl" aria-label="درخواست توقف کار" aria-busy={loading || busy}>
    <header><div><h2>درخواست توقف کار</h2><p>درخواست به‌تنهایی کار را متوقف نمی‌کند؛ تصمیم با کارشناس مسئول است.</p></div><button type="button" disabled={busy || loading} onClick={() => { setError(''); setRefresh(value => value + 1) }}>تازه‌سازی</button></header>
    {data?.work?.status === 'HELD' && <p className={styles.current}>کار اکنون متوقف است{data.work.holdUntil && <>؛ پیگیری تا <time dateTime={data.work.holdUntil}>{showDate(data.work.holdUntil)}</time> به وقت تهران</>}. ادامهٔ کار را کارشناس مدیریت می‌کند.</p>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {pending && <div className={styles.pending}><p>نتیجهٔ ثبت قبلی نامشخص است. بررسی دوباره با همان اطلاعات انجام می‌شود.</p><button type="button" disabled={busy} onClick={() => attempt.current && void send(attempt.current)}>بررسی دوبارهٔ همان درخواست</button></div>}
    {loading && <p role="status">در حال دریافت وضعیت…</p>}
    {live.length > 0 && <ul>{live.map(row)}</ul>}
    {role === 'customer' && data?.canRequest && <form onSubmit={submit} className={styles.form}><label>دلیل درخواست<select value={reason} disabled={locked} onChange={event => setReason(event.target.value as keyof typeof PAUSE_REQUEST_REASONS)}>{Object.entries(PAUSE_REQUEST_REASONS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label><label>زمان پیشنهادی پیگیری به وقت تهران<JalaliDateInput withTime required aria-label="زمان پیشنهادی پیگیری به وقت تهران" value={until} onChange={setUntil} disabled={locked} /></label><p className={styles.hint}>زمانی بین ۵ دقیقه تا ۷ روز آینده انتخاب کنید. رمز، کد ورود و اطلاعات محرمانه را ارسال نکنید.</p><button type="submit" disabled={locked || !until}>ثبت درخواست توقف</button></form>}
    {history.length > 0 && <details><summary>سوابق درخواست‌ها ({history.length.toLocaleString('fa-IR')})</summary><ul tabIndex={0} aria-label="سوابق درخواست‌های توقف">{history.map(row)}</ul></details>}
  </section>
}
