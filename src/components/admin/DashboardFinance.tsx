'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import { adminWidgetMemberId } from '@/modules/account/domain/admin-widget-layout'
import type {
  DashboardPayPayments, DashboardPaySettlements, DashboardSales, FinanceSnapshot,
} from '@/modules/billing/domain/dashboard-finance'
import { minorToDecimal } from '@/shared/money'
import { currencyLabel } from '@/shared/money/client'

type Source = 'sales' | 'payments' | 'settlements'
type Result<T> = T | 'denied' | 'unavailable' | undefined
type Access = Record<Source, boolean>
type Language = 0 | 1
const sources = {
  sales: {
    endpoint: '/api/admin/finance?view=dashboard', href: '/admin/finance',
    titles: ['فروش پرداخت‌شدهٔ امروز', 'Paid sales today'], links: ['گزارش امور مالی', 'Finance report'],
  },
  payments: {
    endpoint: '/api/admin/mobocom-pay/dashboard-payments', href: '/admin/mobocom-pay/payments',
    titles: ['پرداخت‌های موبوکام پی', 'MoboCom Pay payments'], links: ['پیگیری پرداخت‌ها', 'Open payments'],
  },
  settlements: {
    endpoint: '/api/admin/mobocom-pay/dashboard-settlements', href: '/admin/mobocom-pay/settlements',
    titles: ['تسویه‌های موبوکام پی', 'MoboCom Pay settlements'], links: ['صف تسویه‌ها', 'Open settlement queue'],
  },
} as const
const number = [new Intl.NumberFormat('fa-IR'), new Intl.NumberFormat('en-US')]
const timestampOptions = {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran',
} as const
const timestamp = [new Intl.DateTimeFormat('fa-IR', timestampOptions), new Intl.DateTimeFormat('en-US', timestampOptions)]

async function readSnapshot<T extends FinanceSnapshot>(source: Source, memberId: number, signal: AbortSignal): Promise<Result<T>> {
  const response = await fetch(sources[source].endpoint, { cache: 'no-store', signal })
  if ([401, 403, 404].includes(response.status)) return 'denied'
  if (!response.ok) return 'unavailable'
  const body = await response.json()
  const snapshot: T | undefined = source === 'sales' ? body : body.data
  return snapshot?.memberId === memberId ? snapshot : 'denied'
}

function watchSnapshot<T extends FinanceSnapshot>(source: Source, memberId: number, onResult: (value: Result<T>) => void) {
  let active: AbortController | undefined
  let refresh: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let denied = false
  function check() {
    if (disposed || denied || active || document.visibilityState !== 'visible') return
    clearTimeout(refresh)
    const request = new AbortController()
    active = request
    const deadline = setTimeout(() => request.abort(), 8000)
    void readSnapshot<T>(source, memberId, request.signal).then(result => {
      denied = result === 'denied'
      if (!disposed) onResult(result)
    }, () => {
      if (!disposed) onResult('unavailable')
    }).finally(() => {
      active = undefined
      clearTimeout(deadline)
      if (!disposed && !denied) refresh = setTimeout(check, 45_000)
    })
  }
  check()
  document.addEventListener('visibilitychange', check)
  return () => {
    disposed = true
    active?.abort()
    clearTimeout(refresh)
    document.removeEventListener('visibilitychange', check)
  }
}

function useSnapshot<T extends FinanceSnapshot>(source: Source, memberId: number, allowed: boolean) {
  const [result, setResult] = useState<Result<T>>()
  useEffect(() => {
    if (allowed) return watchSnapshot<T>(source, memberId, setResult)
  }, [source, memberId, allowed])
  return allowed ? result : 'denied'
}

function FinanceSection<T extends FinanceSnapshot>({ source, result, lang, children }: {
  source: Source; result: Result<T>; lang: Language; children: (data: T) => ReactNode
}) {
  if (result === 'denied') return null
  const { titles, links, href } = sources[source]
  return <section aria-labelledby={`ao-finance-${source}`} className="ao-finance-section">
    <header className="ao-health-heading">
      <h3 id={`ao-finance-${source}`}>{titles[lang]}</h3>
      <Link href={href}>{links[lang]}</Link>
    </header>
    {!result && <p role="status">{lang === 0 ? 'در حال دریافت آمار…' : 'Loading figures…'}</p>}
    {result === 'unavailable' && <p role="status">{lang === 0 ? 'آمار این بخش فعلاً در دسترس نیست.' : 'Figures are currently unavailable.'}</p>}
    {typeof result === 'object' && <>
      {children(result)}
      <p className="muted">
        {lang === 0 ? 'آخرین خواندن به وقت تهران' : 'Last read, Tehran time'}{' '}
        <time dateTime={result.asOf}>{timestamp[lang].format(new Date(result.asOf))}</time>
      </p>
    </>}
  </section>
}

function Figures({ rows, lang }: { rows: readonly [string, number][]; lang: Language }) {
  return <dl className="ao-health-counts">{rows.map(([label, count]) => <div key={label}>
    <dt>{label}</dt><dd><bdi>{number[lang].format(count)}</bdi></dd>
  </div>)}</dl>
}

function SalesFigures({ sales, lang }: { sales: DashboardSales; lang: Language }) {
  const locale = lang === 0 ? 'fa-IR' : 'en-US'
  if (sales.currencies.length === 0) return <p>{lang === 0 ? 'امروز فاکتور فروشی پرداخت نشده است.' : 'No sales invoices have been paid today.'}</p>
  return <dl className="ao-health-counts">{sales.currencies.map(row => <div key={row.currency}>
    <dt>{currencyLabel(row.currency, locale)}</dt>
    <dd><bdi dir="ltr">{minorToDecimal(row.totalMinor, row.currency)}</bdi></dd>
    <dd>{lang === 0 ? 'تعداد فاکتور' : 'Invoice count'}{' '}<bdi>{number[lang].format(row.count)}</bdi></dd>
  </div>)}</dl>
}

function AccountFinance({ memberId, access, lang }: { memberId: number; access: Access; lang: Language }) {
  const sales = useSnapshot<DashboardSales>('sales', memberId, access.sales)
  const payments = useSnapshot<DashboardPayPayments>('payments', memberId, access.payments)
  const settlements = useSnapshot<DashboardPaySettlements>('settlements', memberId, access.settlements)
  if (sales === 'denied' && payments === 'denied' && settlements === 'denied') return null
  const fa = lang === 0
  return <section className="card ao-operations-health ao-dashboard-finance" aria-labelledby="ao-dashboard-finance">
    <h2 id="ao-dashboard-finance">{fa ? 'فروش، پرداخت و تسویه' : 'Sales, payments and settlements'}</h2>
    <FinanceSection source="sales" result={sales} lang={lang}>{data => <SalesFigures sales={data} lang={lang} />}</FinanceSection>
    <FinanceSection source="payments" result={payments} lang={lang}>{data => <Figures lang={lang} rows={[
      [fa ? 'در انتظار پرداخت' : 'Awaiting payment', data.pending],
      [fa ? 'در حال بررسی' : 'Under review', data.underReview],
      [fa ? 'پرداخت‌شده امروز' : 'Paid today', data.paidToday],
    ]} />}</FinanceSection>
    <FinanceSection source="settlements" result={settlements} lang={lang}>{data => <Figures lang={lang} rows={[
      [fa ? 'آمادهٔ بررسی' : 'Due for review', data.due],
      [fa ? 'زمان‌بندی‌شده' : 'Scheduled', data.scheduled],
      [fa ? 'تأییدشده و منتظر انتقال' : 'Approved, awaiting transfer', data.approved],
      [fa ? 'انتقال ثبت‌شده امروز' : 'Transfer recorded today', data.paidRecordedToday],
      [fa ? 'ردشده امروز' : 'Rejected today', data.rejectedToday],
    ]} />}</FinanceSection>
  </section>
}

export default function DashboardFinance({ fa, access }: { fa: boolean; access: Access }) {
  const { data } = useSession()
  const memberId = adminWidgetMemberId(data?.user)
  return memberId ? <AccountFinance key={`${memberId}-${+access.sales}${+access.payments}${+access.settlements}`} memberId={memberId} access={access} lang={fa ? 0 : 1} /> : null
}
