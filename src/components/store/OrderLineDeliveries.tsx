'use client'

import { useEffect, useId, useState } from 'react'
import type { CustomerLineDelivery } from '@/modules/store/server/line-delivery'
import styles from './OrderLineDeliveries.module.css'
import { PurchaseTermsAndGuides } from './PurchasePromise'
import DigitalGiftSchedule from './DigitalGiftSchedule'

type LineSummary = { accountLabel?: string; lineId: number; line: number; name: string; variantName: string; quantity: number; kind: string }
type Response = { line: CustomerLineDelivery }
const STATUS: Record<string, string> = { PENDING: 'در انتظار تحویل', PROCESSING: 'در حال آماده‌سازی', DELIVERED: 'تحویل شده', PARTIAL: 'بخشی تحویل شده', EXPIRED: 'اعتبار پایان یافته', RETURNED: 'برگشت‌خورده', UNPAID: 'در انتظار پرداخت', UNAVAILABLE: 'در دسترس نیست' }
const MASK = '••••••••••••'
const EXPIRY_DATE = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export default function OrderLineDeliveries({ orderId, lines }: { orderId: number; lines: LineSummary[] }) {
  return <section className={styles.group} aria-label="وضعیت تحویل هر کالای مجازی">
    <h2>وضعیت تحویل هر کالا</h2>
    {lines.map(line => <LineDelivery key={line.lineId} orderId={orderId} line={line} />)}
  </section>
}

function LineDelivery({ orderId, line }: { orderId: number; line: LineSummary }) {
  const [data, setData] = useState<CustomerLineDelivery | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState('')
  const [selectedVersion, setSelectedVersion] = useState<number | undefined>()
  const [versions, setVersions] = useState<CustomerLineDelivery['versions']>([])
  const [currentVersion, setCurrentVersion] = useState(0)
  const versionId = useId()

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError(''); setData(null); setRevealed(false); setCopied('')
    fetch(`/api/store/orders/${orderId}/lines/${line.lineId}${selectedVersion ? `?version=${selectedVersion}` : ''}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error || 'جزئیات تحویل بارگذاری نشد') }
        const body = await response.json().catch(() => null)
        if (controller.signal.aborted) return
        if (!body?.line) throw new Error('جزئیات تحویل بارگذاری نشد')
        setData(body.line as CustomerLineDelivery)
        setVersions(body.line.versions || []); setCurrentVersion(body.line.currentVersion || 0)
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [orderId, line.lineId, attempt, selectedVersion])

  async function copy(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setCopied(label); window.setTimeout(() => setCopied(''), 1500) }
    catch { setCopied('کپی در دسترس نیست') }
  }

  const status = data ? (STATUS[data.status] || data.statusLabel) : loading ? 'در حال دریافت وضعیت' : error ? 'وضعیت دریافت نشد' : 'نامشخص'
  return <article className={styles.line} aria-busy={loading}>
    <header className={styles.head}><div><h3>{line.name}</h3>{(data?.accountLabel || line.accountLabel) && <small>{data?.accountLabel || line.accountLabel}</small>}{line.variantName && <small>{line.variantName}</small>}<small>ردیف {line.line} · تعداد {line.quantity}</small></div><span className={`${styles.state} ${data?.status === 'DELIVERED' ? styles.done : ''}`}>{status}</span></header>
    {data?.alternative && <p>جایگزین انتخاب‌شده <b>{data.alternative.title}</b></p>}
    {error && <div className={styles.feedback} role="alert"><span>{error}</span><button type="button" onClick={() => { setData(null); setLoading(true); setError(''); setAttempt(value => value + 1) }}>تلاش دوباره</button></div>}
    <button type="button" className={styles.refresh} disabled={loading} onClick={() => { setSelectedVersion(undefined); setAttempt(value => value + 1) }}>تازه‌سازی تحویل</button>
    {versions.length > 1 && <section className={styles.versions} aria-label="سابقهٔ نسخه‌های تحویل"><label htmlFor={versionId}>نسخهٔ تحویل</label><select id={versionId} value={selectedVersion ?? currentVersion} disabled={loading} onChange={event => { const version = Number(event.target.value); setRevealed(false); setData(null); setLoading(true); setSelectedVersion(version === currentVersion ? undefined : version) }}>{versions.map(version => <option key={version.version} value={version.version}>نسخهٔ {version.version.toLocaleString('fa-IR')} · {version.reason}{version.current ? ' · فعلی' : ''}</option>)}</select>{selectedVersion && selectedVersion !== currentVersion ? <p>در حال مشاهدهٔ نسخهٔ پیشین هستید. برای استفاده، نسخهٔ فعلی را انتخاب کنید.</p> : <p>نسخهٔ فعلی نمایش داده می‌شود؛ سابقهٔ نسخه‌های پیشین محفوظ است.</p>}{data?.deliveredAt && <time dateTime={data.deliveredAt}>{EXPIRY_DATE.format(new Date(data.deliveredAt))}</time>}</section>}
    {data?.expiresAt && <p className={styles.expiry}>اعتبار تا: <time dir="ltr" dateTime={data.expiresAt}>{EXPIRY_DATE.format(new Date(data.expiresAt))}</time></p>}
    {data && ['DELIVERED', 'PARTIAL'].includes(data.status) && data.canAccess && <>
      <button type="button" className={styles.reveal} aria-expanded={revealed} onClick={() => setRevealed(value => !value)}>{revealed ? 'پنهان‌کردن جزئیات' : 'نمایش جزئیات تحویل'}</button>
      {revealed && <div className={styles.details}>
        {!!data.codes.length && <ul className={styles.rows} aria-label="کدهای تحویل‌شده">{data.codes.map((code, index) => <li key={code}><b>کد {index + 1}</b><code dir="ltr">{revealed ? code : MASK}</code><button type="button" onClick={() => revealed && void copy(code, `code-${index}`)} disabled={!revealed}>{copied === `code-${index}` ? 'کپی شد' : 'کپی'}</button></li>)}</ul>}
        {!!data.details?.items.length && <ul className={styles.rows} aria-label="اطلاعات تحویل">{data.details.items.map((item, index) => <DeliveryValue key={`${item.label}:${item.value}:${index}`} label={item.label} value={item.value} secret={item.secret} onCopy={(value) => void copy(value, item.label)} copied={copied === item.label} />)}</ul>}
        {!!data.details?.note && <p className={styles.note}>{data.details.note}</p>}
        {!!data.files.length && <ul className={styles.files} aria-label="فایل‌های تحویل‌شده">{data.files.map(file => <li key={file.id}><span><bdi>{file.label}</bdi><small dir="ltr">{file.filename}</small></span>{file.href.startsWith('/api/store/') ? <a href={file.href} download>دریافت فایل</a> : <span>پیوند در دسترس نیست</span>}</li>)}</ul>}
        {!data.codes.length && !data.details?.items.length && !data.details?.note && !data.files.length && <p>جزئیات تحویل برای این کالا ثبت نشده است.</p>}
      </div>}
    </>}
    {data?.canGift && !selectedVersion && <DigitalGiftSchedule orderId={orderId} lineId={line.lineId} />}
    {data?.canAccess && <PurchaseTermsAndGuides info={data.purchaseInfo} purchasedPlan={line.variantName} />}
    {data?.status === 'EXPIRED' && <p className={styles.feedback}>مدت اعتبار این تحویل پایان یافته است. برای راهنمایی با پشتیبانی همین سفارش تماس بگیرید.</p>}
    {data?.status === 'PARTIAL' && <p className={styles.feedback}>بخشی از تعداد سفارش تحویل شده است؛ وضعیت باقی‌مانده را از پشتیبانی پیگیری کنید.</p>}
    {data && ['EXPIRED', 'PARTIAL', 'UNAVAILABLE', 'RETURNED'].includes(data.status) && data.supportHref.startsWith('/dashboard/orders/') && <a className={styles.support} href={data.supportHref}>پیگیری این کالا از پشتیبانی سفارش</a>}
    {copied && <span className={styles.sr} role="status">{copied}</span>}
    {!data && loading && <p aria-live="polite">در حال دریافت وضعیت تحویل…</p>}
  </article>
}

function DeliveryValue({ label, value, secret, onCopy, copied }: { label: string; value: string; secret: boolean; onCopy: (value: string) => void; copied: boolean }) {
  const [shown, setShown] = useState(!secret)
  return <li><b>{label}</b><code dir="ltr">{shown ? value : MASK}</code><span className={styles.actions}>{secret && <button type="button" aria-pressed={shown} onClick={() => setShown(current => !current)}>{shown ? 'پنهان' : 'نمایش'}</button>}<button type="button" onClick={() => shown && onCopy(value)} disabled={!shown}>{copied ? 'کپی شد' : 'کپی'}</button></span></li>
}
