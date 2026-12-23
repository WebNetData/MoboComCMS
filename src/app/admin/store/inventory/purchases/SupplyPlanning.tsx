'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useJson } from '../../shared'
import type { planStockPurchases } from '@/modules/catalog/server/supply-planning'

const fa = (value: string | number) => BigInt(value).toLocaleString('fa-IR')

export default function SupplyPlanning() {
  const [open, setOpen] = useState(false)
  const disclosure = useRef<HTMLDetailsElement>(null)
  useEffect(() => { if (disclosure.current?.open) setOpen(true) }, [])
  const [lead, setLead] = useState(14)
  const report = useJson<Awaited<ReturnType<typeof planStockPurchases>>>(open ? `/api/admin/store/purchases?view=supply&leadDays=${lead}` : null)
  return <details ref={disclosure} className="sa-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="sa-sub-title">پیشنهاد تأمین موجودی</summary>
    <p className="sa-hint">پیشنهاد هر طرح از فروش ۳۰ روز گذشته، درخواست‌های موجودی و ورودیِ محل‌های فعال فروش آنلاین تا موعد تأمین محاسبه می‌شود.</p>
    <p className="sa-hint">زمان تقریبی اتمام، بر پایهٔ سرعت فروش ۳۰ روز گذشته و بدون احتساب ورودی تازه است.</p>
    <form className="sa-cols" onSubmit={event => { event.preventDefault(); setLead(Number(new FormData(event.currentTarget).get('lead'))) }}>
      <label className="sa-field">زمان تأمین (روز)<input className="input" type="number" name="lead" min={1} max={90} required defaultValue={lead} /></label>
      <button className="btn btn-ghost" type="submit">محاسبه</button>
    </form>
    {report.error && <p role="alert">{report.error}</p>}
    {report.loading && <p role="status">در حال محاسبهٔ نیاز تأمین…</p>}
    {report.data && !report.data.rows.length && <p role="status">در این بازه کمبودی برای تأمین پیدا نشد.</p>}
    {!!report.data?.rows.length && <div className="sa-table-wrap" role="region" aria-label="پیشنهاد خرید هر طرح" tabIndex={0}><table className="sa-table">
      <thead><tr>{['کالا و طرح', 'موجودی', 'فروش ۳۰ روز', 'منتظر موجودی', 'کل در راه / آنلاین تا موعد', 'زمان تقریبی اتمام', 'پیشنهاد خرید'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
      <tbody>{report.data.rows.map(row => <tr key={`${row.productId}:${row.variantId}`}>
        <th scope="row">{row.name}{row.variant && ` · ${row.variant}`}</th><td>{fa(row.stock)}</td><td>{fa(row.sold)}</td><td>{fa(row.waiting)}</td><td>{fa(row.incoming)} / {fa(row.expected)}</td>
        <td>{row.stock === 0 ? 'ناموجود' : row.stockDays === null ? 'فروش ثبت نشده' : row.stockDays === '0' ? 'کمتر از یک روز' : `${fa(row.stockDays)} روز`}
          {row.runsOutBeforeSupply && <div className="sa-hint">احتمال اتمام پیش از تأمین</div>}</td>
        <td>{row.suggested === '0' ? '۰ عدد' : <Link className="sa-link" href={`/admin/store/inventory/purchases?product=${row.productId}${row.variantId ? `&variant=${row.variantId}` : ''}&quantity=${row.suggested}#st-purchase-create`}>{fa(row.suggested)} عدد</Link>}</td>
      </tr>)}</tbody>
    </table></div>}
    {report.data?.hasMore && <small className="sa-hint">۵۰ قلم با بیشترین کمبود نمایش داده شد.</small>}
  </details>
}
