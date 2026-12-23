import { useEffect, useRef, useState } from 'react'
import { usePathname } from '@/platform/routing/navigation'
import {
  Link, localizeMenu, ThemeIcon, ThemeLangControls, ThemeNavigationBranch, ThemePluginOutlet, ThemeSiteSearch,
  useThemeI18n, useThemeMenuLocale, useThemeModuleEnabled, useThemeSession, useThemeSite, type PublicMenuLink,
} from '@/themes/sdk/client'
import type { ThemeHeaderProps } from '@/themes/types'
import Brand from './brand'
import CartPreview from './cart-preview'

const primary = new Set(['/', '/products', '/cloud', '/blog', '/music', '/cinema', '/games', '/software', '/forum'])

export default function Header({ theme, navPages, breadcrumbs }: ThemeHeaderProps) {
  const site = useThemeSite()
  const { locale } = useThemeI18n()
  const menuLocale = useThemeMenuLocale(locale)
  const { data: session } = useThemeSession()
  const path = usePathname()
  const drawer = useRef<HTMLDialogElement>(null)
  const [ready, setReady] = useState(false)
  const store = useThemeModuleEnabled('store')
  const favorites = useThemeModuleEnabled('reviews')
  const fa = locale === 'fa'
  const close = () => drawer.current?.close()
  useEffect(() => { setReady(true) }, [])
  const links: PublicMenuLink[] = [
    ...localizeMenu(site.navigation, menuLocale),
    ...(navPages || []).map(page => ({ href: `/p/${page.slug}`, label: fa ? page.title : page.titleEn || page.title })),
  ]
  const rest = links.filter(link => !primary.has(link.href))
  const current = links.filter(link => path === link.href || (link.href !== '/' && path.startsWith(link.href + '/')))
    .sort((a, b) => b.href.length - a.href.length)[0]
  const menuItem = (link: PublicMenuLink, inline = false) => <ThemeNavigationBranch key={link.id || link.href} link={link} inline={inline} onNavigate={inline ? close : undefined}>
    <Link href={link.href} aria-current={current === link ? (path === link.href ? 'page' : 'location') : undefined} onClick={inline ? close : undefined}>{link.label}</Link>
  </ThemeNavigationBranch>

  return <>
    <a className="m9-skip" href="#main-content" onClick={event => {
      const main = document.querySelector<HTMLElement>('#main-content, main')
      if (!main) return
      event.preventDefault()
      if (!main.hasAttribute('tabindex')) main.tabIndex = -1
      main.focus()
      main.scrollIntoView({ block: 'start' })
    }}>{fa ? 'رفتن به محتوای اصلی' : 'Skip to content'}</a>
    <div className="m9-announcement"><ThemePluginOutlet slot="site.before-header" site={site} locale={locale} /></div>
    <header className="m9-site-head">
      <div className="m9-wrap m9-head-inner">
        <Brand />
        <nav className="m9-nav" aria-label={fa ? 'ناوبری اصلی' : 'Main navigation'}>
          {links.filter(link => primary.has(link.href)).map(link => menuItem(link))}
          {rest.length > 0 && <ThemeNavigationBranch link={{ href: '#', label: fa ? 'بیشتر' : 'More', children: rest }}>
            <span className="m9-more">{fa ? 'بیشتر' : 'More'}</span>
          </ThemeNavigationBranch>}
        </nav>
        <div className="m9-head-actions">
          <ThemeSiteSearch className="m9-icon-action m9-search-trigger" />
          <ThemeLangControls locale={locale} theme={theme} compact />
          <ThemePluginOutlet slot="site.header-actions" site={site} locale={locale} />
          <Link className="m9-icon-action m9-account" href={session?.user ? '/dashboard' : '/login'} aria-label={fa ? 'حساب کاربری' : 'Account'}><ThemeIcon name="user" size={19} /></Link>
          {favorites && <Link className="m9-icon-action m9-favorites" href="/favorites" aria-label={fa ? 'علاقه‌مندی‌ها' : 'Favorites'}><ThemeIcon name="heart" size={19} /></Link>}
          {store && <CartPreview locale={locale} />}
          <button type="button" className="m9-icon-action m9-menu-open" disabled={!ready} aria-label={fa ? 'باز کردن منو' : 'Open menu'} aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><ThemeIcon name="menu" size={20} /></button>
        </div>
      </div>
    </header>
    <dialog ref={drawer} className="m9-drawer m9-menu" aria-labelledby="m9-menu-title" onClick={event => { if (event.target === event.currentTarget) close() }}>
      <div className="m9-drawer-inner">
        <div className="m9-drawer-head"><h2 id="m9-menu-title">{fa ? 'منوی موبوکام' : 'MoboCom menu'}</h2><form method="dialog"><button type="submit" className="m9-icon-action" aria-label={fa ? 'بستن منو' : 'Close menu'}><ThemeIcon name="close" size={18} /></button></form></div>
        <nav className="m9-drawer-body m9-menu-links" aria-label={fa ? 'ناوبری موبایل' : 'Mobile navigation'}>{links.map(link => menuItem(link, true))}
          {favorites && <Link href="/favorites" onClick={close}>{fa ? 'علاقه‌مندی‌ها' : 'Favorites'}</Link>}
        </nav>
        <div className="m9-drawer-foot"><Link href={session?.user ? '/dashboard' : '/login'} className="m9-button m9-primary" onClick={close}>{session?.user ? (fa ? 'پنل کاربری' : 'My account') : (fa ? 'ورود / ثبت‌نام' : 'Sign in / Register')}</Link></div>
      </div>
    </dialog>
    {breadcrumbs?.length ? <nav className="m9-wrap m9-crumbs" aria-label={fa ? 'مسیر صفحه' : 'Breadcrumbs'}>
      {breadcrumbs.map(item => item.href ? <Link key={item.href} href={item.href}>{item.label}</Link> : <span key={item.label} aria-current="page">{item.label}</span>)}
    </nav> : null}
    <ThemePluginOutlet slot="site.after-header" site={site} locale={locale} />
  </>
}
