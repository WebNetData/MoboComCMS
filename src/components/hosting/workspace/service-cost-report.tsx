'use client'

import { useEffect, useId, useState } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { day, fa } from '@/app/dashboard/services/shared'
import { checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'
import { serviceCostPeriods, type ServiceCostCategory, type ServiceCostPeriod, type ServiceCostReport } from '@/modules/hosting/domain/service-costs'
import { formatMoney, minorToDecimal } from '@/shared/money'
import styles from './service-cost-report.module.css'

const periods: Record<ServiceCostPeriod, string> = { all: 'تمام دوره', 30: '۳۰ روز اخیر', 90: '۹۰ روز اخیر' }
const categories: Record<ServiceCostCategory, string> = {
  PURCHASE: 'خرید سرویس', RENEWAL: 'تمدید', TRAFFIC: 'ترافیک اضافه', UPGRADE: 'ارتقا', ADD_ON: 'افزودنی',
}
const statuses: Record<string, string> = {
  PAID: 'پرداخت‌شده', UNPAID: 'در انتظار پرداخت', REFUNDED: 'بازپرداخت‌شده',
  VOID: 'باطل‌شده', DRAFT: 'پیش‌نویس', EXPIRED: 'پایان مهلت پرداخت',
}

function money(minor: string, currency: string) {
  if (['IRT', 'TMN', 'IRR'].includes(currency)) return formatMoney(minor, currency, 'fa-IR')
  const [whole, fraction] = minorToDecimal(minor, currency).split('.')
  const digits = fraction?.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
  return `${BigInt(whole).toLocaleString('fa-IR')}${digits ? '٫' + digits : ''} ${currency}`
}

function ReportAmounts({ totals }: { totals: ServiceCostReport['totals'] }) {
  return <ul className={styles.totals} aria-label="جمع هزینه‌ها به تفکیک ارز">
    {totals.map(total => <li key={total.currency}>
      <h3>هزینهٔ ثبت‌شده <bdi>{money(total.costMinor, total.currency)}</bdi></h3>
      {totals.length > 1 && <small><bdi>{total.currency}</bdi></small>}
      <dl className={styles.amounts}>
        <div><dt>فاکتورهای پرداخت‌شده پس از بازپرداخت</dt><dd><bdi>{money(total.paidInvoiceMinor, total.currency)}</bdi></dd></div>
        {total.billedHours > 0 && <div><dt>کارکرد ساعتی ({fa(total.billedHours)} ساعت)</dt><dd><bdi>{money(total.usageMinor, total.currency)}</bdi></dd></div>}
        {total.refundedMinor !== '0' && <div><dt>بازپرداخت ثبت‌شده</dt><dd><bdi>{money(total.refundedMinor, total.currency)}</bdi></dd></div>}
        {total.dueMinor !== '0' && <div><dt>ماندهٔ قابل پرداخت</dt><dd><bdi>{money(total.dueMinor, total.currency)}</bdi></dd></div>}
      </dl>
    </li>)}
  </ul>
}

function ReportInvoices({ data, surface }: { data: ServiceCostReport; surface: CheckoutSurface }) {
  return <ol className={styles.invoices} aria-label="فاکتورهای این سرویس">
    {data.invoices.map(invoice => <li key={invoice.number}>
      <div className={styles.invoiceTitle}>
        <strong>{categories[invoice.category]}</strong>
        <Link href={checkoutPath('/invoice/' + encodeURIComponent(invoice.number), surface)}>
          فاکتور <bdi>{invoice.number}</bdi>
        </Link>
      </div>
      <div className={styles.invoiceMeta}>
        <span>{statuses[invoice.status] ?? 'وضعیت نامشخص'}</span>
        <time dateTime={invoice.issuedAt}>{day.format(new Date(invoice.issuedAt))}</time>
      </div>
      <dl className={styles.amounts}>
        <div><dt>مبلغ فاکتور</dt><dd><bdi>{money(invoice.billedMinor, invoice.currency)}</bdi></dd></div>
        {invoice.returnedMinor !== '0' && <div><dt>بازپرداخت ثبت‌شده</dt><dd><bdi>{money(invoice.returnedMinor, invoice.currency)}</bdi></dd></div>}
        {invoice.dueMinor !== '0' && <div><dt>ماندهٔ قابل پرداخت</dt><dd><bdi>{money(invoice.dueMinor, invoice.currency)}</bdi></dd></div>}
      </dl>
    </li>)}
  </ol>
}

export default function ServiceCostReport({ serviceId, surface }: { serviceId: number; surface: CheckoutSurface }) {
  const periodId = useId()
  const [open, setOpen] = useState(false)
  const [period, setPeriod] = useState<ServiceCostPeriod>('all')
  const [page, setPage] = useState(1)
  const [load, setLoad] = useState(0)
  const [result, setResult] = useState<{ query: string; data?: ServiceCostReport; error?: string } | null>(null)
  const endpoint = `/api/hosting/services/${serviceId}/costs?period=${period}&page=${page}`
  const query = `${endpoint}:${load}`
  const current = result?.query === query ? result : null
  const data = result?.data?.period === period ? result.data : undefined
  const loading = open && !current

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let error = 'گزارش فعلاً در دسترس نیست.'
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(response => {
      if (!response.ok) {
        if (response.status === 429) error = 'کمی بعد دوباره تلاش کنید.'
        throw new Error('Service costs unavailable')
      }
      return response.json() as Promise<ServiceCostReport>
    }).then(data => {
      if (!controller.signal.aborted) setResult({ query, data })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ query, error })
    })
    return () => controller.abort()
  }, [endpoint, open, query])

  return <details className={`hs-panel ${styles.report}`} onToggle={event => {
    setOpen(event.currentTarget.open)
    if (event.currentTarget.open) setLoad(value => value + 1)
  }}>
    <summary><Icon name="wallet" size={18} />گزارش هزینهٔ سرویس</summary>
    <div className={styles.content}>
      <label htmlFor={periodId}>بازهٔ گزارش</label>
      <select className="select" id={periodId} value={period} onChange={event => {
        const next = serviceCostPeriods.find(value => value === event.currentTarget.value)
        if (next) {
          setPeriod(next)
          setPage(1)
        }
      }}>
        {serviceCostPeriods.map(value => <option key={value} value={value}>{periods[value]}</option>)}
      </select>
      {loading && <p className="muted" role="status">در حال دریافت گزارش هزینه…</p>}
      {current?.error && <div>
        <p className="hs-error" role="alert">{current.error}</p>
        <button type="button" className="btn btn-ghost" onClick={() => setLoad(value => value + 1)}>تلاش دوباره</button>
      </div>}
      {data && <>
        <p className="muted">
          {data.from && <>از <time dateTime={data.from}>{day.format(new Date(data.from))}</time>{' '}</>}
          تا <time dateTime={data.checkedAt}>{day.format(new Date(data.checkedAt))}</time>
        </p>
        {data.totals.length > 0 ? <ReportAmounts totals={data.totals} /> : <p>در این بازه هزینه‌ای برای این سرویس ثبت نشده است.</p>}
        {data.invoices.length > 0 && <ReportInvoices data={data} surface={surface} />}
        {data.pages > 1 && <nav className={styles.pagination} aria-label="صفحه‌بندی فاکتورهای سرویس">
          <button type="button" className="btn btn-ghost" aria-disabled={loading || data.page <= 1} onClick={() => {
            if (!loading && data.page > 1) setPage(data.page - 1)
          }}>فاکتورهای جدیدتر</button>
          <span aria-live="polite">صفحهٔ {fa(data.page)} از {fa(data.pages)}</span>
          <button type="button" className="btn btn-ghost" aria-disabled={loading || data.page >= data.pages} onClick={() => {
            if (!loading && data.page < data.pages) setPage(data.page + 1)
          }}>فاکتورهای قدیمی‌تر</button>
        </nav>}
      </>}
    </div>
  </details>
}
