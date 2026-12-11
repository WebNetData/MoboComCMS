import { Fragment, useEffect, useId, useRef } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { ShellGroup, ShellItem } from '@/components/shell/ShellNav'

const profilePath = '/dashboard/profile'
const servicePaths = new Set([
  '/dashboard/content-requests',
  '/dashboard/requests',
  '/dashboard/addresses',
  '/dashboard/service-destinations',
  '/dashboard/gift-cards',
  '/dashboard/club',
])

function commandMenuGroups(groups: ShellGroup[], servicesTitle: string): ShellGroup[] {
  return groups.flatMap(group => {
    if (group.id !== 'shopping') return [group]
    return [
      { ...group, items: group.items.filter(item => !servicePaths.has(item.href)) },
      { id: 'services', title: servicesTitle, icon: 'layers', items: group.items.filter(item => servicePaths.has(item.href)) },
    ]
  }).filter(group => group.items.length > 0)
}

type Props = {
  groups: ShellGroup[]
  current?: string
  choice: Readonly<Record<string, boolean>>
  onToggle: (id: string, open: boolean) => void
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

export default function AccountCommandSidebar({ groups, current, choice, onToggle, ltr, brand, name, initial, avatar, logoutLabel, onLogout, onClose, visible = true }: Props) {
  const nav = useRef<HTMLElement>(null)
  const navId = useId()
  const L = (fa: string, en: string) => ltr ? en : fa
  const menu = commandMenuGroups(groups, L('خدمات و درخواست‌ها', 'Services & requests'))

  useEffect(() => {
    const column = nav.current
    const active = column?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!visible || !column || !active?.getClientRects().length) return
    const frame = column.getBoundingClientRect()
    const row = active.getBoundingClientRect()
    if (row.top < frame.top || row.bottom > frame.bottom) column.scrollTop += row.top - frame.top - 10
  }, [current, visible, choice])

  function row(item: ShellItem, nested = false) {
    const label = item.href === '/dashboard/purchases' ? L('محصولات دیجیتال', 'Digital products') : item.label
    return <Link href={item.href} className="ac-menu-row" aria-current={current === item.href ? 'page' : undefined} onClick={onClose}>
      <span className="ac-menu-icon"><Icon name={item.icon} size={nested ? 16 : 19} /></span>
      <b className="ac-menu-label">{label}</b>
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
      {menu.map(group => {
        const active = group.items.some(item => item.href === current)
        const open = choice[group.id] ?? active
        const id = `${navId}-${group.id}`
        return <Fragment key={group.id}>
          {group.caption && <p className="ac-sidebar-label">{group.caption}</p>}
          {group.flat ? row(group.items[0]) : <div className="ac-menu-group" data-current={active || undefined}>
            <button type="button" className="ac-menu-row ac-menu-toggle" aria-expanded={open} aria-controls={id} onClick={() => onToggle(group.id, !open)}>
              <span className="ac-menu-icon"><Icon name={group.icon} size={19} /></span>
              <b className="ac-menu-label">{group.title}</b><Icon name="chevron" size={16} className="ac-menu-chevron" />
            </button>
            <ul id={id} className="ac-menu-children" hidden={!open}>
              {group.items.map(item => <li key={item.href}>{row(item, true)}</li>)}
            </ul>
          </div>}
        </Fragment>
      })}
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
