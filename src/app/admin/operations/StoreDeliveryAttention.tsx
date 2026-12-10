import Link from '@/components/AppLink'
import { useState, type FormEvent } from 'react'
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
  PREPARATION_PENDING: ['آماده‌سازی کامل نشده', 'Preparation incomplete'],
  NO_CONFIRMED_REASON: ['علت مشخصی ثبت نشده', 'No reason confirmed'],
}
const asList = (values: Record<string, number>, labels: Record<string, string>, fa: boolean) =>
  Object.entries(values).map(([key, count]) => `${count.toLocaleString(fa ? 'fa-IR' : 'en-US')} ${fa ? labels[key] ?? key : key}`).join(' · ')

function Review({ row, fa }: { row: Attention['rows'][number]; fa: boolean }) {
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
  return <section className="card mb-6" aria-labelledby="store-delivery-attention">
    <h2 className="font-bold" id="store-delivery-attention">{L('پیگیری سفارش‌های بدون تغییر اخیر', 'Store orders awaiting attention')}</h2>
    <p className="muted text-sm mb-3">{L('سفارش‌های آنلاین پرداخت‌شده که وضعیت تحویلشان ۲۴ ساعت به‌روزرسانی نشده است.', 'Paid online orders with no delivery update for 24 hours.')}</p>
    {report.rows.length ? <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={L('شواهد تحویل سفارش', 'Delivery evidence')}>
      <table className="data"><thead><tr>{[L('سفارش', 'Order'), L('آماده‌سازی', 'Preparation'), L('موجودی', 'Inventory'), L('مرسوله', 'Shipment'), L('کار تحویل', 'Delivery job')].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{report.rows.map(row => <tr key={row.orderId}>
          <th scope="row"><Link className="sa-link" href={`/admin/store/orders/${row.orderId}`}>#{row.orderId}</Link><div className="muted text-xs">{row.item}</div><div>{L(...reasons[row.reason])}</div><Review row={row} fa={fa} /></th>
          <td>{(fa ? FULFILMENT_LABEL[row.stage as FulfilmentStatus] : row.stage) || row.stage}<div className="muted text-xs">{when(row.stageAt)}</div>{row.scheduledDate && <div>{L('موعد', 'Scheduled')} <bdi>{row.scheduledDate}</bdi></div>}</td>
          <td>{asList(row.stock, stockLabels, fa) || L('رزرو محدود ثبت نشده', 'No finite reservation recorded')}</td>
          <td>{row.shipment ? <>{(fa ? shippingLabels[row.shipment.status] : row.shipment.status) ?? row.shipment.status}<div>{asList(row.shipment.parcels, shippingLabels, fa)}</div><div className="muted text-xs">{when(row.shipment.updatedAt)}</div></> : L('بارنامه‌ای ثبت نشده', 'No shipment recorded')}</td>
          <td>{row.job ? <>{(fa ? jobLabels[row.job.status] : row.job.status) ?? row.job.status}<div className="muted text-xs">{when(row.job.updatedAt)}</div></> : L('کاری ثبت نشده', 'No job recorded')}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>{L('موردی برای پیگیری در این بخش ثبت نشده است.', 'There are no orders to show here.')}</p>}
    {report.hasMore && <small>{L('۵۰ مورد با قدیمی‌ترین به‌روزرسانی نمایش داده شده‌اند.', 'Showing the 50 oldest updates.')}</small>}
  </section>
}
