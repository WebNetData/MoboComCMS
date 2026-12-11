import { useEffect, useRef } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { ShellGroup, ShellItem } from '@/components/shell/ShellNav'

const primary = [
  ['/dashboard', 'خلاصهٔ حساب', 'Account at a glance', 'grid'],
  ['/dashboard/orders', 'پیگیری خریدها', 'Track your purchases', 'bag'],
  ['/dashboard/purchases', 'محتوای خریداری‌شده', 'Your purchased content', 'key'],
  ['/dashboard/wallet', 'موجودی و تراکنش‌ها', 'Balance and transactions', 'wallet'],
  ['/dashboard/tickets', 'ثبت و پیگیری درخواست‌ها', 'Open and track tickets', 'lifebuoy'],
  ['/dashboard/library', 'علاقه‌مندی‌ها و ذخیره‌شده‌ها', 'Favorites and saved items', 'heart'],
] as const
const profilePath = '/dashboard/profile'

type Props = {
  groups: ShellGroup[]
  current?: string
  ltr: boolean
  brand: string
  name: string
  initial: string
  avatar?: string | null
  logoutLabel: string
  onLogout: () => void
  onClose?: () => void
  visible?: boolean
}

export default function AccountCommandSidebar({ groups, current, ltr, brand, name, initial, avatar, logoutLabel, onLogout, onClose, visible = true }: Props) {
  const nav = useRef<HTMLElement>(null)
  const L = (fa: string, en: string) => ltr ? en : fa
  const links = groups.flatMap(group => group.items)
  const featured = primary.flatMap(([href, fa, en, icon]) => {
    const item = links.find(link => link.href === href)
    if (!item) return []
    const label = href === '/dashboard/purchases' ? L('محصولات دیجیتال', 'Digital products') : item.label
    return [{ ...item, icon, label, subtitle: L(fa, en) }]
  })
  const settings = links.find(item => item.href === profilePath)
  const featuredPaths = new Set(featured.map(item => item.href).concat(profilePath))
  const more = groups.flatMap(group => {
    const items = group.items.filter(item => !featuredPaths.has(item.href))
    return items.length ? [{ ...group, items }] : []
  })
  const moreActive = more.some(group => group.items.some(item => item.href === current))

  useEffect(() => {
    const column = nav.current
    const active = column?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!visible || !column || !active) return
    const frame = column.getBoundingClientRect()
    const row = active.getBoundingClientRect()
    if (row.top < frame.top || row.bottom > frame.bottom) column.scrollTop += row.top - frame.top - 10
  }, [current, visible])

  function row(item: ShellItem, subtitle?: string) {
    return <Link key={item.href} href={item.href} className="ac-menu-row" aria-current={current === item.href ? 'page' : undefined} onClick={onClose}>
      <span className="ac-menu-icon"><Icon name={item.icon} size={19} /></span>
      <span className="ac-menu-label"><b>{item.label}</b>{subtitle && <small>{subtitle}</small>}</span>
      {item.badge}
    </Link>
  }

  return <>
    <header className="ac-sidebar-header">
      <Link href="/dashboard" className="ac-sidebar-brand" onClick={onClose}>
        <span className="ac-brand-mark"><img src="/pwa-icon/180" width={36} height={36} alt="" /></span>
        <span><b>{brand}</b><small>{L('مرکز حساب کاربری', 'Account center')}</small></span>
      </Link>
      {onClose && <button type="button" className="ac-sidebar-button" aria-label={L('بستن منو', 'Close menu')} onClick={onClose} data-menu-close><Icon name="close" size={20} /></button>}
    </header>
    <div className="ac-sidebar-session">
      <span className="ac-session-dot" aria-hidden="true" />
      <span><b>{L('وارد حساب شده‌اید', 'Signed in')}</b><small>{L('مدیریت خریدها و خدمات شما', 'Manage your purchases and services')}</small></span>
    </div>
    <nav ref={nav} className="ac-sidebar-nav" aria-label={L('منوی حساب کاربری', 'Account navigation')}>
      <p className="ac-sidebar-label">{L('مدیریت حساب', 'Manage account')}</p>
      {featured.map(item => row(item, item.subtitle))}
      <p className="ac-sidebar-label">{L('تنظیمات', 'Settings')}</p>
      {settings && row(settings, L('پروفایل و امنیت حساب', 'Profile and account security'))}
      {more.length > 0 && <details className="ac-sidebar-more" open={moreActive || undefined}>
        <summary className="ac-menu-row"><span className="ac-menu-icon"><Icon name="layers" size={19} /></span><span className="ac-menu-label"><b>{L('امکانات بیشتر', 'More account pages')}</b></span><Icon name="chevron" size={16} className="ac-more-arrow" /></summary>
        {more.map(group => <div key={group.id} className="ac-more-group"><p className="ac-sidebar-label">{group.title}</p>{group.items.map(item => row(item))}</div>)}
      </details>}
    </nav>
    <footer className="ac-sidebar-profile">
      <Link href={profilePath} className="ac-profile-link" onClick={onClose}>
        <span className="ac-profile-avatar">{avatar ? <img src={avatar} alt="" /> : initial}</span>
        <span className="ac-menu-label"><b>{name || L('حساب من', 'My account')}</b><small>{L('مشاهدهٔ پروفایل', 'View profile')}</small></span>
      </Link>
      <button type="button" className="ac-sidebar-button" onClick={onLogout} aria-label={logoutLabel} title={logoutLabel}><Icon name="logout" size={18} /></button>
    </footer>
  </>
}
