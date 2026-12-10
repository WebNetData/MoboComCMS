'use client'

import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import { quotationDeskStatuses } from '@/modules/store/domain/quotation-desk'
import { Notice, faDate } from '../shared'
import type { listQuotations } from '@/modules/store/server/quotations'

export type QuotationList = Awaited<ReturnType<typeof listQuotations>>
export type QuotationRow = QuotationList['quotations'][number]
const invoiceNames: Record<string, string> = { PAID: 'پرداخت‌شده', UNPAID: 'در انتظار پرداخت', DRAFT: 'پیش‌نویس', VOID: 'باطل', REFUNDED: 'بازپرداخت‌شده' }

export default function QuotationDesk({ data, busy, error, apply, reload, navigate, cancel }: {
  data: QuotationList | null; busy: boolean; error: string; apply: (filters: URLSearchParams) => void; reload: () => void
  navigate: (page: number) => void; cancel: (row: QuotationRow) => void
}) {
  const page = data?.page ?? 1
  return <section className="sa-card" aria-labelledby="quotation-desk">
    <header className="sa-card-head"><h2 id="quotation-desk">صف پیش‌فاکتورها</h2>
      <button className="btn btn-ghost" type="button" disabled={busy} onClick={reload}>به‌روزرسانی</button>
    </header>
    <form className="sa-cols mb-3" onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const params = new URLSearchParams({ q: String(values.get('q') ?? ''), status: String(values.get('status') ?? '') })
      if (values.has('expiry')) params.set('expiry', 'soon')
      apply(params)
    }}>
      <label className="sa-field">عنوان یا شناسهٔ پیش‌فاکتور<input className="input" type="search" name="q" maxLength={100} /></label>
      <label className="sa-field">وضعیت پیش‌فاکتور<select className="input" name="status"><option value="">همه</option>
        {Object.entries(quotationDeskStatuses).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      <label><input type="checkbox" name="expiry" /> انقضا در ۴۸ ساعت آینده</label>
      <button type="submit" className="btn btn-ghost" disabled={busy}>اعمال فیلتر پیش‌فاکتور</button>
    </form>
    {error && <Notice tone="error">{error}</Notice>}
    {busy && !data && <p role="status">در حال دریافت…</p>}
    {data && (data.quotations.length ? <div className="sa-table-wrap" role="region" aria-label="نتایج پیش‌فاکتور" tabIndex={0}><table className="sa-table">
      <thead><tr>{['پیش‌فاکتور و مشتری', 'مبلغ پس از تخفیف', 'مهلت و وضعیت', 'فاکتور متصل', 'اقدام'].map(title => <th scope="col" key={title}>{title}</th>)}</tr></thead>
      <tbody>{data.quotations.map(row => {
        const status = row.effectiveStatus ?? row.status
        const open = status === 'OPEN' && !row.orderId
        return <tr key={row.id}><th scope="row">
          {open ? <Link href={row.href}>{row.title}</Link> : row.title} <bdi>#{row.id}</bdi>
          <p>{row.customer.name} · {row.customer.phone}</p>
        </th><td>{formatMoney(BigInt(row.subtotalMinor) - BigInt(row.discountMinor), row.currency, 'fa-IR')}</td>
          <td>{faDate(row.expiresAt, true)} · {quotationDeskStatuses[status as keyof typeof quotationDeskStatuses] ?? status}</td>
          <td>{row.invoiceStatus ? <>{invoiceNames[row.invoiceStatus] ?? row.invoiceStatus}{row.invoiceNumber && <> · <bdi>{row.invoiceNumber}</bdi></>}</>
            : row.orderId ? 'فاکتور ثبت نشده' : '—'}</td>
          <td>{row.orderId ? <Link href={`/admin/store/orders/${row.orderId}`}>سفارش متصل</Link> : open && <>
            <Link href={row.counterHref}>فروش حضوری از پیشنهاد</Link><button className="btn btn-ghost" type="button" disabled={busy} onClick={() => cancel(row)}>لغو پیشنهاد</button>
          </>}</td>
        </tr>
      })}</tbody>
    </table></div> : <p>پیش‌فاکتوری مطابق فیلترها پیدا نشد.</p>)}
    {(page > 1 || data?.hasMore) && <nav aria-label="صفحه‌های پیش‌فاکتور" className="flex flex-wrap gap-2">
      <button type="button" className="btn btn-ghost" disabled={busy || page <= 1} onClick={() => navigate(page - 1)}>صفحهٔ قبل</button>
      <span>{page.toLocaleString('fa-IR')}</span>
      <button type="button" className="btn btn-ghost" disabled={busy || !data?.hasMore || page >= 1000} onClick={() => navigate(page + 1)}>صفحهٔ بعد</button>
    </nav>}
  </section>
}
