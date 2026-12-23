import { Fragment, useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { BASE_CURRENCY, formatCurrency } from '@/shared/money/client'
import PersonalShortcuts from './PersonalShortcuts'
import type { AccountOverview } from './OverviewHome'
import { dashboardLayoutDefaults, type DashboardLayout, type DashboardWidget } from '@/modules/account/domain/dashboard-layout'
import DashboardLayoutEditor from './DashboardLayoutEditor'

const numeral = new Intl.NumberFormat('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'short', timeZone: 'Asia/Tehran' })

function Action({ href, icon, children, primary = false }: { href: string; icon: string; children: ReactNode; primary?: boolean }) {
  return <Link className={`ac17-button${primary ? ' ac17-primary' : ''}`} href={href}><Icon name={icon} size={17} />{children}</Link>
}

function Orbital({ profile }: Pick<AccountOverview, 'profile'>) {
  return <div className="ac17-visual" aria-hidden="true">
    <div className="ac17-orbit">
      <i /><i /><span className="ac17-core"><img src="/pwa-icon/180" alt="" width={92} height={92} /></span>
      <span className="ac17-float ac17-float-notifications"><Icon name="bell" size={18} /><span>اعلان‌ها<small>رویدادهای حساب شما</small></span></span>
      <span className="ac17-float ac17-float-profile"><Icon name="user" size={18} /><span>پروفایل شما<small>{numeral.format(profile.percent)}٪ تکمیل‌شده</small></span></span>
    </div>
  </div>
}

function OverviewHero({ data }: { data: AccountOverview }) {
  return <section className="ac17-hero" aria-labelledby="account-command-about">
    <div className="ac17-hero-copy">
      <span className="ac17-tag"><Icon name="grid" size={15} />پیشخوان موبوکام</span>
      <h2 id="account-command-about">همه‌چیز برای دنیای دیجیتال شما، <em>یک‌جا و در دسترس.</em></h2>
      <p>سفارش‌های خود را پیگیری کنید و از همین حساب با پشتیبانی در ارتباط باشید.</p>
      <div className="ac17-actions">
        <Action href="/dashboard/orders" icon="bag" primary>پیگیری سفارش</Action>
        {(data.modules.store || data.modules.paywall) && <Action href="/dashboard/purchases" icon="lock">محصولات و محتوای خریداری‌شده</Action>}
      </div>
      <dl className="ac17-hero-stats">
        <div><dt>سفارش در جریان</dt><dd>{numeral.format(data.orders.inProgress)}</dd></div>
        <div><dt>تیکت باز</dt><dd>{numeral.format(data.inbox.tickets)}</dd></div>
        <div><dt>اعلان خوانده‌نشده</dt><dd>{numeral.format(data.inbox.unread)}</dd></div>
      </dl>
    </div>
    <Orbital profile={data.profile} />
  </section>
}

function Metrics({ data }: { data: AccountOverview }) {
  const amount = data.money.find(item => item.currency === BASE_CURRENCY)?.balance ?? 0
  const bills = data.money.reduce((total, item) => total + item.unpaidCount, 0)
  const metrics = [
    { key: 'wallet', icon: 'wallet', label: 'موجودی قابل استفاده', value: formatCurrency(amount, BASE_CURRENCY, 'fa-IR'), href: '/dashboard/wallet', action: 'مشاهدهٔ کیف پول', badge: 'کیف پول' },
    { key: 'orders', icon: 'bag', label: 'سفارش در جریان', value: numeral.format(data.orders.inProgress), href: '/dashboard/orders', action: 'پیگیری خریدها', badge: 'سفارش' },
    { key: 'bills', icon: 'receipt', label: 'صورتحساب پرداخت‌نشده', value: numeral.format(bills), href: '/dashboard/invoices?status=UNPAID', action: 'مشاهدهٔ صورتحساب‌ها', badge: 'مالی' },
    { key: 'support', icon: 'lifebuoy', label: 'تیکت در جریان', value: numeral.format(data.inbox.tickets), href: '/dashboard/tickets', action: 'مرکز پشتیبانی', badge: 'پشتیبانی' },
  ]
  return <section className="ac17-metrics" aria-label="خلاصهٔ حساب">{metrics.map(metric => <Link className={`ac17-metric ac17-${metric.key}`} key={metric.key} href={metric.href}>
    <div className="ac17-metric-top"><span className="ac17-icon"><Icon name={metric.icon} size={21} /></span><small>{metric.badge}</small></div>
    <strong>{metric.value}</strong><span>{metric.label}</span><small className="ac17-link"><Icon name="arrow" size={15} />{metric.action}</small>
  </Link>)}</section>
}

function Activity({ activity }: Pick<AccountOverview, 'activity'>) {
  const [period, setPeriod] = useState(12)
  const start = Math.max(0, activity.days.length - period * 7)
  const weeks = activity.days.slice(start).flatMap((day, i) => i % 7 === 0 ? [{
    day, count: activity.counts.slice(start + i, start + i + 7).reduce((a, b) => a + b, 0),
  }] : [])
  const max = Math.max(1, ...weeks.map(week => week.count))
  const total = weeks.reduce((a, week) => a + week.count, 0)
  return <section className="ac17-panel" aria-label="فعالیت حساب">
    <header className="ac17-panel-head">
      <div><h2>فعالیت حساب</h2><p>{numeral.format(total)} رویداد در {numeral.format(period)} هفتهٔ اخیر</p></div>
      <div className="ac17-segment" role="group" aria-label="بازهٔ فعالیت">{[6, 12].map(value =>
        <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>{numeral.format(value)} هفته</button>)}</div>
    </header>
    {total === 0 ? <p className="ac17-empty-chart"><Icon name="chart" size={32} />در این بازه فعالیتی ثبت نشده است.</p> :
      <ol className="ac17-chart" aria-label="تعداد فعالیت به تفکیک هفته">{weeks.map(week => {
        const label = date.format(new Date(`${week.day}T12:00:00Z`))
        return <li key={week.day}><span className="ac17-chart-bar" style={{ blockSize: `${week.count / max * 100}%` }} aria-hidden="true" /><span className="sr-only">{label}: {numeral.format(week.count)} رویداد</span></li>
      })}</ol>}
  </section>
}

function Events({ inbox }: Pick<AccountOverview, 'inbox'>) {
  return <section className="ac17-panel" aria-labelledby="account-command-events">
    <header className="ac17-panel-head"><div><h2 id="account-command-events">رویدادهای اخیر</h2><p>آخرین اعلان‌های حساب</p></div><Icon name="bell" size={22} /></header>
    {inbox.recent.length ? <ul className="ac17-event-list">{inbox.recent.slice(0, 4).map(note => <li key={note.id} data-unread={!note.read || undefined}>
      <Link href={note.href || '/dashboard/notifications'}><b>{note.title}</b>{note.body && <p>{note.body}</p>}<time dateTime={note.createdAt}>{date.format(new Date(note.createdAt))}</time></Link>
    </li>)}</ul> : <p className="ac17-empty-note">اعلانی ثبت نشده است.</p>}
    <Action href="/dashboard/notifications" icon="bell">همهٔ اعلان‌ها</Action>
  </section>
}

export default function CommandOverview({ data, onLayout }: { data: AccountOverview; onLayout: (layout: DashboardLayout) => void }) {
  const actions = [
    (data.modules.store || data.modules.paywall) && { title: 'خریدهای دیجیتال', hint: 'دسترسی به محتوای خریداری‌شده', icon: 'key', href: '/dashboard/purchases' },
    { title: 'پیگیری سفارش', hint: 'وضعیت خریدها', icon: 'bag', href: '/dashboard/orders' },
    { title: 'شارژ کیف پول', hint: 'موجودی و تراکنش‌ها', icon: 'wallet', href: '/dashboard/wallet' },
    { title: 'پشتیبانی', hint: 'ثبت و پیگیری درخواست', icon: 'lifebuoy', href: '/dashboard/tickets' },
  ]
  const layout = data.dashboardLayout
  const defaults = dashboardLayoutDefaults.command
  const order = layout?.orders.command ?? defaults
  const cards: Partial<Record<DashboardWidget, ReactNode>> = {
    activity: <Activity activity={data.activity} />,
    inbox: <Events inbox={data.inbox} />,
  }
  const parts: Partial<Record<DashboardWidget, ReactNode>> = {
    metrics: <Metrics data={data} />,
    panels: <div className="ac17-panels">{order.cards.map(widget => <Fragment key={widget}>{cards[widget]}</Fragment>)}</div>,
    shortcuts: <PersonalShortcuts items={actions.flatMap(item => item ? [{ ...item, label: item.title }] : [])} />,
  }
  return <div className="ac17-overview">
    <header className="ac17-page-head"><div><span>مرکز کنترل شخصی</span><h1>سلام، {data.user.name}</h1><p>سفارش‌ها، کیف پول و درخواست‌های پشتیبانی را یک‌جا مدیریت کنید.</p></div>
      <div className="ac17-actions"><Action href="/dashboard/tickets" icon="chat">تیکت جدید</Action>{data.modules.store && <Action href="/products" icon="bag" primary>خرید جدید</Action>}</div>
    </header>
    <OverviewHero data={data} />
    {layout && <DashboardLayoutEditor key={layout.memberId} layout={layout} variant="command" visible={defaults} onLayout={onLayout} />}
    {order.main.map(widget => <Fragment key={widget}>{parts[widget]}</Fragment>)}
  </div>
}
