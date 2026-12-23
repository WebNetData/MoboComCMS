'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import { useJson } from '../shared'
import type { orderContributionReport } from '@/modules/store/server/order-contribution'
import OrderOverheadForm from './OrderOverheadForm'

const money = (value: string | null, currency: string) => value === null ? 'نامشخص' : formatMoney(BigInt(value), currency, 'fa-IR')
const COLUMNS = ['gross', 'discount', 'refund', 'goods', 'shipping', 'fee', 'tax', 'contribution', 'overhead', 'marginAfterOverhead'] as const

export default function OrderContribution({ days }: { days: number }) {
  const [open, setOpen] = useState(false)
  const disclosure = useRef<HTMLDetailsElement>(null)
  useEffect(() => { if (disclosure.current?.open) setOpen(true) }, [])
  const [filter, setFilter] = useState({ orderId: 0, page: 1 })
  const [editing, setEditing] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const query = new URLSearchParams({ report: 'order-contribution', days: String(days), order: String(filter.orderId), page: String(filter.page) })
  const report = useJson<Awaited<ReturnType<typeof orderContributionReport>>>(open ? `/api/admin/store/counter?${query}` : null)
  const order = editing === null ? null : report.data?.rows.find(row => row.orderId === editing)
  return <details ref={disclosure} className="sa-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="sa-sub-title">حاشیهٔ مالی هر سفارش</summary>
    <p className="sa-hint">سود پس از هزینه‌های جانبی زمانی محاسبه می‌شود که حاشیه و هزینه‌های جانبی هر دو مشخص باشند.</p>
    <form className="sa-cols" onSubmit={event => { event.preventDefault(); setEditing(null); setSaved(false); setFilter({ orderId: Number(new FormData(event.currentTarget).get('order')), page: 1 }) }}>
      <label className="sa-field">شمارهٔ سفارش<input className="input" type="number" min={1} max={2147483647} name="order" /></label>
      <button type="submit" className="btn btn-ghost">جست‌وجو</button>
    </form>
    {report.error && <p role="alert">{report.error}</p>}
    {report.loading && <p role="status">در حال دریافت حاشیهٔ سفارش‌ها…</p>}
    {report.data && !report.data.rows.length && <p role="status">سفارش تسویه‌شده‌ای برای این فیلتر پیدا نشد.</p>}
    {!!report.data?.rows.length && <div className="sa-table-wrap" role="region" aria-label="هزینه و مبلغ هر سفارش" tabIndex={0}><table className="sa-table">
      <thead><tr>{['سفارش', 'مبلغ فاکتور', 'تخفیف', 'بازپرداخت', 'بهای کالا', 'ارسال', 'کارمزد', 'مالیات', 'حاشیه پیش از هزینهٔ جانبی', 'هزینهٔ جانبی', 'سود پس از هزینهٔ جانبی', 'ثبت هزینه'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
      <tbody>{report.data.rows.map(row => <tr key={row.orderId}><th scope="row"><Link className="sa-link" href={`/admin/store/orders/${row.orderId}`}>#{row.orderId.toLocaleString('fa-IR')}</Link></th>
        {COLUMNS.map(key => <td key={key}>{money(row[key], row.currency)}</td>)}
        <td><button type="button" className="btn btn-ghost" aria-label={`ثبت هزینهٔ سفارش ${row.orderId}`}
          onClick={() => { setSaved(false); setEditing(row.orderId) }}>{row.overheadVersion ? 'اصلاح هزینه' : 'ثبت هزینه'}</button></td>
      </tr>)}</tbody>
    </table></div>}
    {saved && <p role="status">هزینه‌های جانبی ثبت شدند.</p>}
    {order && <OrderOverheadForm key={`${order.orderId}:${order.overheadVersion}`} order={order}
      close={() => setEditing(null)} onSaved={() => { setEditing(null); setSaved(true); void report.reload() }} />}
    <nav aria-label="صفحه‌بندی حاشیهٔ سفارش">
      <button type="button" className="btn btn-ghost" disabled={report.loading || filter.page <= 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>قبلی</button>
      <button type="button" className="btn btn-ghost" disabled={report.loading || !report.data?.hasMore || filter.page >= 1000} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>بعدی</button>
    </nav>
  </details>
}
