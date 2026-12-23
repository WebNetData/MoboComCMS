'use client'

import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import StatusBadge from '@/components/StatusBadge'
import { useI18n } from '@/i18n/LocaleProvider'
import { formatCurrency, BASE_CURRENCY } from '@/shared/money/client'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import Icon from '@/components/site/Icon'
import AdminPromptOverview from '@/components/prompts/AdminPromptOverview'
import DailyWorkdesk from '@/components/admin/DailyWorkdesk'
import DashboardWidgets from '@/components/admin/DashboardWidgets'
import DashboardOperationsHealth from '@/components/admin/DashboardOperationsHealth'
import DashboardPerformance from '@/components/admin/analytics/DashboardPerformance'
import DashboardFinance from '@/components/admin/DashboardFinance'
import { useControlNavigation } from '@/components/admin/navigation/ControlNavigation'
import { controlAreas } from '@/components/admin/navigation/groups'

export default function AdminDashboard() {
  const { t, locale } = useI18n()
  const vpnOn = useModuleEnabled('vpn')
  const promptsOn = useModuleEnabled('prompt-master')
  const isFa = locale === 'fa'
  const [data, setData] = useState<any>(null)
  const [fin, setFin] = useState<any>(null)
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)
  // Business figures are for those who hold dashboard.view; a section manager gets the map of their own areas.
  const [limited, setLimited] = useState(false)
  const { groups } = useControlNavigation()
  const canGo = (href: string) => groups.some(group => group.items.some(item => item.href === href))
  const financeAccess = {
    sales: canGo('/admin/finance'),
    payments: canGo('/admin/mobocom-pay/payments'),
    settlements: canGo('/admin/mobocom-pay/settlements'),
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void fetch('/api/admin/stats', { signal }).then(async response => {
      if (response.status === 403) {
        if (!signal.aborted) { setLimited(true); setData(null) }
        return
      }
      if (!response.ok) throw new Error('Overview unavailable')
      const next = await response.json()
      if (!signal.aborted) { setLimited(false); setData(next) }
    }).catch(() => { if (!signal.aborted) setFailed(true) })
    void fetch('/api/admin/finance?months=6', { signal }).then(async response => {
      const next = response.ok ? await response.json() : null
      if (!signal.aborted) setFin(next)
    }).catch(() => { if (!signal.aborted) setFin(null) })
    return () => controller.abort()
  }, [reload])

  const shell = (widgets: ComponentProps<typeof DashboardWidgets>['widgets'], status?: ReactNode) => <div className="ao-rise">
    <header className="ao-hero">
      <div>
        <h1>{t.dashboard}</h1>
        <p>{limited
          ? (isFa ? 'بخش‌هایی که مدیریت آن‌ها با شماست' : 'The sections you manage')
          : (isFa ? 'نمای کلی کسب‌وکار: فروش، سفارش‌ها و پشتیبانی' : 'Business at a glance: sales, orders and support')}</p>
      </div>
      {data && !failed && !limited && <div className="ao-hero-actions">
        {canGo('/admin/analytics') && <Link href="/admin/analytics" className="btn btn-ghost">{isFa ? 'آمار بازدید و فروش' : 'Analytics'}</Link>}
        {canGo('/admin/invoices') && <Link href="/admin/invoices" className="btn btn-primary">{t.addInvoice}</Link>}
      </div>}
    </header>
    <DashboardWidgets fa={isFa} widgets={{
      workdesk: <DailyWorkdesk />,
      ...(canGo('/admin/monitoring') ? { health: <DashboardOperationsHealth fa={isFa} /> } : {}),
      ...(canGo('/admin/analytics') ? { performance: <DashboardPerformance fa={isFa} /> } : {}),
      ...(financeAccess.sales || financeAccess.payments || financeAccess.settlements
        ? { financeLive: <DashboardFinance fa={isFa} access={financeAccess} /> } : {}),
      ...widgets,
    }} />
    {status}
  </div>

  const money = (n: number, currency = fin?.currency || BASE_CURRENCY) => formatCurrency(n, currency, isFa ? 'fa-IR' : 'en-US')
  const fmtDate = (d: string) => new Date(d).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')
  // Counts in the reader's digits, like the rest of the admin.
  const num = (value: number | undefined) => (value ?? 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')
  // A finance bucket (YYYY-MM, Gregorian) named by its month, in the reader's language.
  const monthName = (bucket: string) => new Intl.DateTimeFormat(isFa ? 'fa-IR-u-ca-gregory' : 'en-US', { month: 'short', timeZone: 'UTC' }).format(new Date(`${bucket}-15T00:00:00Z`))

  if (failed) {
    return shell({},
      <div className="card admin-load-error">
        <p>{isFa ? 'خطا در دریافت آمار داشبورد.' : 'Failed to load dashboard stats.'}</p>
        <button type="button" className="btn btn-primary" onClick={() => { setFailed(false); setReload(value => value + 1) }}>
          {isFa ? 'تلاش مجدد' : 'Retry'}
        </button>
      </div>
    )
  }

  const areaMap = <section aria-labelledby="ao-areas-title">
    <h2 className="ao-section-title" id="ao-areas-title">{isFa ? 'حوزه‌های مدیریت' : 'Admin areas'}</h2>
    <div className="ao-areas">{controlAreas(groups).filter(area => area.id !== 'home').map(area => <article className="ao-area" key={area.id}>
      <Link className="ao-area-head" href={area.groups[0].items[0].href}>
        <span className="ws-tile"><Icon name={area.icon} size={19} /></span>
        <span className="min-w-0"><b>{isFa ? area.title : area.titleEn}</b><small>{isFa ? area.hint : area.hintEn}</small></span>
      </Link>
      <ul>
        {area.groups.slice(0, 5).map(group => <li key={group.id}><Link href={group.items[0].href}>{group.flat ? group.items[0].label : group.title}</Link></li>)}
        {area.groups.length > 5 && <li className="ao-more">{isFa ? `و ${num(area.groups.length - 5)} مورد دیگر` : `and ${area.groups.length - 5} more`}</li>}
      </ul>
    </article>)}</div>
  </section>

  const prompts = promptsOn ? <AdminPromptOverview /> : null
  if (limited) return shell({ areas: areaMap, prompts })

  if (!data) return shell({}, <p className="muted" role="status">{t.loading}</p>)

  const s = data.stats
  const unpaid = fin ? fin.summary.unpaidAmount : 0
  const attention = [
    { label: isFa ? 'سفارش‌های معلق' : 'Pending orders', count: s.pendingOrders, value: num(s.pendingOrders), href: '/admin/orders?status=PENDING' },
    { label: isFa ? 'تیکت‌های باز' : 'Open tickets', count: s.openTickets, value: num(s.openTickets), href: '/admin/tickets' },
    ...(vpnOn ? [{ label: isFa ? 'اشتراک رو به انقضا (۷ روز)' : 'Expiring subscriptions (7 days)', count: s.expiringSoon || 0, value: num(s.expiringSoon || 0), href: '/admin/subscriptions' }] : []),
    ...(fin ? [{ label: isFa ? 'مبلغ پرداخت‌نشده' : 'Unpaid amount', count: unpaid, value: money(unpaid, fin.currency), href: '/admin/invoices' }] : []),
  ].filter(item => item.count > 0)

  const cards: [string, string, string, string][] = [
    [t.revenue, fin ? money(fin.summary.gross, fin.currency) : '—', 'wallet', 'kpi-green'],
    [t.unpaidAmount, fin ? money(fin.summary.unpaidAmount, fin.currency) : '—', 'receipt', unpaid ? 'kpi-amber' : ''],
    [t.pendingOrders, num(s.pendingOrders), 'clock', s.pendingOrders ? 'kpi-amber' : ''],
    [t.openTickets, num(s.openTickets), 'ticket', s.openTickets ? 'kpi-red' : ''],
    [t.customersCount, num(s.users), 'users', ''],
    // VPN subscriptions only matter while the VPN module is on; otherwise show total orders.
    vpnOn ? [t.activeSubs, num(s.activeSubs), 'link', ''] : [locale === 'fa' ? 'کل سفارش‌ها' : 'All orders', num(s.orders ?? 0), 'bag', ''],
  ]

  const maxMonth = fin ? Math.max(1, ...fin.byMonth.map((m: any) => Math.max(m.revenue, m.expenses))) : 1

  return shell({
    attention: <section className="card admin-attention mb-8" aria-label={isFa ? 'نیازمند توجه' : 'Needs attention'}>
        <div className="admin-attention-head">
          <h2 className="font-bold">{isFa ? 'نیازمند توجه' : 'Needs attention'}</h2>
          <span className="muted text-xs">
            {attention.length
              ? (isFa ? `${num(attention.length)} مورد برای بررسی` : `${attention.length} item${attention.length > 1 ? 's' : ''} to review`)
              : (isFa ? 'موردی باز نیست' : 'All clear')}
          </span>
        </div>
        {attention.length === 0 ? (
          <p className="admin-attention-empty">{isFa ? 'همه‌چیز مرتب است — موردی برای بررسی نیست.' : 'Everything looks tidy — nothing needs your attention.'}</p>
        ) : (
          <div className="admin-attention-rows">
            {attention.map(item => (
              <Link key={item.href + item.label} href={item.href} className="admin-attention-row">
                <span className="admin-attention-dot" aria-hidden="true" />
                <span className="admin-attention-label">{item.label}</span>
                <span className="admin-attention-value num">{item.value}</span>
                <svg className="admin-attention-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </Link>
            ))}
          </div>
        )}
      </section>,
    summary: <div className="grid-3 mb-8 ao-kpis">
        {cards.map(([label, value, icon, cls]) => (
          <div key={label} className={`card kpi ${cls}`}>
            <div className="kpi-icon"><Icon name={icon} size={21} /></div>
            <div className="min-w-0">
              <div className="muted text-xs">{label}</div>
              <div className="num text-2xl font-extrabold truncate">{value}</div>
            </div>
          </div>
        ))}
      </div>,
    activity: <div
        className="grid mb-6 ao-split"
        style={{ gridTemplateColumns: fin ? 'minmax(0,1.6fr) minmax(0,1fr)' : 'minmax(0,1fr)', gap: '1rem' }}
      >
        {fin && (
          <div className="card">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
              <h3 className="font-bold">{t.monthlyRevenue}</h3>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-2"><i className="dot dot-primary" /> {t.revenue}</span>
                <span className="flex items-center gap-2"><i className="dot dot-danger" /> {t.expenses}</span>
              </div>
            </div>
            <div className="chart">
              {fin.byMonth.map((m: any) => (
                <div key={m.month} className="chart-col" title={`${m.month}: ${money(m.revenue, fin.currency)}`}>
                  <div className="chart-bars">
                    <div className="chart-bar bar-primary" style={{ height: `${Math.max(2, (m.revenue / maxMonth) * 100)}%` }} />
                    <div className="chart-bar bar-danger" style={{ height: `${Math.max(1, (m.expenses / maxMonth) * 100)}%` }} />
                  </div>
                  <div className="chart-label">{monthName(m.month)}</div>
                </div>
              ))}
            </div>
            <div className="stat-strip mt-6">
              <div className="mini-stat">
                <div className="muted text-xs">{t.grossRevenue}</div>
                <div className="mini-stat-value num">{money(fin.summary.gross, fin.currency)}</div>
              </div>
              <div className="mini-stat">
                <div className="muted text-xs">{t.netProfit}</div>
                <div className="mini-stat-value num">{money(fin.summary.net, fin.currency)}</div>
              </div>
              <div className="mini-stat">
                <div className="muted text-xs">{t.avgOrderValue}</div>
                <div className="mini-stat-value num">{money(fin.summary.avgOrder, fin.currency)}</div>
              </div>
              <div className="mini-stat">
                <div className="muted text-xs">{t.paymentsCount}</div>
                <div className="mini-stat-value num">{num(fin.summary.payments)}</div>
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold">{t.openTickets}</h3>
            <Link href="/admin/tickets" className="muted text-xs">{t.viewAll} →</Link>
          </div>
          <div className="flex flex-col gap-3">
            {data.openTickets.length === 0 && <p className="muted">{t.noTickets}</p>}
            {data.openTickets.map((tk: any) => (
              <Link key={tk.id} href="/admin/tickets" className="block rounded-lg border border-var p-3 card-hover">
                <div className="text-sm font-semibold"><span className="num">#{tk.id}</span> {tk.subject}</div>
                <div className="muted mt-1 text-xs" dir="ltr">{tk.user}</div>
              </Link>
            ))}
          </div>
        </div>
      </div>,
    areas: areaMap,
    prompts,
    orders: <div className="card overflow-x-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold">{t.recentOrders}</h3>
          <Link href="/admin/orders" className="muted text-xs">{t.viewAll} →</Link>
        </div>
        <table className="data">
          <thead>
            <tr>
              <th>#</th>
              <th>{t.customer}</th>
              <th>{t.plan}</th>
              <th>{t.amount}</th>
              <th>{t.status}</th>
              <th>{t.date}</th>
            </tr>
          </thead>
          <tbody>
            {data.recentOrders.map((o: any) => (
              <tr key={o.id}>
                <td className="num">{o.id}</td>
                <td dir="ltr">{o.user}</td>
                <td>{o.plan}</td>
                <td className="num font-semibold">{money(o.amount, o.currency)}</td>
                <td><StatusBadge value={o.status} /></td>
                <td className="num">{fmtDate(o.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
  })
}
