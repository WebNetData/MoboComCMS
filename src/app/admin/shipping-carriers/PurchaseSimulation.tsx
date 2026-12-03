'use client'

import { useState, type FormEvent } from 'react'
import { formatCurrency } from '@/shared/money/client'
import { latinDigits } from '@/shared/text/digits'
import styles from './PurchaseSimulation.module.css'

type Product = { id: number; name: string; variants: { id: number; name: string }[] }
type BasketLine = { key: string; product: Product; variantId: number | null; quantity: number }
type Quote = { carrierId: string; name: string } & (
  { ok: false; reason: string } |
  { ok: true; free: boolean; collect: boolean; fee: number; total: number; eta: string; freeBy?: string }
)
type Simulation = { enabled: boolean; currency: string; weightGrams: number; subtotal: number; options: Quote[] }
const endpoint = '/api/admin/shipping/simulator'
const number = new Intl.NumberFormat('fa-IR')

export default function PurchaseSimulation({ destination }: { destination: { province: string; city: string; lat: string; lng: string } }) {
  const [query, setQuery] = useState('')
  const [products, setProducts] = useState<Product[] | null>(null)
  const [selected, setSelected] = useState('')
  const [basket, setBasket] = useState<BasketLine[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ key: string; data: Simulation } | null>(null)
  const key = JSON.stringify([destination, basket])
  const report = result?.key === key ? result.data : null
  const money = (value: number, currency: string) => formatCurrency(value, currency, 'fa-IR')

  async function search(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const response = await fetch(`${endpoint}?${new URLSearchParams({ q: query })}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !Array.isArray(data.products)) throw Error(data.error || 'کالاها دریافت نشدند')
      setProducts(data.products)
      setSelected('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') }
    finally { setBusy(false) }
  }

  function addProduct() {
    const product = products?.find(item => String(item.id) === selected)
    if (!product || basket.length === 12) return
    setBasket(rows => [...rows, { key: crypto.randomUUID(), product, variantId: product.variants[0]?.id ?? null, quantity: 1 }])
    setSelected('')
  }

  async function simulate(event: FormEvent) {
    event.preventDefault()
    if (busy || !basket.length) return
    const { province, city, lat, lng } = destination
    const coordinates = lat.trim() || lng.trim()
    if (coordinates && (!lat.trim() || !lng.trim())) { setError('هر دو مختصات مقصد را وارد کنید'); return }
    setBusy(true); setError(''); setResult(null)
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ province, city, geo: coordinates ? { lat: Number(latinDigits(lat)), lng: Number(latinDigits(lng)) } : null,
          lines: basket.map(line => ({ productId: line.product.id, variantId: line.variantId, quantity: line.quantity })) }),
      })
      const data = await response.json()
      if (!response.ok || !Array.isArray(data.options)) throw Error(data.error || 'محاسبه انجام نشد')
      setResult({ key, data })
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') }
    finally { setBusy(false) }
  }

  return <div className="sa-form">
    <p className="sa-hint">قیمت عادی آنلاین، وزن کالا و تعرفهٔ ذخیره‌شده برای این مقصد محاسبه می‌شوند.</p>
    <form className="sa-row" onSubmit={search}>
      <label className="sa-field"><span>نام کالای فیزیکی</span><input className="input" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} disabled={busy} /></label>
      <button className="btn btn-ghost" type="submit" disabled={busy}>جست‌وجوی کالا</button>
    </form>
    {products && (products.length ? <div className="sa-row">
      <label className="sa-field"><span>انتخاب کالا</span><select className="select" value={selected} disabled={busy} onChange={event => setSelected(event.target.value)}>
        <option value="">انتخاب کنید</option>{products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
      </select></label>
      <button className="btn btn-secondary" type="button" disabled={busy || !selected || basket.length === 12} onClick={addProduct}>افزودن به سبد آزمایشی</button>
    </div> : <p role="status">کالای قابل محاسبه پیدا نشد.</p>)}
    {!!basket.length && <form className="sa-form" onSubmit={simulate}>
      <ul className={styles.basket}>{basket.map(line => <li key={line.key}>
        <strong>{line.product.name}</strong>
        {line.product.variants.length > 0 && <label className="sa-field"><span>طرح</span><select aria-label={`طرح ${line.product.name}`} className="select" value={line.variantId ?? ''} disabled={busy}
          onChange={event => setBasket(rows => rows.map(item => item.key === line.key ? { ...item, variantId: Number(event.target.value) } : item))}>
          {line.product.variants.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
        <label className="sa-field"><span>تعداد</span><input aria-label={`تعداد ${line.product.name}`} className="input" type="number" min={1} max={100} value={line.quantity || ''} disabled={busy} required
          onChange={event => setBasket(rows => rows.map(item => item.key === line.key ? { ...item, quantity: Number(event.target.value) } : item))} /></label>
        <button className="btn btn-ghost" type="button" aria-label={`حذف ${line.product.name}`} disabled={busy} onClick={() => setBasket(rows => rows.filter(item => item.key !== line.key))}>حذف</button>
      </li>)}</ul>
      <button className="btn btn-primary" type="submit" disabled={busy}>محاسبهٔ سبد آزمایشی</button>
    </form>}
    {busy && <p role="status">در حال بررسی…</p>}
    {error && <p role="alert">{error}</p>}
    {report && <div>
      <p role="status">جمع کالاها {money(report.subtotal, report.currency)} · وزن بسته {number.format(report.weightGrams)} گرم</p>
      {!report.enabled ? <p>روش‌های ارسال پیکربندی‌شده خاموش هستند.</p> : <ul className="cr-quotes">
        {report.options.map(option => <li key={option.carrierId} className={option.ok ? '' : 'is-off'}>
          <strong>{option.name}</strong>
          {option.ok ? <>
            <span>{option.collect ? 'پس‌کرایه' : option.free ? 'ارسال رایگان' : 'پیش‌کرایه'} · {option.eta}</span>
            <span>هزینه در تکمیل سفارش {money(option.fee, report.currency)}</span>
            <b>جمع کالا و هزینهٔ ارسال {money(option.total, report.currency)}</b>
            {option.freeBy && <small>{option.freeBy}</small>}
          </> : <span>{option.reason}</span>}
        </li>)}
        {!report.options.length && <li className="is-off">روش ارسالی برای این مقصد فعال نیست.</li>}
      </ul>}
    </div>}
  </div>
}
