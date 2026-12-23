'use client'
import { sectionNameNow } from '@/shared/site/section-names'

import '../account-design.css'
import './account-command.css'
import { useEffect, useRef, useState } from 'react'
import { useSession, signOut } from 'next-auth/react'
import Link from '@/components/AppLink'
import { usePathname } from '@/platform/routing/navigation'
import { useI18n } from '@/i18n/LocaleProvider'
import ThemeLangControls from '@/components/ThemeLangControls'
import { getCookie } from '@/platform/browser/preferences'
import { useSite } from '@/components/site/SiteProvider'
import { PluginOutlet } from '@/plugins/registry'
import Icon from '@/components/site/Icon'
import BrandLockup from '@/components/site/SiteLogo'
import NotificationCount from '@/components/NotificationCount'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import ShellNav, { useShellGroups, type ShellGroup } from '@/components/shell/ShellNav'
import AccountCommandNavigation, { type AccountSearchHandle } from './AccountCommandNavigation'
import AccountCommandSidebar from './AccountCommandSidebar'
import { useAccountCommandTheme } from './use-account-command-theme'

export default function AccountShell({ children }: { children: React.ReactNode }) {
  const site = useSite()
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const { t, locale } = useI18n()
  // Without the VPN module the account area is about orders, wallet and VIP.
  const formsOn = useModuleEnabled('forms')
  const vpnOn = useModuleEnabled('vpn')
  const storeOn = useModuleEnabled('store')
  const gamesOn = useModuleEnabled('games')
  const musicOn = useModuleEnabled('music')
  const promptsOn = useModuleEnabled('prompt-master')
  const reviewsOn = useModuleEnabled('reviews')
  const journalOn = useModuleEnabled('journal')
  const adsOn = useModuleEnabled('ads')
  const repoOn = useModuleEnabled('repository')
  // The customer club is offered only while the shop runs it.
  const [clubOn, setClubOn] = useState(false)
  const communityOn = useModuleEnabled('community')
  const paywallOn = useModuleEnabled('paywall')
  const marketplaceOn = useModuleEnabled('marketplace')
  const theme = getCookie('theme') || 'dark'
  const [open, setOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const commandDialog = useRef<HTMLDialogElement>(null)
  const accountSearch = useRef<AccountSearchHandle>(null)
  const commandTheme = useAccountCommandTheme()
  const groupsState = useShellGroups('mobocom.account.menu')
  const commandGroupsState = useShellGroups('mobocom.account.command.menu')

  useEffect(() => {
    if (!open || commandTheme) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        menuButton.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, commandTheme])

  useEffect(() => {
    if (!commandTheme || !commandOpen) return
    const mobile = window.matchMedia('(max-width: 1020px)')
    const closeOnDesktop = () => { if (!mobile.matches) commandDialog.current?.close() }
    mobile.addEventListener('change', closeOnDesktop)
    return () => mobile.removeEventListener('change', closeOnDesktop)
  }, [commandTheme, commandOpen])

  useEffect(() => {
    if (status !== 'authenticated' || !storeOn) return
    let active = true
    fetch('/api/store/club', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (active) setClubOn(Boolean(d?.enabled)) }).catch(() => null)
    return () => { active = false }
  }, [status, storeOn])

  useEffect(() => {
    if (status === 'unauthenticated') window.location.href = '/login?next=/dashboard'
  }, [status])

  // Members with missing required details finish them first (admin-defined fields).
  useEffect(() => {
    if (status !== 'authenticated') return
    let active = true
    fetch('/api/profile/completion', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((data) => {
      if (active && data?.needsCompletion) window.location.replace(`/welcome?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
    }).catch(() => null)
    return () => { active = false }
  }, [status])

  const L = (fa: string, en: string) => (locale === 'fa' ? fa : en)
  // Section groups carry the names the owner set in Admin › sections.
  const promptsName = sectionNameNow('prompt-master', locale === 'fa', { fa: 'پرامپت مستر', en: 'Prompt Master' })
  // The account menu, by what a member comes here to do: buy and pay, their own things, people, tools, help.
  // Every entry keeps its address and its module switch; only the grouping and the order are presentation.
  const NAV_GROUPS: ShellGroup[] = ([
    { id: 'home', flat: true, title: vpnOn ? L('اشتراک‌ها', 'Subscriptions') : L('پیشخوان', 'Overview'), icon: vpnOn ? 'devices' : 'home',
      items: [{ href: '/dashboard', label: vpnOn ? t.mySubs : L('پیشخوان', 'Overview'), icon: vpnOn ? 'devices' : 'home', exact: true }] },
    { id: 'shopping', caption: L('حساب من', 'My account'), title: L('خرید و پرداخت', 'Orders & billing'), icon: 'bag', items: [
      { href: '/dashboard/order', label: L('سفارش جدید', 'Order services'), icon: 'plus' },
      { href: '/dashboard/orders', label: t.myOrders, icon: 'cart' },
      { href: '/dashboard/invoices', label: t.myInvoices, icon: 'receipt' },
      { href: '/dashboard/wallet', label: t.wallet, icon: 'wallet' },
      { href: '/dashboard/content-requests', label: L('درخواست کالا و محتوا', 'Product & content requests'), icon: 'search' },
      ...(formsOn || storeOn ? [{ href: '/dashboard/requests', label: L('درخواست‌های من', 'My requests'), icon: 'receipt' }] : []),
      ...(paywallOn || storeOn ? [{ href: '/dashboard/purchases', label: L('محصولات و محتوای خریداری‌شده', 'Purchased products & content'), icon: 'lock' }] : []),
      ...(storeOn ? [{ href: '/dashboard/addresses', label: L('آدرس‌های ارسال', 'Shipping addresses'), icon: 'pin' }, { href: '/dashboard/service-destinations', label: L('مقصدهای ذخیره‌شده', 'Saved destinations'), icon: 'user' }, { href: '/dashboard/gift-cards', label: L('کارت هدیه', 'Gift cards'), icon: 'gift' }] : []),
      ...(storeOn && clubOn ? [{ href: '/dashboard/club', label: L('باشگاه مشتریان', 'Customer club'), icon: 'crown' }] : []),
      ...(repoOn ? [{ href: '/dashboard/licenses', label: L('اشتراک و لایسنس‌ها', 'Subscriptions & licenses'), icon: 'key' }] : []),
    ] },
    { id: 'mine', title: L('محتوای من', 'My things'), icon: 'bookmark', items: [
      ...(gamesOn || musicOn || reviewsOn || promptsOn ? [{ href: '/dashboard/library', label: L('کتابخانهٔ من', 'My library'), icon: 'book' }] : []),
      ...(promptsOn ? [{ href: '/dashboard/prompts', label: L(`${promptsName} من`, `My ${promptsName}`), icon: 'sparkles' }] : []),
      ...(gamesOn ? [{ href: '/dashboard/games', label: L('کتابخانهٔ بازی', 'Game library'), icon: 'gamepad' }] : []),
      { href: '/dashboard/collections', label: L('مجموعه‌های من', 'My collections'), icon: 'folder' },
      ...(reviewsOn || storeOn || journalOn ? [{ href: '/dashboard/reviews', label: L('نظرهای من', 'My reviews'), icon: 'star' }] : []),
      { href: '/dashboard/activity', label: L('فعالیت‌ها و دستاوردها', 'Activity and achievements'), icon: 'activity' },
      { href: '/dashboard/recent', label: L('اخیراً مشاهده‌شده', 'Recently viewed'), icon: 'clock' },
    ] },
    { id: 'people', title: L('جامعه', 'Community'), icon: 'users', items: [
      ...(communityOn ? [{ href: '/feed', label: L('تازه‌ها (فید)', 'Feed'), icon: 'rss' }] : []),
      { href: '/dashboard/public-profile', label: L('تصویر و پروفایل من', 'My picture & profile'), icon: 'user' },
      { href: '/dashboard/referrals', label: L('دعوت از دوستان', 'Invite friends'), icon: 'link' },
    ] },
    { id: 'tools', title: L('ابزارها', 'Tools'), icon: 'bolt', items: [
      ...(adsOn ? [{ href: '/dashboard/ads', label: L('تبلیغات من', 'My advertising'), icon: 'megaphone' }] : []),
    ] },
    { id: 'support', caption: L('پشتیبانی و تنظیمات', 'Support & settings'), title: L('پیام‌ها و پشتیبانی', 'Messages & support'), icon: 'lifebuoy', items: [
      { href: '/dashboard/notifications', label: L('اعلان‌ها', 'Notifications'), icon: 'bell', badge: <NotificationCount /> },
      { href: '/dashboard/tickets', label: t.supportCenter, icon: 'ticket' },
    ] },
    { id: 'settings', flat: true, title: L('تنظیمات حساب', 'Account settings'), icon: 'sliders', items: [{ href: '/dashboard/profile', label: L('تنظیمات حساب', 'Account settings'), icon: 'sliders' }] },
  ] as ShellGroup[]).filter((group) => group.items.length)

  const isAdmin = ((session as any)?.user?.role ?? (session as any)?.role) === 'ADMIN'
  const [isReseller, setIsReseller] = useState(false)
  // The session token keeps the name from sign-in; the account's current name wins.
  const [profileName, setProfileName] = useState('')
  useEffect(() => {
    if (status !== 'authenticated') return
    fetch('/api/profile', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => setProfileName(String(d?.name || ''))).catch(() => null)
  }, [status, pathname])

  // resellers get a link to their own panel
  useEffect(() => {
    if (status !== 'authenticated') return
    fetch('/api/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setIsReseller(Boolean(d?.isReseller)))
      .catch(() => setIsReseller(false))
  }, [status])

  // Refreshing the session must not discard an editor's local draft.
  if (!session) {
    return <div className="container py-20 text-center muted">{t.loading}</div>
  }

  const displayName = profileName || session?.user?.name || ''
  const initial = (displayName || session?.user?.email || '?').charAt(0).toUpperCase()
  // A page is current at its own address and below it, never at a sibling that only shares the start (/dashboard/order vs /dashboard/orders).
  const isOn = (href: string, exact?: boolean) => pathname === href || (!exact && pathname.startsWith(`${href}/`))
  // The deepest matching menu entry names the current page in the top bar.
  const current = NAV_GROUPS.flatMap((group) => group.items.map((item) => ({ ...item, group: group.flat ? '' : group.title })))
    .filter((item) => isOn(item.href, item.exact))
    .sort((a, b) => b.href.length - a.href.length)[0]

  // Ways out of the account area: the panels this member also has, and the shop.
  const OUTSIDE = ['/seller', '/reseller', '/admin', '/plans', '/products']
  const shortcuts: ShellGroup = { id: 'shortcuts', caption: L('میان‌برها', 'Shortcuts'), title: L('پنل‌های دیگر', 'Other panels'), icon: 'external', items: [
    ...(marketplaceOn && storeOn ? [{ href: '/seller', label: L('پنل فروشندگی', 'Seller panel'), icon: 'store' }] : []),
    ...(isReseller ? [{ href: '/reseller', label: t.resellerPanel, icon: 'users' }] : []),
    ...(isAdmin ? [{ href: '/admin', label: t.admin, icon: 'shield' }] : []),
    ...(vpnOn ? [{ href: '/plans', label: t.browsePlans, icon: 'globe' }] : storeOn ? [{ href: '/products', label: L('فروشگاه', 'Shop'), icon: 'bag' }] : []),
  ] }
  const navLinks = <ShellNav groups={[...NAV_GROUPS, shortcuts]} isOn={(href, exact) => !OUTSIDE.includes(href) && isOn(href, exact)} choice={groupsState.choice} onToggle={groupsState.toggle} onNavigate={() => setOpen(false)} openByDefault itemIcons shown={open} />
  const commandMenu = {
    groups: [...NAV_GROUPS, shortcuts], current: current?.href, ltr: locale !== 'fa',
    choice: commandGroupsState.choice, onToggle: commandGroupsState.toggle,
    brand: site.brand, name: displayName, initial, avatar: session.user?.image,
    logoutLabel: t.logout, onLogout: () => { void signOut({ callbackUrl: '/' }) },
  }
  const closeCommandMenu = () => commandDialog.current?.close()

  function toggleMenu() {
    if (!commandTheme) {
      setOpen(value => !value)
      return
    }
    const dialog = commandDialog.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-menu-close]')?.focus()
    setCommandOpen(true)
  }

  return (
    <div className="app-shell user-shell member-shell">
      {commandTheme ? <aside className="ac-sidebar ac-sidebar-desktop"><AccountCommandSidebar {...commandMenu} /></aside> : <aside className="side">
        <Link href="/" className="side-brand">
          <BrandLockup />
        </Link>
        <nav className="side-nav" aria-label={t.myPanel}>{navLinks}</nav>

        <div className="side-foot ws-foot">
          <Link href="/dashboard/profile" className="side-user">
            <span className="avatar" style={{ background: 'var(--primary)' }}>{session?.user?.image ? <img src={session.user.image} alt="" /> : initial}</span>
            <span className="min-w-0 ws-who">
              <span className="font-semibold text-sm truncate">{displayName || '—'}</span>
              <span className="muted text-xs truncate" dir="ltr">{session?.user?.email}</span>
            </span>
          </Link>
          <button type="button" onClick={() => signOut({ callbackUrl: '/' })} className="ws-out" aria-label={t.logout} title={t.logout}><Icon name="logout" size={18} /></button>
        </div>
      </aside>}

      <div className="flex-1 min-w-0">
        <div className="mobile-bar">
          <Link href="/" className="side-brand" style={{ padding: 0 }}>
            <BrandLockup />
          </Link>
          <div className="flex items-center gap-2">
            {commandTheme && <button className="icon-btn ac-mobile-search" type="button" aria-haspopup="dialog" aria-label={L('جست‌وجو در حساب', 'Find an account page')} onClick={() => accountSearch.current?.show()}><Icon name="search" size={20} /></button>}
            <ThemeLangControls locale={locale} theme={theme} />
            <button ref={menuButton} className="icon-btn" aria-label={commandTheme || !open ? L('باز کردن منو', 'Open menu') : L('بستن منو', 'Close menu')} aria-haspopup={commandTheme ? 'dialog' : undefined} aria-expanded={commandTheme ? commandOpen : open} aria-controls="dashboard-mobile-navigation" onClick={toggleMenu}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d={open && !commandTheme ? 'M6 6l12 12M6 18 18 6' : 'M4 6h16M4 12h16M4 18h16'} /></svg></button>
          </div>
        </div>
        {commandTheme ? <dialog id="dashboard-mobile-navigation" ref={commandDialog} className="ac-sidebar ac-sidebar-dialog" aria-label={L('منوی حساب کاربری', 'Account menu')} onClose={() => setCommandOpen(false)} onClick={event => {
          if (event.target !== event.currentTarget) return
          const bounds = event.currentTarget.getBoundingClientRect()
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeCommandMenu()
        }}>
          <AccountCommandSidebar {...commandMenu} onClose={closeCommandMenu} visible={commandOpen} />
        </dialog> : <nav id="dashboard-mobile-navigation" className="mobile-drawer" hidden={!open} aria-label={t.myPanel}>{navLinks}<button onClick={() => signOut({ callbackUrl: '/' })} className="side-link mobile-logout">{t.logout}</button></nav>}

        <header className="dash-top">
          <nav className="dash-crumbs" aria-label={locale === 'fa' ? 'مسیر صفحه' : 'Breadcrumb'}>
            <span className="ac17-context-icon" aria-hidden="true"><Icon name={current?.icon || 'grid'} size={21} /></span>
            <Link href="/dashboard">{locale === 'fa' ? 'حساب کاربری' : 'Account'}</Link>
            {current && current.href !== '/dashboard' && <>{current.group && <><span aria-hidden="true">/</span><span className="dash-crumb-group">{current.group}</span></>}<span aria-hidden="true">/</span><b aria-current="page">{current.label}</b></>}
          </nav>
          <div className="dash-top-actions">
            <AccountCommandNavigation ref={accountSearch} groups={NAV_GROUPS} current={current?.href} ltr={locale !== 'fa'} menuOpen={commandOpen} />
            <Link href="/dashboard/wallet" className="ac17-top-wallet"><Icon name="wallet" size={18} />{L('کیف پول', 'Wallet')}</Link>
            <Link href="/" className="dash-top-link"><Icon name="globe" size={17} /> {locale === 'fa' ? 'مشاهدهٔ سایت' : 'View site'}</Link>
            <ThemeLangControls locale={locale} theme={theme} />
            <Link href="/dashboard/notifications" className="dash-top-icon"><span className="sr-only">{locale === 'fa' ? 'اعلان‌ها' : 'Notifications'}</span><Icon name="bell" size={19} /><NotificationCount /></Link>
            <Link href="/dashboard/profile" className="dash-top-user" aria-label={locale === 'fa' ? 'تنظیمات حساب' : 'Account settings'}><span className="avatar">{session?.user?.image ? <img src={session.user.image} alt="" /> : initial}</span></Link>
          </div>
        </header>
        <main className="app-main"><PluginOutlet slot="dashboard.top" site={site} locale={locale}/>{children}<PluginOutlet slot="dashboard.bottom" site={site} locale={locale}/></main>
      </div>
    </div>
  )
}
