import { useRef } from 'react'
import { usePathname } from '@/platform/routing/navigation'
import {
  Link, localizeMenu, ThemeIcon, ThemeLangControls, ThemeNavigationBranch, ThemePluginOutlet, ThemeSiteSearch,
  useThemeI18n, useThemeMenuLocale, useThemeModuleEnabled, useThemeSession, useThemeSite, type PublicMenuLink,
} from '@/themes/sdk/client'
import type { ThemeHeaderProps } from '@/themes/types'
import Brand from './brand'
import Cart from './cart'
import Drawer from './drawer'
import { HeaderNavItem, headerMenu } from './header-menu'
import MenuDirectory, { BranchDeck } from './menu-directory'
import MenuSearch from './menu-search'

export default function Header({ theme, navPages, breadcrumbs }: ThemeHeaderProps) {
  const site = useThemeSite()
  const { locale } = useThemeI18n()
  const menuLocale = useThemeMenuLocale(locale)
  const { data: session } = useThemeSession()
  const path = usePathname()
  const menu = useRef<HTMLDialogElement>(null)
  const store = useThemeModuleEnabled('store')
  const search = useThemeModuleEnabled('search')
  const fa = locale === 'fa'
  const closeMenu = () => menu.current?.close()
  const account = session?.user ? '/dashboard' : '/login'
  const accountLabel = session?.user ? (fa ? 'حساب من' : 'My account') : (fa ? 'ورود / ثبت‌نام' : 'Sign in')
  const configured = localizeMenu(site.navigation, menuLocale)
  const configuredPaths = new Set(configured.map(link => link.href))
  const pages = (navPages ?? [])
    .map(page => ({ href: `/p/${page.slug}`, label: fa ? page.title : page.titleEn || page.title }))
    .filter(page => !configuredPaths.has(page.href))
  const { shortcuts, entries } = headerMenu([...configured, ...pages], fa)
  const directory: PublicMenuLink = { href: '#', label: fa ? 'همهٔ بخش‌ها' : 'All sections', icon: 'grid', menuDisplay: 'mega' }

  return <div className="nv-header" data-testid="nova-header">
    <a className="nova-skip" href="#main-content" onClick={event => {
      const main = document.querySelector<HTMLElement>('#main-content, main')
      if (!main) return
      event.preventDefault()
      if (!main.hasAttribute('tabindex')) main.tabIndex = -1
      main.focus()
      main.scrollIntoView({ block: 'start' })
    }}>{fa ? 'رفتن به محتوای اصلی' : 'Skip to content'}</a>
    <div className="nv-announcement"><ThemePluginOutlet slot="site.before-header" site={site} locale={locale} /></div>
    <header className="nv-bar">
      <nav className="nv-width nv-mast" aria-label={fa ? 'ناوبری اصلی' : 'Main navigation'}>
        <button type="button" className="icon-btn nova-menu-trigger" aria-haspopup="dialog"
          aria-label={fa ? 'باز کردن منو' : 'Open menu'} onClick={() => menu.current?.showModal()}>
          <ThemeIcon name="menu" size={22} />
        </button>
        <Brand />
        {!!entries.length && <div className="nv-nav">
          <div className="nova-directory-link">
            <ThemeNavigationBranch link={directory} panelClassName="nova-section-directory"
              panelContent={<MenuDirectory links={entries} path={path} fa={fa} />} />
          </div>
          {shortcuts.slice(0, 5).map(link => <div key={link.id || [link.href, link.label].join('|')} className="nv-shortcut">
            <HeaderNavItem link={link} path={path}
              panel={link.menuDisplay === 'mega' && link.children?.length ? <BranchDeck link={link} path={path} fa={fa} /> : undefined} />
          </div>)}
        </div>}
        <div className="nv-tools">
          {search && <div className="nova-header-search"><ThemeSiteSearch className="nv-find" floating /></div>}
          <div className="nv-prefs"><ThemeLangControls locale={locale} theme={theme} compact /></div>
          <ThemePluginOutlet slot="site.header-actions" site={site} locale={locale} />
          {store && <Cart locale={locale} />}
          <Link className="nv-user" href={account} aria-label={accountLabel}><ThemeIcon name="user" size={19} /><span>{accountLabel}</span></Link>
        </div>
      </nav>
    </header>
    <Drawer dialog={menu} title={fa ? 'منوی موبوکام' : 'MoboCom menu'} close={fa ? 'بستن منو' : 'Close menu'}>
      <nav className="nova-drawer-body nova-menu-links" aria-label={fa ? 'ناوبری موبایل' : 'Mobile navigation'}>
        {entries.length > 0 && <MenuSearch links={entries} path={path} fa={fa} onNavigate={closeMenu}>
          <ul className="nova-drawer-links">
            {entries.map(link => <li key={link.id || [link.href, link.label].join('|')}><HeaderNavItem link={link} path={path} inline close={closeMenu} /></li>)}
          </ul>
        </MenuSearch>}
      </nav>
      <div className="nova-drawer-foot">
        <ThemeLangControls locale={locale} theme={theme} compact />
        <Link className="btn btn-primary" href={account} onClick={closeMenu}>{accountLabel}</Link>
      </div>
    </Drawer>
    {!!breadcrumbs?.length && <nav className="nv-width nova-breadcrumbs" aria-label={fa ? 'مسیر صفحه' : 'Breadcrumbs'}>
      <ol>{breadcrumbs.map(item => <li key={item.href || item.label}>
        {item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
      </li>)}</ol>
    </nav>}
    <ThemePluginOutlet slot="site.after-header" site={site} locale={locale} />
  </div>
}
