'use client'

import { useEffect, useId, useMemo, useState } from 'react'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import type { CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'
import type { OrderLineDeliveryCopy } from '@/modules/store/domain/order-line-delivery-copy'
import type { CustomerLineDelivery } from '@/modules/store/server/line-delivery'
import { PurchaseTermsAndGuides } from './PurchasePromise'
import DigitalGiftSchedule from './DigitalGiftSchedule'
import styles from './OrderLineDeliveries.module.css'

export type OrderLineSummary = { accountLabel?: string; lineId: number; line: number; name: string; variantName: string; quantity: number; kind: string }
type DeliveryLanguage = 'fa' | TranslationLocale
type LocalizedDelivery = { locale: DeliveryLanguage; copy: OrderLineDeliveryCopy; termsCopy?: CheckoutCopy }
const STATUS = ['PENDING', 'PROCESSING', 'DELIVERED', 'PARTIAL', 'EXPIRED', 'RETURNED', 'UNPAID', 'UNAVAILABLE', 'CANCELLED'] as const
const MASK = '••••••••••••'

export default function OrderLineDeliveriesClient({ orderId, lines, locale, copy, termsCopy }: {
  orderId: number
  lines: OrderLineSummary[]
} & LocalizedDelivery) {
  const heading = useId()
  return <section className={styles.group} lang={languageTag(locale)} dir={directionOfLanguage(locale)}
    aria-label={locale === 'fa' ? 'وضعیت تحویل هر کالای مجازی' : undefined} aria-labelledby={locale !== 'fa' ? heading : undefined}>
    <h2 id={heading}>{copy.title}</h2>
    {lines.map(line => <LineDelivery key={line.lineId} orderId={orderId} line={line} locale={locale} copy={copy} termsCopy={termsCopy} />)}
  </section>
}

function LineDelivery({ orderId, line, locale, copy, termsCopy }: { orderId: number; line: OrderLineSummary } & LocalizedDelivery) {
  const [data, setData] = useState<CustomerLineDelivery | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState<{ key: string; failed: boolean } | null>(null)
  const [selectedVersion, setSelectedVersion] = useState<number | undefined>()
  const [versions, setVersions] = useState<CustomerLineDelivery['versions']>([])
  const [currentVersion, setCurrentVersion] = useState(0)
  const versionId = useId()
  const number = useMemo(() => new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : locale), [locale])
  const date = useMemo(() => new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran',
  }), [locale])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setData(null)
    setRevealed(false)
    setCopied(null)
    fetch(`/api/store/orders/${orderId}/lines/${line.lineId}${selectedVersion ? `?version=${selectedVersion}` : ''}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) {
          if (locale === 'fa') {
            const body: { error?: unknown } | null = await response.json().catch(() => null)
            if (typeof body?.error === 'string') throw new Error(body.error)
          }
          throw new Error(copy.loadError)
        }
        const body: { line?: CustomerLineDelivery } | null = await response.json().catch(() => null)
        if (controller.signal.aborted) return
        if (!body?.line) throw new Error(copy.loadError)
        setData(body.line)
        setVersions(body.line.versions || [])
        setCurrentVersion(body.line.currentVersion || 0)
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(locale === 'fa' && reason instanceof Error ? reason.message : copy.loadError)
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [orderId, line.lineId, attempt, selectedVersion, locale, copy.loadError])

  async function copyValue(value: string, key: string) {
    try { await navigator.clipboard.writeText(value) }
    catch { setCopied({ key, failed: true }); return }
    const feedback = { key, failed: false }
    setCopied(feedback)
    window.setTimeout(() => setCopied(current => current === feedback ? null : current), 1500)
  }

  const statusKey = data && STATUS.find(key => key === data.status)
  const status = statusKey ? copy[statusKey] : loading ? copy.loading : copy.UNAVAILABLE
  const isCopied = (key: string) => copied?.key === key && !copied.failed
  const summary = copy.lineCount.replace('{line}', number.format(line.line)).replace('{quantity}', number.format(line.quantity))
  const account = data?.accountLabel || line.accountLabel
  const supportPath = `/dashboard/orders/${orderId}`
  const supportLink = locale !== 'fa' && data?.supportHref === supportPath + '#order-conversation'
    ? `${supportPath}?locale=${locale}#order-conversation`
    : data?.supportHref
  return <article className={styles.line} aria-busy={loading}>
    <header className={styles.head}>
      <div>
        <h3 dir="auto">{line.name}</h3>
        {account && <small dir="auto">{account}</small>}
        {line.variantName && <small dir="auto">{line.variantName}</small>}
        <small>{summary}</small>
      </div>
      <span className={`${styles.state} ${data?.status === 'DELIVERED' ? styles.done : ''}`}>{status}</span>
    </header>
    {data?.alternative && <p>{copy.alternative} <b><bdi>{data.alternative.title}</bdi></b></p>}
    {error && <div className={styles.feedback} role="alert">
      <span>{error}</span>
      <button type="button" onClick={() => { setLoading(true); setError(null); setAttempt(value => value + 1) }}>{copy.retry}</button>
    </div>}
    <button type="button" className={styles.refresh} disabled={loading} onClick={() => {
      setSelectedVersion(undefined)
      setAttempt(value => value + 1)
    }}>{copy.refresh}</button>
    {versions.length > 1 && <section className={styles.versions} aria-label={copy.versions}>
      <label htmlFor={versionId}>{locale === 'fa' ? 'نسخهٔ تحویل' : copy.versions}</label>
      <select id={versionId} value={selectedVersion ?? currentVersion} disabled={loading} onChange={event => {
        const version = Number(event.target.value)
        setRevealed(false)
        setData(null)
        setLoading(true)
        setSelectedVersion(version === currentVersion ? undefined : version)
      }}>{versions.map(version => <option key={version.version} value={version.version}>
        {copy.version.replace('{number}', number.format(version.version))} · {copy.versionReasons[version.reason] || copy.correction}{version.current ? ' · ' + copy.current : ''}
      </option>)}</select>
      {selectedVersion && selectedVersion !== currentVersion && <p>{copy.previousVersion}</p>}
      {data?.deliveredAt && <time dateTime={data.deliveredAt}>{date.format(new Date(data.deliveredAt))}</time>}
    </section>}
    {data?.expiresAt && <p className={styles.expiry}>{copy.expires}: <time dateTime={data.expiresAt}>{date.format(new Date(data.expiresAt))}</time></p>}
    {data && ['DELIVERED', 'PARTIAL'].includes(data.status) && data.canAccess && <>
      <button type="button" className={styles.reveal} aria-expanded={revealed} onClick={() => { setCopied(null); setRevealed(value => !value) }}>
        {revealed ? copy.hide : copy.reveal}
      </button>
      {revealed && <div className={styles.details}>
        {!!data.codes.length && <ul className={styles.rows} aria-label={copy.codes}>{data.codes.map((code, index) => <li key={code}>
          <b>{copy.code.replace('{number}', number.format(index + 1))}</b><code dir="ltr">{code}</code>
          <button type="button" onClick={() => void copyValue(code, `code-${index}`)}>{isCopied(`code-${index}`) ? copy.copied : copy.copy}</button>
        </li>)}</ul>}
        {!!data.details?.items.length && <ul className={styles.rows} aria-label={copy.details}>{data.details.items.map((item, index) =>
          <DeliveryValue key={`${item.label}:${item.value}:${index}`} label={item.label} value={item.value} secret={item.secret} copy={copy}
            onCopy={(value) => void copyValue(value, `item-${index}`)} copied={isCopied(`item-${index}`)} />
        )}</ul>}
        {!!data.details?.note && <p className={styles.note} dir="auto">{data.details.note}</p>}
        {!!data.files.length && <ul className={styles.files} aria-label={copy.files}>{data.files.map(file => <li key={file.id}>
          <span><bdi>{file.label}</bdi><small dir="ltr">{file.filename}</small></span>
          {file.href.startsWith('/api/store/') ? <a href={file.href} download>{copy.download}</a> : <span>{copy.missingLink}</span>}
        </li>)}</ul>}
        {!data.codes.length && !data.details?.items.length && !data.details?.note && !data.files.length && <p>{copy.empty}</p>}
      </div>}
    </>}
    {data?.canGift && !selectedVersion && <DigitalGiftSchedule orderId={orderId} lineId={line.lineId} locale={locale} />}
    {data?.canAccess && <PurchaseTermsAndGuides info={data.purchaseInfo} purchasedPlan={line.variantName} isFa={locale === 'fa'} copy={termsCopy} />}
    {data?.status === 'EXPIRED' && <p className={styles.feedback}>{copy.expiredHelp}</p>}
    {data?.status === 'PARTIAL' && <p className={styles.feedback}>{copy.partialHelp}</p>}
    {data && ['EXPIRED', 'PARTIAL', 'UNAVAILABLE', 'RETURNED'].includes(data.status) && supportLink?.startsWith('/dashboard/orders/') && <a className={styles.support} href={supportLink}>{copy.support}</a>}
    {copied && <span className={styles.sr} role="status">{copied.failed ? copy.copyError : copy.copied}</span>}
    {!data && loading && <p aria-live="polite">{copy.loading}</p>}
  </article>
}

function DeliveryValue({ label, value, secret, onCopy, copied, copy }: {
  label: string
  value: string
  secret: boolean
  onCopy: (value: string) => void
  copied: boolean
  copy: OrderLineDeliveryCopy
}) {
  const [shown, setShown] = useState(!secret)
  return <li>
    <b dir="auto">{label}</b><code dir="ltr">{shown ? value : MASK}</code>
    <span className={styles.actions}>
      {secret && <button type="button" aria-pressed={shown} onClick={() => setShown(current => !current)}>{shown ? copy.hideValue : copy.showValue}</button>}
      <button type="button" onClick={() => shown && onCopy(value)} disabled={!shown}>{copied ? copy.copied : copy.copy}</button>
    </span>
  </li>
}
