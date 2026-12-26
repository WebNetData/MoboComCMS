'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { formatCurrency } from '@/shared/money/client'
import { iranianUnit } from '@/shared/money/format'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { reorderCopy, reorderTemplate, type ReorderIssue } from '@/modules/store/domain/reorder-copy'
import { directionOfLanguage } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import './order-operations.css'

type ReorderLine = {
  sourceLineId: number; productId: number; variantId: number | null; slug: string; name: string; variantName: string
  quantity: number; currency: string; currentUnitPrice: number | null; priceChanged: boolean; availableQuantity: number; eligible: boolean
  needsReview: boolean; issue: string; issueCode: ReorderIssue | null; productUrl: string
}
type Preview = { orderId: number; currency: string; lines: ReorderLine[] }
type AddResult = { added: number[]; skipped: { sourceLineId: number; reason: string; reasonCode: ReorderIssue; availableQuantity?: number }[]; cart: { count: number } }

/** Customer-owned order preview; adding always goes through the live canonical cart. */
export function ReorderPanel({ orderId, locale = 'fa' }: { orderId: number; locale?: 'fa' | TranslationLocale }) {
  const { copy, language } = reorderCopy(locale)
  const numberLanguage = language === 'fa' ? 'fa-IR' : language
  const number = (value: number) => value.toLocaleString(numberLanguage)
  function currentPrice(value: number | null, currency: string) {
    if (value === null) return copy.priceUnavailable
    // Match the cart: other publication languages use the unambiguous ISO-style display code.
    if (language !== 'fa' && language !== 'en' && iranianUnit(currency, numberLanguage)) {
      return `${number(Math.round(value))} ${currency === 'TMN' ? 'IRT' : currency}`
    }
    return formatCurrency(value, currency, numberLanguage)
  }
  const [preview, setPreview] = useState<Preview | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [result, setResult] = useState<AddResult | null>(null)
  const [error, setError] = useState<{ kind: 'loadError' | 'unknownResult'; original?: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const submitted = useRef(false)

  const loadEpoch = useRef(0)
  const loadPreview = useCallback(async () => {
    const epoch = ++loadEpoch.current
    setLoading(true); setError(null); setResult(null); submitted.current = false
    try {
      const response = await fetch(`/api/store/orders/${orderId}/reorder`, { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (epoch !== loadEpoch.current) return
      if (!response.ok || !Array.isArray(data?.lines)) {
        setError({ kind: 'loadError', original: typeof data?.error === 'string' ? data.error : undefined })
        return
      }
      const next = data as Preview
      setPreview(next)
      setSelected(next.lines.filter(line => line.eligible).map(line => line.sourceLineId))
    } catch { if (epoch === loadEpoch.current) setError({ kind: 'loadError' }) }
    finally { if (epoch === loadEpoch.current) setLoading(false) }
  }, [orderId])

  useEffect(() => { void loadPreview(); return () => { loadEpoch.current++ } }, [loadPreview])

  function toggle(id: number) {
    setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }

  async function addSelected() {
    if (saving || submitted.current || !selected.length) return
    submitted.current = true
    setSaving(true); setError(null)
    try {
      const response = await fetch(`/api/store/orders/${orderId}/reorder`, {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceLineIds: selected }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(data?.added)) {
        setError({ kind: 'unknownResult', original: typeof data?.error === 'string' ? data.error : undefined })
        return
      }
      setResult(data as AddResult)
      window.dispatchEvent(new CustomEvent('mc:cart', { detail: { count: Number(data?.cart?.count) || 0 } }))
    } catch { setError({ kind: 'unknownResult' }) }
    finally { setSaving(false) }
  }

  const message = error && (language === 'fa' && error.original ? error.original : copy[error.kind])
  return <section className="sx-my-card sx-reorder" aria-labelledby={`reorder-title-${orderId}`} lang={language} dir={directionOfLanguage(language)}>
    <div className="sx-panel-head">
      <div><h2 id={`reorder-title-${orderId}`}>{copy.title}</h2><p>{copy.intro}</p></div>
      {!loading && <button type="button" className="sx-btn" onClick={() => void loadPreview()} disabled={saving}>{copy.refresh}</button>}
    </div>
    {loading ? <p role="status">{copy.loading}</p> : message && !preview ? <div role="alert" className="sx-alert is-error">{message}</div> : null}
    {preview && <>
      <ul className="sx-reorder-lines">
        {preview.lines.map(line => <li key={`${line.sourceLineId}-${line.productId}`} className="sx-reorder-line">
          <div className="sx-reorder-choice">
            <input id={`reorder-${orderId}-${line.sourceLineId}`} type="checkbox" checked={selected.includes(line.sourceLineId)} disabled={!line.eligible || saving || !!result} onChange={() => toggle(line.sourceLineId)} />
            <label htmlFor={`reorder-${orderId}-${line.sourceLineId}`}>
              <span className="sx-reorder-name"><bdi>{line.name}</bdi>{line.variantName && <> · <bdi>{line.variantName}</bdi></>}</span>
              <span className="sx-reorder-meta">{reorderTemplate(copy.line, { count: number(line.quantity), price: currentPrice(line.currentUnitPrice, line.currency) })}</span>
              {line.priceChanged && <small>{copy.priceChanged}</small>}
            </label>
          </div>
          {line.issue ? <div className="sx-reorder-issue"><span>{line.issueCode ? reorderTemplate(copy[line.issueCode], { count: number(line.availableQuantity) }) : language === 'fa' ? line.issue : copy.noLongerEligible}</span><Link href={storeCheckoutLanguagePath(line.productUrl, locale)}>{copy.viewProduct}</Link></div>
            : line.availableQuantity < line.quantity ? <div className="sx-reorder-issue">{reorderTemplate(copy.stock, { count: number(line.availableQuantity) })}</div> : null}
        </li>)}
      </ul>
      {!preview.lines.length && <p>{copy.empty}</p>}
      {message && preview && <p role="alert" className="sx-alert is-error">{message}</p>}
      {result ? <div role="status" className="sx-reorder-result">
        <p>{result.added.length ? reorderTemplate(copy.added, { count: number(result.added.length) }) : copy.nothingAdded}</p>
        {result.skipped.map(item => <p key={item.sourceLineId}>{reorderTemplate(copy.skipped, {
          line: number(item.sourceLineId),
          reason: language === 'fa' ? item.reason : reorderTemplate(copy[item.reasonCode] ?? copy.addFailed, { count: number(item.availableQuantity ?? 0) }),
        })}</p>)}
        <Link className="sx-btn is-primary" href={storeCheckoutLanguagePath('/cart', locale)}>{copy.review}</Link>
      </div> : <button type="button" className="sx-btn is-primary" onClick={() => void addSelected()} disabled={saving || !selected.length}>
        {saving ? copy.adding : reorderTemplate(copy.add, { count: number(selected.length) })}
      </button>}
    </>}
  </section>
}
