'use client'

import { Fragment, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import { adminWidgetMemberId } from '@/modules/account/domain/admin-widget-layout'
import { change } from '@/modules/analytics/domain/analytics'
import type {
  DashboardPerformanceResponse, InvoiceChannel, NetSalesComparison, NetSalesSource,
  PerformanceBreakdown, PerformanceComparison, PerformancePeriod,
} from '@/modules/analytics/domain/performance'
import { minorToDecimal } from '@/shared/money'
import { currencyLabel } from '@/shared/money/client'

const digits = [new Intl.NumberFormat('fa-IR'), new Intl.NumberFormat('en-US')]
const clock = [new Intl.NumberFormat('fa-IR', { minimumIntegerDigits: 2 }), new Intl.NumberFormat('en-US', { minimumIntegerDigits: 2 })]
const percentage = [
  new Intl.NumberFormat('fa-IR', { style: 'percent', signDisplay: 'exceptZero' }),
  new Intl.NumberFormat('en-US', { style: 'percent', signDisplay: 'exceptZero' }),
]
const keys = ['pageviews', 'paidInvoices'] as const
const names = {
  pageviews: ['بازدید صفحه', 'Page views'],
  paidInvoices: ['فاکتور پرداخت‌شده', 'Paid invoices'],
} as const
const invoiceNames: Record<InvoiceChannel, readonly [string, string]> = {
  onlineBilling: ['صورتحساب آنلاین', 'Online billing'],
  counter: ['فروش حضوری', 'Counter sales'],
  walletTopup: ['شارژ کیف پول', 'Wallet top-ups'],
  payCollection: ['دریافت موبوکام پی', 'MoboCom Pay collections'],
  other: ['سایر فاکتورها', 'Other invoices'],
}
const salesSources: Record<NetSalesSource, readonly [string, string]> = {
  ONLINE: ['فروش آنلاین', 'Online sales'],
  COUNTER: ['فروش حضوری', 'Counter sales'],
  OTHER: ['سایر منابع فروش', 'Other sales sources'],
}
const amountColumns = ['todayMinor', 'previousMinor', 'changeMinor'] as const

async function readPerformance(memberId: number, signal: AbortSignal) {
  const response = await fetch('/api/admin/analytics?view=performance', { cache: 'no-store', signal })
  if (response.status === 401 || response.status === 403 || response.status === 404) return 'denied' as const
  if (!response.ok) throw Error('Performance data unavailable')
  const report: DashboardPerformanceResponse = await response.json()
  return report.memberId === memberId ? report : 'denied' as const
}

function PerformanceTable({ today, prior, lang }: { today: PerformancePeriod; prior: PerformancePeriod; lang: 0 | 1 }) {
  const declines = keys.filter(key => today[key] !== null && prior[key] !== null && today[key] < prior[key])
  const value = (count: number | null) => count === null ? '—' : <bdi>{digits[lang].format(count)}</bdi>
  return <>
    <table aria-labelledby="ao-performance-title">
      <thead><tr>
        <th scope="col">{lang === 0 ? 'شاخص' : 'Metric'}</th>
        <th scope="col">{lang === 0 ? 'امروز' : 'Today'}</th>
        <th scope="col">{lang === 0 ? 'دورهٔ مقایسه' : 'Previous'}</th>
        <th scope="col">{lang === 0 ? 'تغییر' : 'Change'}</th>
      </tr></thead>
      <tbody>{keys.map(key => {
        const current = today[key], previous = prior[key]
        const delta = current === null || previous === null ? null : change(current, previous)
        return <tr key={key}>
          <th scope="row">{names[key][lang]}</th>
          <td>{value(current)}</td>
          <td>{value(previous)}</td>
          <td>{delta === null ? '—' : <bdi>{percentage[lang].format(delta / 100)}</bdi>}</td>
        </tr>
      })}</tbody>
    </table>
    <div aria-live="polite">
      {(today.pageviews === null || prior.pageviews === null) && <p className="muted">{lang === 0
        ? 'آمار ساعتی بازدید برای دست‌کم یکی از روزها کامل نیست.'
        : 'Hourly page-view data is incomplete for at least one day.'}</p>}
      {(prior.paidInvoices === 0 || prior.pageviews === 0) && <p className="muted">{lang === 0
        ? 'درصد تغییر برای مقدار پایهٔ صفر در دسترس نیست.'
        : 'Percentage change is unavailable from a zero baseline.'}</p>}
      {declines.length > 0 && <p>{lang === 0
        ? `کاهش نسبت به دورهٔ انتخاب‌شده: ${declines.map(key => names[key][lang]).join(' و ')}.`
        : `Lower than the selected period: ${declines.map(key => names[key][lang]).join(' and ')}.`}</p>}
    </div>
  </>
}

function DeclineTable({ breakdown, lang }: { breakdown: PerformanceBreakdown; lang: 0 | 1 }) {
  const fa = lang === 0
  const formatHour = (hour: number) => `${clock[lang].format(hour)}:${clock[lang].format(0)}`
  const rows = [
    ...((breakdown.pageviewHours ?? []).map(row => ({
      ...row, id: `hour-${row.key}`,
      label: <>{fa ? 'بازدید' : 'Views'} <bdi dir="ltr">{formatHour(row.key)}–{formatHour(row.key + 1)}</bdi></>,
    }))),
    ...breakdown.invoiceChannels.map(row => ({ ...row, id: row.key, label: invoiceNames[row.key][lang] })),
  ]
  if (rows.length === 0) return null

  return <table>
    <caption>{fa ? 'بیشترین کاهش در بازدید ساعتی و فاکتورهای پرداخت‌شده' : 'Largest declines in hourly views and paid invoices'}</caption>
    <thead><tr>
      <th scope="col">{fa ? 'بازه یا نوع فاکتور' : 'Hour or invoice type'}</th>
      <th scope="col">{fa ? 'امروز' : 'Today'}</th>
      <th scope="col">{fa ? 'دورهٔ مقایسه' : 'Previous'}</th>
      <th scope="col">{fa ? 'تعداد کاهش' : 'Decrease'}</th>
    </tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}>
      <th scope="row">{row.label}</th>
      <td><bdi>{digits[lang].format(row.today)}</bdi></td>
      <td><bdi>{digits[lang].format(row.previous)}</bdi></td>
      <td><bdi>{digits[lang].format(row.previous - row.today)}</bdi></td>
    </tr>)}</tbody>
  </table>
}

function NetSalesTable({ sales, lang }: { sales: NetSalesComparison[]; lang: 0 | 1 }) {
  const fa = lang === 0
  if (!sales.length) return <p>{fa ? 'در این دو بازه فروش ثبت‌شده‌ای نیست.' : 'No booked sales in either window.'}</p>

  const locale = fa ? 'fa-IR' : 'en-US'
  return <>
    <p id="ao-net-sales-note" className="muted">{fa
      ? 'مبالغ به تفکیک ارز، پس از کسر بازپرداخت‌های ثبت‌شده تا زمان گزارش هستند.'
      : 'Amounts are grouped by currency after refunds recorded through the report time.'}</p>
    <table aria-describedby="ao-net-sales-note">
      <caption>{fa ? 'فروش خالص و منابع کاهش' : 'Net sales and sources of decline'}</caption>
      <thead><tr>
        <th scope="col">{fa ? 'ارز و منبع فروش' : 'Currency and sales source'}</th>
        <th scope="col">{fa ? 'امروز' : 'Today'}</th>
        <th scope="col">{fa ? 'دورهٔ مقایسه' : 'Previous'}</th>
        <th scope="col">{fa ? 'تغییر مبلغ' : 'Amount change'}</th>
      </tr></thead>
      <tbody>{sales.map(row => {
        const currency = currencyLabel(row.currency, locale)
        const values = (amounts: Pick<NetSalesComparison, typeof amountColumns[number]>) =>
          amountColumns.map(column => <td key={column}><bdi dir="ltr">{minorToDecimal(amounts[column], row.currency)}</bdi></td>)
        return <Fragment key={row.currency}>
          <tr><th scope="row">{currency}</th>{values(row)}</tr>
          {row.declines.map(decline => <tr key={decline.source}>
            <th scope="row">{salesSources[decline.source][lang]} · {currency}</th>
            {values(decline)}
          </tr>)}
        </Fragment>
      })}</tbody>
    </table>
  </>
}

function AccountPerformance({ memberId, fa }: { memberId: number; fa: boolean }) {
  const [result, setResult] = useState<DashboardPerformanceResponse | 'unavailable' | 'denied'>()
  const [comparison, setComparison] = useState<PerformanceComparison>('yesterday')
  const [reload, setReload] = useState(0)
  const lang = fa ? 0 : 1

  useEffect(() => {
    const request = new AbortController()
    const deadline = setTimeout(() => {
      request.abort()
      setResult('unavailable')
    }, 8000)
    void readPerformance(memberId, request.signal).then(report => {
      if (!request.signal.aborted) setResult(report)
    }).catch(() => {
      if (!request.signal.aborted) setResult('unavailable')
    }).finally(() => clearTimeout(deadline))
    return () => {
      clearTimeout(deadline)
      request.abort()
    }
  }, [memberId, reload])

  if (result === 'denied') return null
  return <section className="card ao-performance" aria-labelledby="ao-performance-title">
    <header className="ao-health-heading">
      <h2 id="ao-performance-title">{fa ? 'مقایسهٔ عملکرد امروز' : 'Today’s performance'}</h2>
      <Link href="/admin/analytics">{fa ? 'گزارش بازدید و فروش' : 'View traffic and sales report'}</Link>
    </header>
    {!result && <p role="status">{fa ? 'در حال دریافت آمار…' : 'Loading performance…'}</p>}
    {result === 'unavailable' && <p role="status">{fa ? 'آمار مقایسه در دسترس نیست.' : 'Performance data is unavailable.'}</p>}
    {typeof result === 'object' && (result.elapsedHours > 0 ? <>
      <p className="muted">{fa ? 'هر دو روز از نیمه‌شب تا ' : 'Both days from midnight to '}
        <bdi>{clock[lang].format(result.elapsedHours)}:{clock[lang].format(0)}</bdi>
        {fa ? ' به وقت تهران' : ' Tehran time'}
      </p>
      <fieldset className="ao-performance-filter">
        <legend>{fa ? 'مقایسه با' : 'Compare with'}</legend>
        <label><input type="radio" name="ao-performance-comparison" checked={comparison === 'yesterday'}
          onChange={() => setComparison('yesterday')} /> {fa ? 'دیروز' : 'Yesterday'}</label>
        <label><input type="radio" name="ao-performance-comparison" checked={comparison === 'lastWeek'}
          onChange={() => setComparison('lastWeek')} /> {fa ? 'همین روز هفتهٔ قبل' : 'Same day last week'}</label>
      </fieldset>
      <PerformanceTable today={result.today} prior={result[comparison]} lang={lang} />
      {result.breakdowns?.[comparison] && <DeclineTable breakdown={result.breakdowns[comparison]} lang={lang} />}
      {result.breakdowns?.[comparison]?.netStoreSales && <NetSalesTable sales={result.breakdowns[comparison].netStoreSales} lang={lang} />}
    </> : <p>{fa ? 'مقایسه پس از پایان اولین ساعت روز تهران در دسترس است.' : 'Comparison is available after the first full hour of the Tehran day.'}</p>)}
    <button type="button" className="btn btn-ghost btn-sm" disabled={!result} onClick={() => {
      setResult(undefined)
      setReload(value => value + 1)
    }}>{fa ? 'به‌روزرسانی آمار' : 'Refresh performance'}</button>
  </section>
}

export default function DashboardPerformance({ fa }: { fa: boolean }) {
  const { data } = useSession()
  const memberId = adminWidgetMemberId(data?.user)
  return memberId ? <AccountPerformance key={memberId} memberId={memberId} fa={fa} /> : null
}
