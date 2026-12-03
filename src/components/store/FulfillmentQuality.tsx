'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { RATING_LABELS } from '@/components/engage/RatingMeter'
import type { FulfillmentQualityEvaluation, FulfillmentQualityLine } from '@/modules/store/domain/fulfillment-quality'
import styles from './FulfillmentQuality.module.css'

const SCORES = [1, 2, 3, 4, 5]
const fa = (value: number) => value.toLocaleString('fa-IR')

export default function FulfillmentQuality({ orderId, lines }: { orderId: number; lines: FulfillmentQualityLine[] }) {
  if (!lines.length) return null
  const pending = lines.some(line => line.rating === null)
  return <section className="sx-my-card" aria-labelledby="fulfillment-quality-title" dir="rtl">
    <h2 id="fulfillment-quality-title">ارزیابی کیفیت انجام سفارش</h2>
    <p className={styles.hint}>{pending ? 'ثبت امتیاز اختیاری و نهایی است. امتیاز را فقط شما و مدیران فروشگاه می‌بینید.' : 'امتیازها را فقط شما و مدیران فروشگاه می‌بینید.'}</p>
    <ul className={styles.lines}>
      {lines.map(line => <QualityLine key={line.lineId} orderId={orderId} line={line} />)}
    </ul>
  </section>
}

function QualityLine({ orderId, line }: { orderId: number; line: FulfillmentQualityLine }) {
  const [saved, setSaved] = useState<FulfillmentQualityEvaluation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const resultRef = useRef<HTMLParagraphElement>(null)
  const rating = saved?.rating ?? line.rating
  const titleId = `fulfillment-quality-line-${line.lineId}`

  useEffect(() => { if (saved) resultRef.current?.focus() }, [saved])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const rating = Number(new FormData(event.currentTarget).get('rating'))
    if (!SCORES.includes(rating)) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/store/orders/${orderId}/lines/${line.lineId}/fulfillment-quality`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating }),
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => null)
        throw new Error(typeof problem?.error === 'string' ? problem.error : 'امتیاز ثبت نشد. دوباره تلاش کنید.')
      }
      const body = await response.json().catch(() => null)
      if (body?.evaluation?.rating !== rating || typeof body.evaluation.recordedAt !== 'string') throw new Error('نتیجهٔ ثبت دریافت نشد. دوباره تلاش کنید.')
      setSaved(body.evaluation)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط با فروشگاه برقرار نشد.')
    } finally {
      setBusy(false)
    }
  }

  return <li className={styles.line} aria-labelledby={titleId}>
    <div className={styles.identity}>
      <h3 id={titleId}><bdi>{line.name}</bdi></h3>
      {line.variantName && <small><bdi>{line.variantName}</bdi></small>}
      {line.accountLabel && <small><bdi>{line.accountLabel}</bdi></small>}
    </div>
    {rating === null ? <form className={styles.form} onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy} className={styles.scale} aria-describedby={error ? `${titleId}-error` : undefined}>
        <legend>امتیاز شما</legend>
        <div className={styles.options}>
          {SCORES.map(score => <label key={score} className={styles.option}>
            <input type="radio" name="rating" value={score} required aria-label={`${fa(score)} از ۵، ${RATING_LABELS[score]}`} />
            <span aria-hidden="true">{fa(score)}</span>
          </label>)}
        </div>
        <div className={styles.ends} aria-hidden="true"><span>ضعیف</span><span>عالی</span></div>
      </fieldset>
      {error && <p id={`${titleId}-error`} className={styles.error} role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'در حال ثبت…' : 'ثبت امتیاز'}</button>
    </form> : <p className={styles.saved} ref={resultRef} tabIndex={saved ? -1 : undefined} role={saved ? 'status' : undefined}>
      <span>{saved ? 'امتیاز شما ثبت شد' : 'امتیاز ثبت‌شده'}</span>
      <strong>{fa(rating)} از ۵ · {RATING_LABELS[rating]}</strong>
    </p>}
  </li>
}
