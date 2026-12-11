import Link from '@/components/AppLink'
import { useState, type FormEvent } from 'react'
import { DELIVERY_ATTENTION_STAGES } from '@/modules/fulfillment/domain/store-attention'
import { FULFILMENT_LABEL, type FulfilmentStatus } from '@/modules/store/domain/store'
import type { listStoreDeliveryAttention, StoreAttentionReason } from '@/modules/fulfillment/server/store-attention'

type Attention = Awaited<ReturnType<typeof listStoreDeliveryAttention>>
const stockLabels: Record<string, string> = { HELD: 'رزروشده', CONSUMED: 'برداشت‌شده', RELEASED: 'آزادشده', EXPIRED: 'رزرو منقضی' }
const shippingLabels: Record<string, string> = { READY: 'آمادهٔ تحویل به مرسوله‌رسان', PICKED_UP: 'تحویل به مرسوله‌رسان', IN_TRANSIT: 'در مسیر', OUT_FOR_DELIVERY: 'توزیع نهایی', DELIVERED: 'تحویل‌شده', RETURNED: 'مرجوع‌شده', CANCELLED: 'لغوشده' }
const jobLabels: Record<string, string> = { PENDING: 'در صف', PROCESSING: 'در حال اجرا', FAILED: 'ناموفق', DONE: 'پایان‌یافته' }
const reasons: Record<StoreAttentionReason, [string, string]> = {
  JOB_FAILED: ['کار تحویل ناموفق است', 'Delivery job failed'],
  STOCK_RELEASED: ['رزرو موجودی آزاد یا منقضی شده', 'Stock reservation released or expired'],
  AWAITING_CARRIER: ['منتظر تحویل به مرسوله‌رسان', 'Awaiting carrier handoff'],
  CARRIER_EXCEPTION: ['مرسوله لغو یا مرجوع شده', 'Shipment canceled or returned'],
  DELIVERY_FAILED: ['تلاش تحویل ناموفق؛ زمان مراجعهٔ دوباره ثبت نشده', 'Failed delivery awaiting a new attempt'],
  PREPARATION_PENDING: ['آماده‌سازی کامل نشده', 'Preparation incomplete'],
  NO_CONFIRMED_REASON: ['علت مشخصی ثبت نشده', 'No reason confirmed'],
}
const asList = (values: Record<string, number>, labels: Record<string, string>, fa: boolean) =>
  Object.entries(values).map(([key, count]) => `${count.toLocaleString(fa ? 'fa-IR' : 'en-US')} ${fa ? labels[key] ?? key : key}`).join(' · ')

function Review({ row, fa, saved }: { row: Attention['rows'][number]; fa: boolean; saved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const outcome = new FormData(form).get('outcome')
    setBusy(true)
    setResult('')
    try {
      const response = await fetch('/api/admin/operations', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'storeAttention.review', orderId: row.orderId, stageAt: row.stageAt, outcome }) })
      if (!response.ok) throw new Error('Review failed')
      form.reset()
      setResult(fa ? 'نتیجه در تاریخچهٔ داخلی سفارش ثبت شد.' : 'Saved to the private order timeline.')
      saved()
    } catch { setResult(fa ? 'ثبت ممکن نشد. وضعیت سفارش را تازه کنید.' : 'Unable to save. Refresh the order status.') }
    finally { setBusy(false) }
  }
  return <details>
    <summary>{fa ? 'ثبت نتیجهٔ پیگیری' : 'Record follow-up'}</summary>
    <form onSubmit={event => void submit(event)}>
      <label>{fa ? 'نتیجهٔ داخلی' : 'Private outcome'}<textarea className="input" name="outcome" minLength={5} maxLength={900} required /></label>
      <button type="submit" className="btn btn-ghost" disabled={busy}>{fa ? 'ثبت' : 'Save'}</button>
      {result && <p role="status">{result}</p>}
    </form>
  </details>
}

export default function StoreDeliveryAttention({ report, fa }: { report: Attention; fa: boolean }) {
  const L = (persian: string, english: string) => fa ? persian : english
  const when = (date: Date) => new Date(date).toLocaleString(fa ? 'fa-IR' : 'en-US', { timeZone: 'Asia/Tehran' })
  const [results, setResults] = useState<Attention | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const current = results ?? report
  async function load(filters: string, page = 1) {
    if (busy) return
    setBusy(true); setError(false)
    const params = new URLSearchParams(filters)
    params.set('view', 'store-attention')
    params.set('page', String(page))
    try {
      const response = await fetch('/api/admin/operations?' + params, { cache: 'no-store' })
      if (!response.ok) throw new Error('Queue unavailable')
      setResults(await response.json())
      setQuery(filters)
    } catch { setError(true) } finally { setBusy(false) }
  }
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const filters = new URLSearchParams()
    for (const key of ['order', 'stage', 'owner']) filters.set(key, String(fields.get(key) ?? ''))
    void load(filters.toString())
  }
  return <section className="card mb-6" aria-labelledby="store-delivery-attention" aria-busy={busy}>
    <h2 className="font-bold" id="store-delivery-attention">{L('پیگیری سفارش‌های بدون تغییر اخیر', 'Store orders awaiting attention')}</h2>
    <p className="muted text-sm mb-3">{L('سفارش‌های آنلاین پرداخت‌شده با توقف بیش از ۲۴ ساعت، تلاش ناموفق یا بستهٔ برگشتی.', 'Paid online orders with a 24-hour delay, failed delivery or returned parcel.')}</p>
    <form className="sa-cols mb-3" onSubmit={apply}>
      <label className="sa-field">{L('شمارهٔ سفارش', 'Order number')}<input className="input" type="search" inputMode="numeric" name="order" maxLength={10} /></label>
      <label className="sa-field">{L('مرحلهٔ تحویل', 'Delivery stage')}<select className="input" name="stage"><option value="">{L('همهٔ مراحل', 'All stages')}</option>
        {DELIVERY_ATTENTION_STAGES.map(stage => <option value={stage} key={stage}>{fa ? FULFILMENT_LABEL[stage] : stage}</option>)}
      </select></label>
      <label className="sa-field">{L('مسئول تحویل', 'Order assignee')}<select className="input" name="owner"><option value="">{L('همهٔ مسئولان', 'All assignees')}</option>
        <option value="mine">{L('سفارش‌های من', 'My orders')}</option><option value="unassigned">{L('بدون مسئول', 'Unassigned')}</option>
      </select></label>
      <button className="btn btn-ghost" disabled={busy} type="submit">{L('اعمال فیلتر تحویل', 'Filter deliveries')}</button>
    </form>
    {error && <p role="alert">{L('دریافت صف تحویل ممکن نشد.', 'Could not load deliveries.')}</p>}
    {current.rows.length ? <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={L('شواهد تحویل سفارش', 'Delivery evidence')}>
      <table className="data"><thead><tr>{[L('سفارش', 'Order'), L('آماده‌سازی', 'Preparation'), L('موجودی', 'Inventory'), L('مرسوله', 'Shipment'), L('کار تحویل', 'Delivery job')].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{current.rows.map(row => <tr key={row.orderId}>
          <th scope="row"><Link className="sa-link" href={`/admin/store/orders/${row.orderId}`}>#{row.orderId}</Link><div className="muted text-xs">{row.item}</div><div>{L(...reasons[row.reason])}</div>
            <div className="muted text-xs">{row.assignee ? row.assignee.name || `#${row.assignee.id}` : L('بدون مسئول', 'Unassigned')}</div>
            {row.review && <details><summary>{L('آخرین نتیجهٔ خصوصی', 'Latest private outcome')}</summary><p dir="auto">{row.review.text}</p><small>{when(row.review.at)}</small></details>}
            <Review row={row} fa={fa} saved={() => void load(query, current.page)} />
          </th>
          <td>{(fa ? FULFILMENT_LABEL[row.stage as FulfilmentStatus] : row.stage) || row.stage}<div className="muted text-xs">{when(row.stageAt)}</div>{row.scheduledDate && <div>{L('موعد', 'Scheduled')} <bdi>{row.scheduledDate}</bdi></div>}</td>
          <td>{asList(row.stock, stockLabels, fa) || L('رزرو محدود ثبت نشده', 'No finite reservation recorded')}</td>
          <td>{row.shipment ? <>{(fa ? shippingLabels[row.shipment.status] : row.shipment.status) ?? row.shipment.status}<div>{asList(row.shipment.parcels, shippingLabels, fa)}</div><div className="muted text-xs">{when(row.shipment.updatedAt)}</div></> : L('بارنامه‌ای ثبت نشده', 'No shipment recorded')}</td>
          <td>{row.job ? <>{(fa ? jobLabels[row.job.status] : row.job.status) ?? row.job.status}<div className="muted text-xs">{when(row.job.updatedAt)}</div></> : L('کاری ثبت نشده', 'No job recorded')}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>{L('موردی برای پیگیری در این بخش ثبت نشده است.', 'There are no orders to show here.')}</p>}
    {(current.hasMore || current.page > 1) && <nav aria-label={L('صفحه‌های پیگیری تحویل', 'Delivery queue pages')} className="flex flex-wrap gap-2">
      <button type="button" className="btn btn-ghost" disabled={busy || current.page <= 1} onClick={() => void load(query, current.page - 1)}>{L('صفحهٔ قبل', 'Previous')}</button>
      <span>{current.page.toLocaleString(fa ? 'fa-IR' : 'en-US')}</span>
      <button type="button" className="btn btn-ghost" disabled={busy || !current.hasMore || current.page >= 1000} onClick={() => void load(query, current.page + 1)}>{L('صفحهٔ بعد', 'Next')}</button>
    </nav>}
  </section>
}
