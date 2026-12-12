'use client'

import SubscriptionAlertPreference from '@/components/SubscriptionAlertPreference'
import { useState } from 'react'
import { miniAppHref } from '@/modules/site/domain/miniapp-navigation'
import { selectionHaptic } from './telegram-client'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { SubSummary } from '@/components/SubscriptionCard'
import SubscriptionRow from '@/components/SubscriptionRow'
import { PluginOutlet } from '@/plugins/registry'
import { useSite } from '@/components/site/SiteProvider'
import { useI18n } from '@/i18n/LocaleProvider'
import { formatCurrency } from '@/shared/money/client'
import { customerOverview, sortCustomerSubscriptions } from '@/modules/subscriptions/domain/customer-overview'
import type { accountOverview } from '@/modules/account/server/overview'
import { useMiniAppResource } from './useMiniAppResource'
import MiniAppReadState from './MiniAppReadState'
import MiniAppFeedView from './MiniAppFeed'

type Overview = NonNullable<Awaited<ReturnType<typeof accountOverview>>>

export default function MiniAppHome() {
  const account = useMiniAppResource<Overview>('/api/my/overview')
  const { locale } = useI18n()
  const site = useSite()
  return <div>
    {account.data ? <HomeAccount account={account.data} /> : <MiniAppReadState error={account.error} retry={account.retry} />}
    {!account.data && <Link className="tg-back" href="/miniapp/support"><Icon name="chat" size={18}/>{locale === 'fa' ? 'پشتیبانی' : 'Support'}</Link>}
    <PluginOutlet slot="miniapp.home" site={site} locale={locale} />
    <MiniAppFeedView />
  </div>
}

function HomeAccount({ account }: { account: Overview }) {
  const { t, locale } = useI18n()
  const fa = locale === 'fa'
  const [hidden, setHidden] = useState(false)
  const vpnOn = account.modules.vpn
  const numbers = fa ? 'fa-IR' : 'en-US'
  const actions = [
    ...(account.modules.store ? [{ path: 'orders', icon: 'bag', count: account.orders.inProgress, title: fa ? 'سفارش‌ها' : 'Orders' }] : []),
    { path: 'notifications', icon: 'bell', count: account.inbox.unread, title: fa ? 'اعلان‌ها' : 'Alerts' },
    { path: 'support', icon: 'chat', count: account.inbox.tickets, title: fa ? 'پشتیبانی' : 'Support' },
    { path: 'library', icon: 'bookmark', count: 0, title: fa ? 'کتابخانه' : 'Library' },
  ]
  const recent = account.modules.store && account.orders.recent.find(order => order.url.startsWith('/dashboard/orders/'))
  return <>
    <section className="tg-pass">
      <svg className="tg-orbits" viewBox="0 0 260 250" aria-hidden="true" fill="none">
        {Array.from({ length: 14 }, (_, i) => <ellipse key={i} cx="131" cy="127" rx={106 - i * 2} ry={41 + i * 2} transform={`rotate(${i * 8 - 56} 131 127)`} stroke="currentColor" />)}
      </svg>
      <header><span>{t.welcomeBack}</span><h1>{account.user.name}</h1></header>
      <div className="tg-balance-title">{t.walletBalance}
        <button type="button" aria-label={hidden ? (fa ? 'نمایش موجودی' : 'Show balance') : (fa ? 'پنهان کردن موجودی' : 'Hide balance')}
          onClick={() => { selectionHaptic(); setHidden(value => !value) }}><Icon name={hidden ? 'eye-off' : 'eye'} size={18} /></button>
      </div>
      <div className="tg-balances num" aria-live="polite">
        {hidden ? '••••••' : account.money.length ? account.money.map(row => <bdi key={row.currency}>{formatCurrency(row.balance, row.currency, numbers)}</bdi>) : '—'}
      </div>
      <footer><Link href="/miniapp/wallet"><Icon name="wallet" size={17} />{fa ? 'شارژ کیف پول' : 'Top up'}</Link>
        <Link href="/miniapp/payments">{fa ? 'پرداخت‌ها' : 'Payments'}<Icon name="arrow" size={15} /></Link></footer>
    </section>
    <nav className="tg-launch" aria-label={fa ? 'دسترسی سریع حساب' : 'Quick account actions'}>
      {actions.map(action => <Link key={action.path} href={`/miniapp/${action.path}`} onClick={selectionHaptic}>
        <span><Icon name={action.icon} size={22} />{action.count > 0 && <b className="num">{action.count.toLocaleString(numbers)}</b>}</span>{action.title}
      </Link>)}
    </nav>
    {recent && <Link className="tg-recent" href={miniAppHref(recent.url)}>
      <Icon name="bag" size={22} />
      <span><small>{fa ? 'پیگیری آخرین سفارش' : 'Track latest order'}</small><b>{recent.title}</b></span>
      <Icon name="arrow" size={17} />
    </Link>}
    {vpnOn && <><HomeSubscriptions /><SubscriptionAlertPreference /></>}
  </>
}

/** Account's canonical current-user policy decides whether to even request VPN data. */
function HomeSubscriptions() {
  const { data: subs, loading, error, retry } = useMiniAppResource<SubSummary[]>('/api/subscriptions')
  const { t, locale } = useI18n()
  if (loading || error || !subs) return <MiniAppReadState error={error} retry={retry} />
  const overview = customerOverview(subs)
  return <section className="tg-account-group"><div className="tg-section-title"><h2>{locale === 'fa' ? 'اشتراک‌های من' : 'My subscriptions'}</h2><Link href="/miniapp/plans">{t.newPlan}</Link></div>
    {overview.attention > 0 && <p className="card p-3 text-sm mb-4" role="status">{locale === 'fa' ? 'برخی اشتراک‌ها به تمدید یا بررسی حجم نیاز دارند.' : 'Some subscriptions need renewal or data review.'}</p>}
    {subs.length ? <div className="sub-list">{sortCustomerSubscriptions(subs).map(sub => <SubscriptionRow key={sub.id} sub={sub} compact />)}</div> : <p className="card muted">{t.noSubs}</p>}
  </section>
}
