'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import type { OrderInputAmendments as Data } from '@/modules/store/server/input-amendments'
import { INPUT_AMENDMENT_REASONS } from '@/modules/store/domain/input-amendments'
import { inputAmendmentCopy } from '@/modules/store/domain/input-amendment-copy'
import { directionOfLanguage } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import styles from './OrderInputAmendments.module.css'

export default function OrderInputAmendments({ orderId, staff = false, onChanged, locale = 'fa' }: {
  orderId: number; staff?: boolean; onChanged?: () => void; locale?: 'fa' | TranslationLocale
}) {
  const copy = inputAmendmentCopy(locale)
  const languageAttrs = { lang: locale, dir: directionOfLanguage(locale) }
  const date = useMemo(() => new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran',
  }), [locale])
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<'requestedNotice' | 'decidedNotice' | ''>('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [lineId, setLineId] = useState<number | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('TYPO')
  const request = useRef<{ fingerprint: string; key: string } | null>(null)
  const inFlight = useRef(false)
  const prefix = useId(), router = useRouter()
  const url = `/api/${staff ? 'admin/store' : 'store'}/orders/${orderId}/input-amendments`
  useEffect(() => {
    const controller = new AbortController()
    fetch(url, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      const body = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (!response.ok || !Array.isArray(body?.lines) || !Array.isArray(body?.requests)) {
        setError(locale === 'fa' && typeof body?.error === 'string' ? body.error : copy.readFailed)
        return
      }
      setData(body); setError('')
    }).catch(() => { if (!controller.signal.aborted) setError(copy.connectionFailed) })
    return () => controller.abort()
  }, [url, refresh, locale, copy.readFailed, copy.connectionFailed])
  async function write(body: Record<string, unknown>) {
    if (inFlight.current) return
    inFlight.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json().catch(() => null)
      if (!response.ok || !Number.isSafeInteger(result?.id)) {
        setError(locale === 'fa' && typeof result?.error === 'string' ? result.error : copy.writeUncertain)
        return
      }
      request.current = null; setLineId(null); setValues({}); setNotice(body.action === 'REQUEST' ? 'requestedNotice' : 'decidedNotice')
      setRefresh(value => value + 1); router.refresh(); onChanged?.()
    } catch { setError(copy.connectionFailed) }
    finally { inFlight.current = false; setBusy(false) }
  }
  const line = data?.lines.find(item => item.lineId === lineId)
  function propose(event: React.FormEvent) {
    event.preventDefault()
    if (!line) return
    const changes = Object.fromEntries(line.fields.filter(field => (values[field.key] || '').trim() !== field.value).map(field => [field.key, values[field.key] || '']))
    if (!Object.keys(changes).length) { setError(copy.sameInput); return }
    const payload = { action: 'REQUEST', lineId: line.lineId, inputVersion: line.inputVersion, reason, changes }, fingerprint = JSON.stringify(payload)
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() }
    void write({ ...payload, requestKey: request.current!.key })
  }
  if (!data && !error) return <section id="order-input-amendments" className={styles.panel} aria-busy="true" {...languageAttrs}><h2>{copy.title}</h2><p role="status">{copy.loading}</p></section>
  if (data && !data.lines.some(line => line.fields.length) && !data.requests.length) return null
  return <section id="order-input-amendments" className={styles.panel} aria-labelledby={`${prefix}-heading`} {...languageAttrs}>
    <header><h2 id={`${prefix}-heading`}>{copy.title}</h2><p>{staff ? copy.staffIntro : copy.customerIntro}</p></header>
    {error && <div role="alert" className={styles.feedback}>{error}<button type="button" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{copy.refresh}</button></div>}
    {notice && <p role="status" className={styles.feedback}>{copy[notice]}</p>}
    {data && !data.beforeStart && <p className={styles.hint}>{copy.closed}</p>}
    {!staff && data && <>
      <p className={styles.hint}>{copy.rules}</p>
      <ul className={styles.list}>{data.lines.filter(item => item.fields.length > 0).map(item => <li key={item.lineId} className={styles.row}>
        <strong><bdi lang="">{item.name}</bdi></strong>
        <button type="button" disabled={busy || !item.canRequest} onClick={() => {
          setLineId(item.lineId); setValues(Object.fromEntries(item.fields.map(field => [field.key, field.value])))
          setReason('TYPO'); setError(''); setNotice(''); request.current = null
        }}>{copy.request}</button>
      </li>)}</ul>
      {line && <form className={styles.form} onSubmit={propose}>
        <h3><bdi lang="">{line.name}</bdi></h3>
        {line.fields.map(field => <label key={field.key}>
          <bdi lang="">{field.label}</bdi>
          {field.kind === 'textarea'
            ? <textarea dir="auto" maxLength={2000} rows={3} value={values[field.key] || ''} disabled={busy} onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} />
            : <input type={field.kind === 'email' ? 'email' : field.kind === 'url' ? 'url' : 'text'} autoComplete="off" dir={field.kind === 'text' ? 'auto' : 'ltr'} maxLength={500} required={!!field.value.trim()} value={values[field.key] || ''} disabled={busy} onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} />}
        </label>)}
        <label><span>{copy.reason}</span><select value={reason} onChange={event => setReason(event.target.value)} disabled={busy}>
          {(Object.keys(INPUT_AMENDMENT_REASONS) as (keyof typeof INPUT_AMENDMENT_REASONS)[]).map(key => <option key={key} value={key}>{copy[key]}</option>)}
        </select></label>
        <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy || !line.canRequest}>{busy ? copy.saving : copy.submit}</button><button type="button" disabled={busy} onClick={() => setLineId(null)}>{copy.cancel}</button></div>
      </form>}
    </>}
    {!!data?.requests.length && <ul className={styles.list}>{data.requests.map(item => <li key={item.id} className={styles.history}>
      <header><div><h3><bdi>{data.lines.find(line => line.lineId === item.lineId)?.name || copy.orderItem}</bdi></h3><time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></div><b className={styles.badge}>{Object.hasOwn(copy, item.status) ? copy[item.status as keyof typeof copy] : item.status}</b></header>
      <p>{Object.hasOwn(INPUT_AMENDMENT_REASONS, item.reason) ? copy[item.reason as keyof typeof INPUT_AMENDMENT_REASONS] : copy.otherReason}</p>
      {item.proposed.length > 0 && <dl className={styles.diff}>{item.proposed.filter(field => field.value !== item.original.find(old => old.key === field.key)?.value).map(field => <div key={field.key}>
        <dt><bdi lang="">{field.label}</bdi></dt><dd><span>{copy.previous} <bdi>{item.original.find(old => old.key === field.key)?.value || copy.empty}</bdi></span><strong>{copy.proposed} <bdi>{field.value || copy.empty}</bdi></strong></dd></div>)}</dl>}
      {item.status === 'REQUESTED' && <p className={styles.hint}>{copy.expires.replace('{date}', date.format(new Date(item.expiresAt)))}</p>}
      {item.status === 'ACCEPTED' && <p className={styles.hint}>{copy.applied}</p>}
      <div className={styles.actions}>{item.canDecide && <><button type="button" className={styles.primary} disabled={busy} onClick={() => void write({ action: 'ACCEPT', id: item.id, version: item.version })}>{copy.accept}</button><button type="button" disabled={busy} onClick={() => void write({ action: 'REJECT', id: item.id, version: item.version })}>{copy.reject}</button></>}{item.canCancel && <button type="button" disabled={busy} onClick={() => void write({ action: 'CANCEL', id: item.id, version: item.version })}>{copy.withdraw}</button>}</div>
    </li>)}</ul>}
  </section>
}
