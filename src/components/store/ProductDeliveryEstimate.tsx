'use client'

import { useId, useState, type FormEvent } from 'react'
import { PROVINCES } from '@/modules/shipping/domain/shipping'
import { formatAmount } from '@/shared/money/format'
import type { estimateProductDelivery } from '@/modules/shipping/server/product-estimate'
import styles from './ProductDeliveryEstimate.module.css'

type Estimate = Awaited<ReturnType<typeof estimateProductDelivery>>

export default function ProductDeliveryEstimate({ productId, variantId }: { productId: number; variantId: number | null }) {
  const fieldId = useId()
  const [province, setProvince] = useState('')
  const [city, setCity] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [estimate, setEstimate] = useState<Estimate | null>(null)

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setEstimate(null)
    setError('')
    const query = new URLSearchParams({ product: String(productId), province, city: city.trim() })
    if (variantId !== null) query.set('variant', String(variantId))
    try {
      const response = await fetch(`/api/shipping/product-estimate?${query}`, { cache: 'no-store' })
      const result = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(result?.options)) {
        setError(result?.error || 'برآورد ارسال در دسترس نیست.')
        return
      }
      setEstimate(result)
    } catch {
      setError('برآورد ارسال در دسترس نیست.')
    } finally { setBusy(false) }
  }

  function clear() { setError(''); setEstimate(null) }

  return <details className={styles.estimate}>
    <summary>برآورد زمان و هزینهٔ ارسال</summary>
    <form onSubmit={check}>
      <div>
        <label htmlFor={`${fieldId}-province`}>استان</label>
        <select id={`${fieldId}-province`} required disabled={busy} value={province} onChange={event => { setProvince(event.target.value); clear() }}>
          <option value="">انتخاب استان</option>
          {PROVINCES.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${fieldId}-city`}>شهر</label>
        <input id={`${fieldId}-city`} required disabled={busy} value={city} maxLength={60} onChange={event => { setCity(event.target.value); clear() }} />
      </div>
      <button className="sx-btn" type="submit" disabled={busy || !province || !city.trim()}>{busy ? 'در حال بررسی…' : 'محاسبهٔ ارسال'}</button>
    </form>
    <div aria-live="polite">
      {error && <p>{error}</p>}
      {estimate && (!estimate.options.length
        ? <p>برای برآورد دقیق، نشانی کامل را در سبد خرید انتخاب کنید.</p>
        : <><p>برآورد برای یک عدد با تعرفهٔ عادی است. مبلغ نهایی به نشانی و سبد خرید بستگی دارد.</p>
          {estimate.preorder && <p>بازهٔ حمل پس از آماده‌شدن پیش‌سفارش محاسبه می‌شود.</p>}
          <ul>{estimate.options.map(option => <li key={option.id}>
            <b>{option.name}</b>
            <span>{option.scheduled ? 'بازهٔ دقیق با انتخاب نشانی' : option.eta ? `زمان حمل: ${option.eta}` : 'زمان حمل در زمان انتخاب روش ارسال مشخص می‌شود'}</span>
            {option.collect ? <span>کرایهٔ حمل هنگام تحویل{option.fee > 0 && ` · هزینهٔ خدمات هنگام خرید: ${formatAmount(option.fee, estimate.currency)}`}</span>
              : <span>{option.fee > 0 ? formatAmount(option.fee, estimate.currency) : 'ارسال رایگان'}</span>}
          </li>)}</ul></>)}
    </div>
  </details>
}
