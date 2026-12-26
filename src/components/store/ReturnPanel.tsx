'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import { StoreIcon } from '@/components/store/StoreIcons'
import { DEFAULT_RETURN_SETTINGS, reasonsForGoods, type ReturnEligibilityReason, type ReturnLineRestriction, type ReturnStatus } from '@/modules/store/domain/returns'
import { returnPanelCopy, returnPanelDisplayLanguage } from '@/modules/store/domain/return-panel-copy'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { Money } from '@/components/store/Storefront'
import Link from '@/components/AppLink'

type Reason = { key: string; label: string; photos: boolean }
type Line = { line: number; name: string; variantName: string; image: string; kind: string; quantity: number; returnable: number; code: boolean; off: string; offCode?: ReturnLineRestriction; unitRefund: number }
type Request = {
  refundMethod?: string; id: number; number: string; kind: 'CANCEL' | 'RETURN'; kindLabel: string; status: ReturnStatus; statusLabel: string; reason?: string; reasonLabel: string; description: string
  photos: string[]; lines: { line: number; quantity: number; name: string }[]; requested: number; refund: number; currency: string; adminNote: string; createdAt: string | Date
  resolution?: 'REFUND' | 'EXCHANGE'; inspectionStatus?: string; replacement?: { id: number; status: string } | null
}
type Info = {
  eligibility: { cancel: boolean; return: boolean; reason: string; reasonCode?: ReturnEligibilityReason; reasonDays?: number; returnUntil: string | Date | null }
  policy: string; windowDays: number; requirePhotos: boolean; autoRefundCancel: boolean
  reasons: { CANCEL: Reason[]; RETURN: Reason[] }; cancelRefund: number; currency: string; lines: Line[]; requests: Request[]
}

const TONE: Record<string, string> = { REQUESTED: 'is-warn', APPROVED: 'is-info', REFUNDED: 'is-ok', REJECTED: 'is-bad', WITHDRAWN: '' }
const formatTemplate = (text: string, key: string, value: string) => text.replace(`{${key}}`, () => value)

/** Cancel (before shipping) or return (after delivery) from the order page, with the request history. */
export default function ReturnPanel({ orderId, initial = null, base = '/dashboard/orders', locale = 'fa' }: {
  orderId: number; initial?: Info | null; base?: '/dashboard/orders' | '/miniapp/orders'; locale?: 'fa' | TranslationLocale
}) {
  const router = useRouter()
  const wordingLocale = returnPanelDisplayLanguage(locale)
  const copy = returnPanelCopy(wordingLocale)
  const language = languageTag(wordingLocale)
  const numberLanguage = locale === 'fa' ? 'fa-IR' : language
  const localized = { lang: language, dir: directionOfLanguage(language) }
  const number = (value: number) => value.toLocaleString(numberLanguage)
  const dateFormat = new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : language, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tehran' })
  const shortDate = (value: string | Date) => dateFormat.format(new Date(value))
  const [info, setInfo] = useState<Info | null>(initial)
  const [mode, setMode] = useState<'' | 'CANCEL' | 'RETURN'>('')
  const [resolution, setResolution] = useState<'REFUND' | 'EXCHANGE'>('REFUND')
  const [reason, setReason] = useState('')
  const [description, setDescription] = useState('')
  const [chosen, setChosen] = useState<Record<number, number>>({})
  const [photos, setPhotos] = useState<File[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/store/orders/${orderId}/returns`, { cache: 'no-store', signal })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.eligibility || !Array.isArray(data?.lines) || !Array.isArray(data?.requests)) throw Error(copy.loadError)
      if (!signal?.aborted) { setInfo(data); setLoadError('') }
    } catch { if (!signal?.aborted) setLoadError(copy.loadError) }
    finally { if (!signal?.aborted) setLoading(false) }
  }, [orderId, copy.loadError])
  useEffect(() => {
    if (initial) { setInfo(initial); return }
    const controller = new AbortController()
    setInfo(null)
    void load(controller.signal)
    return () => controller.abort()
  }, [initial, load])
  const [previews, setPreviews] = useState<string[]>([])
  useEffect(() => { const urls = photos.map(file => URL.createObjectURL(file)); setPreviews(urls); return () => urls.forEach(url => URL.revokeObjectURL(url)) }, [photos])

  if (!info) return <section className="sx-my-card rp" {...localized} aria-label={copy.title}>{loadError ? <><p role="alert">{loadError}</p><button type="button" className="sx-btn" disabled={loading} onClick={() => void load()}>{copy.retry}</button></> : <p role="status">{copy.loading}</p>}</section>
  const { reasonCode, reasonDays } = info.eligibility
  const eligibilityReason = locale !== 'fa' && reasonCode
    ? formatTemplate(copy.eligibility[reasonCode], 'days', reasonDays === undefined ? '' : number(reasonDays))
    : info.eligibility.reason
  const requestReason = (key: string | undefined, fallback: string) => locale !== 'fa' && key ? copy.reasons[key] || fallback : fallback
  const selectedLines = info.lines.filter(line => (chosen[line.line] || 0) > 0)
  const exchangeAvailable = mode === 'RETURN' && selectedLines.length > 0 && selectedLines.every(line => line.kind === 'PHYSICAL')
  const allowedReasons = new Set(reasonsForGoods('RETURN', { physical: selectedLines.some(line => line.kind === 'PHYSICAL' && !line.code), codes: selectedLines.some(line => line.code) }).map(item => item.key as string))
  const reasons = mode ? info.reasons[mode].filter(item => mode !== 'RETURN' || allowedReasons.has(item.key)) : []
  const selectedReason = reasons.find((item) => item.key === reason)
  const estimate = mode === 'CANCEL' ? info.cancelRefund : info.lines.reduce((sum, line) => sum + line.unitRefund * (chosen[line.line] || 0), 0)
  const needsPhotos = mode === 'RETURN' && info.requirePhotos && !!selectedReason?.photos
  const start = (kind: 'CANCEL' | 'RETURN') => {
    setMode(kind); setResolution('REFUND'); setReason(''); setDescription(''); setPhotos([]); setError(''); setDone('')
    setChosen(kind === 'RETURN' && info.lines.filter((line) => line.returnable > 0).length === 1 ? { [info.lines.find((line) => line.returnable > 0)!.line]: 1 } : {})
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!mode || busy) return
    if (!selectedReason) { setError(copy.chooseReason); return }
    if (mode === 'RETURN' && !Object.values(chosen).some((quantity) => quantity > 0)) { setError(copy.chooseItems); return }
    if (needsPhotos && !photos.length) { setError(copy.photoRequired); return }
    setBusy(true); setError('')
    const form = new FormData()
    form.set('kind', mode); form.set('reason', reason); form.set('description', description)
    if (exchangeAvailable) form.set('resolution', resolution)
    form.set('lines', JSON.stringify(Object.entries(chosen).filter(([, quantity]) => quantity > 0).map(([line, quantity]) => ({ line: Number(line), quantity }))))
    for (const file of photos) form.append('photos', file)
    const response = await fetch(`/api/store/orders/${orderId}/returns`, { method: 'POST', body: form }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(false)
    if (!response?.ok || typeof data?.number !== 'string') {
      const requestError = (() => {
        switch (data?.code) {
          case 'RETURN_DESCRIPTION_REQUIRED': return copy.otherDescriptionRequired
          case 'RETURN_PHOTO_TYPE': return copy.photoTypeError
          case 'OPEN_REQUEST': return copy.eligibility.open
          default: return response?.status === 409 ? copy.requestChanged : copy.submitError
        }
      })()
      setError(locale === 'fa' && typeof data?.error === 'string' ? data.error : requestError)
      return
    }
    setMode('')
    setDone(formatTemplate(data.status === 'REFUNDED' ? copy.cancelledMessage : copy.submittedMessage, 'number', data.number))
    await load(); router.refresh()
  }

  async function withdraw(id: number) {
    if (busy || !window.confirm(copy.withdrawConfirm)) return
    setBusy(true); setError('')
    const response = await fetch(`/api/store/returns/${id}`, { method: 'DELETE' }).catch(() => null)
    if (!response?.ok) {
      const data = await response?.json().catch(() => null)
      setError(locale === 'fa' && typeof data?.error === 'string' ? data.error : copy.withdrawError)
      setBusy(false)
      return
    }
    await load(); setBusy(false); router.refresh()
  }

  const canAct = info.eligibility.cancel || info.eligibility.return
  if (!canAct && !info.requests.length && !done) return info.eligibility.returnUntil ? <p className="rp-hint" {...localized}><StoreIcon name="clock" size={15} />{eligibilityReason}</p> : null

  return <section className="sx-my-card rp" {...localized} aria-labelledby="rp-title">
    <h2 id="rp-title"><StoreIcon name="receipt" size={17} />{copy.title}</h2>
    {loadError && <div role="alert"><p>{loadError}</p><button type="button" className="rp-link" disabled={loading || busy} onClick={() => void load()}>{copy.retryStatus}</button></div>}
    {error && <p className="rp-error" role="alert">{error}</p>}
    {done && <p className="rp-done" role="status">{done}</p>}

    {info.requests.length > 0 && <ul className="rp-requests">{info.requests.map(item => {
      const method = item.refundMethod === 'CASH' ? 'CASH' : item.refundMethod === 'CARD' ? 'CARD' : 'WALLET'
      const status = item.status === 'REFUNDED' ? copy.refundedStatuses[method] : copy.statuses[item.status] || item.statusLabel
      return <li key={item.id}>
        <div className="rp-req-head"><b>{item.kind === 'CANCEL' ? copy.cancelKind : copy.returnKind} <span className="num" dir="ltr">{item.number}</span></b><span className={`sx-state ${TONE[item.status] || ''}`}>{status}</span></div>
        <small>{shortDate(item.createdAt)} · {requestReason(item.reason, item.reasonLabel)}{item.lines.length > 0 && item.kind === 'RETURN' ? ` · ${item.lines.map(line => `${line.name} (${number(line.quantity)})`).join(copy.itemSeparator)}` : ''}</small>
        {item.status === 'REFUNDED' ? <p className="rp-refund"><StoreIcon name="check" size={14} /><Money amount={item.refund} currency={item.currency} language={numberLanguage} /> {method === 'CASH' ? copy.refundedCash : method === 'CARD' ? copy.refundedCard : copy.refundedWallet}</p>
          : item.status !== 'REJECTED' && item.status !== 'WITHDRAWN' && <p className="rp-muted">{copy.refundableAmount} <Money amount={item.requested} currency={item.currency} language={numberLanguage} /></p>}
        {item.adminNote && <p className="rp-note"><b>{copy.storeMessage}</b> <bdi>{item.adminNote}</bdi></p>}
        {item.kind === 'RETURN' && <ul aria-label={copy.milestones}>
          <li>{copy.requestFiled} · {shortDate(item.createdAt)}</li>
          {item.inspectionStatus === 'PENDING' && <li>{copy.awaitingInspection}</li>}
          {item.inspectionStatus === 'DISPOSED' && <li>{copy.inspectionComplete}</li>}
          {item.resolution === 'EXCHANGE' && <li>{item.replacement ? <Link className="sx-link" href={storeCheckoutLanguagePath(`${base}/${item.replacement.id}`, locale)}>{formatTemplate(copy.trackReplacement, 'id', number(item.replacement.id))}</Link> : copy.exchangeRequested}</li>}
        </ul>}
        {item.status === 'REQUESTED' && <button type="button" className="rp-link" disabled={busy || loading} onClick={() => void withdraw(item.id)}>{copy.withdrawRequest}</button>}
      </li>
    })}</ul>}

    {!mode && canAct && <div className="rp-actions">
      {info.eligibility.cancel && <button type="button" className="sx-btn" disabled={busy || loading} onClick={() => start('CANCEL')}>{copy.cancelOrder}</button>}
      {info.eligibility.return && <button type="button" className="sx-btn" disabled={busy || loading} onClick={() => start('RETURN')}>{copy.requestItemReturn}</button>}
      {info.eligibility.return && info.eligibility.returnUntil && <small className="rp-muted">{formatTemplate(copy.returnDeadline, 'date', shortDate(info.eligibility.returnUntil))}</small>}
    </div>}
    {!mode && !canAct && eligibilityReason && <p className="rp-muted">{eligibilityReason}</p>}

    {mode && <form className="rp-form" onSubmit={submit}>
      <fieldset disabled={busy || loading} className="rp-controls"><legend className="sr-only">{copy.requestDetails}</legend>
      <h3>{mode === 'CANCEL' ? copy.cancelOrder : copy.requestReturn}</h3>
      {mode === 'RETURN' && <fieldset className="rp-lines">
        <legend>{copy.selectItems}</legend>
        {info.lines.map((line) => {
          const value = chosen[line.line] || 0
          const disabled = line.returnable <= 0
          return <div key={line.line} className={`rp-line${value ? ' is-on' : ''}${disabled ? ' is-off' : ''}`}>
            <label><input type="checkbox" disabled={disabled} checked={value > 0} onChange={(e) => setChosen({ ...chosen, [line.line]: e.target.checked ? 1 : 0 })} />
              {line.image ? <img src={line.image} alt="" /> : <span className="rp-ph"><StoreIcon name="box" size={18} /></span>}
              <span><b dir="auto">{line.name}</b>{line.variantName && <small dir="auto">{line.variantName}</small>}{disabled ? <small>{locale !== 'fa' && line.offCode ? copy.lineOff[line.offCode] : line.off}</small> : line.code && <small>{copy.deliveredCode}</small>}</span>
            </label>
            {value > 0 && line.returnable > 1 && <span className="rp-qty" role="group" aria-label={formatTemplate(copy.quantity, 'name', line.name)}>
              <button type="button" onClick={() => setChosen({ ...chosen, [line.line]: Math.max(1, value - 1) })} aria-label={copy.decrease}>−</button>
              <b className="num">{number(value)}</b>
              <button type="button" onClick={() => setChosen({ ...chosen, [line.line]: Math.min(line.returnable, value + 1) })} aria-label={copy.increase}>+</button>
            </span>}
          </div>
        })}
      </fieldset>}

      {exchangeAvailable && <label className="rp-field"><span>{copy.resolution}</span><select className="input" value={resolution} onChange={event => setResolution(event.target.value === 'EXCHANGE' ? 'EXCHANGE' : 'REFUND')}>
        <option value="REFUND">{copy.refund}</option><option value="EXCHANGE">{copy.exchange}</option>
      </select></label>}

      <fieldset className="rp-reasons"><legend>{copy.reason}</legend>
        {reasons.map((item) => <label key={item.key} className={reason === item.key ? 'is-on' : ''}><input type="radio" name="reason" value={item.key} checked={reason === item.key} onChange={() => setReason(item.key)} />{requestReason(item.key, item.label)}</label>)}
      </fieldset>
      <label className="rp-field"><span>{copy.description} {reason === 'other' ? copy.required : copy.optional}</span><textarea className="input" rows={3} dir="auto" maxLength={1500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={mode === 'RETURN' ? copy.descriptionPlaceholder : ''} /></label>

      {mode === 'RETURN' && info.lines.some((line) => !line.code && (chosen[line.line] || 0) > 0) && <div className="rp-field"><span>{copy.photos} {needsPhotos ? copy.required : copy.optional} · {copy.photoLimit}</span>
        <div className="rp-photos">
          {previews.map((url, index) => <figure key={url}><img src={url} alt={formatTemplate(copy.photo, 'number', number(index + 1))} /><button type="button" onClick={() => setPhotos(photos.filter((_, i) => i !== index))} aria-label={formatTemplate(copy.removePhoto, 'number', number(index + 1))}>×</button></figure>)}
          {photos.length < 5 && <label className="rp-add"><StoreIcon name="plus" size={20} /><span>{copy.addPhoto}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => { const files = [...(e.target.files || [])].filter((file) => file.size <= 5 * 1024 * 1024); setPhotos([...photos, ...files].slice(0, 5)); setError(''); e.target.value = '' }} /></label>}
        </div>
      </div>}

      <div className="rp-summary">
        <span>{mode === 'CANCEL' ? (info.autoRefundCancel ? copy.cancelImmediate : copy.cancelAfterApproval) : copy.estimatedRefund}</span>
        <Money amount={estimate} currency={info.currency} language={numberLanguage} />
      </div>
      {mode === 'RETURN' && info.policy && info.lines.some((line) => !line.code && (chosen[line.line] || 0) > 0) && <p className="rp-policy" dir="auto">{info.policy === DEFAULT_RETURN_SETTINGS.policy ? copy.defaultPolicy : info.policy}</p>}
      <div className="rp-actions">
        <button type="button" className="sx-btn" onClick={() => setMode('')}>{copy.dismiss}</button>
        <button type="submit" className="sx-btn is-primary" disabled={busy}>{busy ? copy.submitting : mode === 'CANCEL' ? copy.cancelOrder : copy.submitReturn}</button>
      </div>
      </fieldset>
    </form>}
  </section>
}
