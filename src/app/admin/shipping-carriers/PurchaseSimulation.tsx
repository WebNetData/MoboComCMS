'use client'

import { useState, type FormEvent } from 'react'
import { formatCurrency } from '@/shared/money/client'
import { DeskSelect } from '@/components/admin/DeskFilters'
import { readDestinationPoint, readSimulationQuantity } from '@/modules/shipping/domain/admin-discovery'
import styles from './PurchaseSimulation.module.css'

type Product = { id: number; name: string; variants: { id: number; name: string }[] }
type BasketLine = { key: string; product: Product; variantId: number | null; quantity: string }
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
  const [availability, setAvailability] = useState('')
  const { province, city, lat, lng } = destination
  const key = JSON.stringify([province, city, lat, lng, basket])
  const report = result?.key === key ? result.data : null
  const shown = report?.options.filter(option => !availability || option.ok === (availability === 'available')) ?? []
  const money = (value: number, currency: string) => formatCurrency(value, currency, 'fa-IR')

  async function search(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    setProducts(null); setSelected('')
    try {
      const response = await fetch(`${endpoint}?${new URLSearchParams({ q: query })}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !Array.isArray(data.products)) throw Error(data.error || 'کالاها دریافت نشدند')
      setProducts(data.products)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') }
    finally { setBusy(false) }
  }

  function addProduct() {
    const product = products?.find(item => String(item.id) === selected)
    if (!product || basket.length === 12) return
    const line = { key: crypto.randomUUID(), product, variantId: product.variants[0]?.id ?? null, quantity: '1' }
    setBasket(rows => [...rows, line])
    setSelected('')
  }

  async function simulate(event: FormEvent) {
    event.preventDefault()
    if (busy || !basket.length) return
    if (!city.trim()) { setError('شهر مقصد را وارد کنید'); return }
    const coordinates = readDestinationPoint(lat, lng)
    if (!coordinates.valid) { setError('هر دو مختصات مقصد را در محدودهٔ ایران وارد کنید'); return }
    const lines = basket.map(line => ({ productId: line.product.id, variantId: line.variantId, quantity: readSimulationQuantity(line.quantity) }))
    if (lines.some(line => line.quantity === null)) { setError('تعداد هر ردیف باید عددی صحیح بین ۱ تا ۱۰۰ باشد'); return }
    setBusy(true); setError(''); setResult(null); setAvailability('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ province, city: city.trim(), geo: coordinates.point, lines }),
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
      <label className="sa-field"><span>نام کالای فیزیکی یا شناسه</span><input className="input" value={query} maxLength={100} onChange={event => { setQuery(event.target.value); setProducts(null); setSelected('') }} disabled={busy} /></label>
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
        <label className="sa-field"><span>تعداد</span><input aria-label={`تعداد ${line.product.name}`} className="input" type="text" inputMode="numeric" maxLength={3} value={line.quantity} disabled={busy} required
          onChange={event => setBasket(rows => rows.map(item => item.key === line.key ? { ...item, quantity: event.target.value } : item))} /></label>
        <button className="btn btn-ghost" type="button" aria-label={`حذف ${line.product.name}`} disabled={busy} onClick={() => setBasket(rows => rows.filter(item => item.key !== line.key))}>حذف</button>
      </li>)}</ul>
      <div className="sa-row">
        <button className="btn btn-primary" type="submit" disabled={busy}>محاسبهٔ سبد آزمایشی</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => { setBasket([]); setResult(null); setError(''); setAvailability('') }}>پاک‌کردن سبد آزمایشی</button>
      </div>
    </form>}
    {busy && <p role="status">در حال بررسی…</p>}
    {error && <p role="alert">{error}</p>}
    {report && <div role="region" aria-label="نتیجهٔ شبیه‌سازی">
      <p role="status">جمع کالاها {money(report.subtotal, report.currency)} · وزن بسته {number.format(report.weightGrams)} گرم</p>
      {!report.enabled ? <p>روش‌های ارسال پیکربندی‌شده خاموش هستند.</p> : <>
        {!!report.options.length && <DeskSelect label="نمایش روش‌های ارسال" value={availability} onChange={setAvailability} options={[['', 'همه'], ['available', 'قابل انتخاب'], ['unavailable', 'خارج از شرایط']]} />}
        <ul className="cr-quotes">
        {shown.map(option => <li key={option.carrierId} className={option.ok ? '' : 'is-off'}>
          <strong>{option.name}</strong>
          {option.ok ? <>
            <span>{option.collect ? 'پس‌کرایه' : option.free ? 'ارسال رایگان' : 'پیش‌کرایه'} · {option.eta}</span>
            <span>هزینه در تکمیل سفارش {money(option.fee, report.currency)}</span>
            <b>جمع کالا و هزینهٔ ارسال {money(option.total, report.currency)}</b>
            {option.freeBy && <small>{option.freeBy}</small>}
          </> : <span>{option.reason}</span>}
        </li>)}
        {!shown.length && <li className="is-off">{availability ? 'روشی با این فیلتر پیدا نشد.' : 'روش ارسالی برای این مقصد فعال نیست.'}</li>}
      </ul></>}
    </div>}
  </div>
}
