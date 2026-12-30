'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import { useSite } from '@/components/site/SiteProvider'
import NavigationBranch from '@/components/site/NavigationBranch'
import NavigationIcon from '@/components/site/NavigationIcon'
import { useMenuLocale } from '@/i18n/TranslationDocument'
import { useExtensions } from '@/extensions/client/ExtensionProvider'
import { usePathname } from '@/platform/routing/navigation'
import { menuKey, menuLinks, menuSelection, panelTargets, type MenuPanel } from '@/modules/site/domain/builder-menu'
import { keyedItems } from '@/shared/keyed-items'
import styles from './SiteMenu.module.css'

type Props = {
  props: Record<string, string>
  panels: Array<Pick<MenuPanel, 'target' | 'width' | 'after'> & { content: ReactNode }>
  pages: { href: string; label: string }[]
  locale: string
  preview?: boolean
}

export default function SiteMenu({ props, panels, pages, locale, preview }: Props) {
  const site = useSite()
  const links = menuLinks(site, props.menuSource, useExtensions(), useMenuLocale(locale))
  const items = menuSelection(links, props.menuRoot, pages)
  const targets = new Set(panels.length ? panelTargets(items).map(menuKey) : [])
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const id = useId()
  const fa = locale === 'fa'
  const title = (fa ? props.menuTitle : props.menuTitleEn) || props.menuTitle || props.menuTitleEn || (fa ? 'منوی صفحه' : 'Page menu')
  if (!items.length) return preview ? <p role="status">{fa ? 'در این منو پیوند قابل نمایشی وجود ندارد.' : 'No visible links in this menu.'}</p> : null
  return <div className={styles.surface}>
    <nav className={styles.menu} aria-label={title} data-builder-menu={props.menuSource}
      data-collapse={props.menuCollapse} data-layout={props.menuLayout} data-skin={props.menuSkin}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !open || !toggle.current?.getClientRects().length) return
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        toggle.current.focus()
      }}>
      {props.menuBrand !== 'hidden' && <Link href="/" className={styles.brand}><bdi>{site.brand}</bdi></Link>}
      <button type="button" ref={toggle} className={styles.toggle} aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{title}</span>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d={open ? 'M4 4L16 16M16 4L4 16' : 'M2 4H18M2 10H18M2 16H18'} />
        </svg>
      </button>
      <div id={id} className={styles.links}>
        {keyedItems(items, menuKey).map(({ value: item, key }) => {
          const target = menuKey(item)
          const panel = targets.has(target) ? panels.find(entry => entry.target === target) : undefined
          const link = panel ? { ...item, menuDisplay: panel.width } : item
          const standalone = item.href === '#' && !!(panel || item.children?.length)
          return <NavigationBranch key={key} link={link} supplement={panel?.content} supplementAfter={panel?.after}
            inline={props.menuLayout === 'column' || open} onNavigate={() => setOpen(false)}>
            {standalone ? null : <Link className={styles.link} href={item.href} aria-current={pathname === item.href ? 'page' : undefined}
              onClick={() => setOpen(false)}><NavigationIcon name={item.icon} /><bdi>{item.label}</bdi></Link>}
          </NavigationBranch>
        })}
      </div>
    </nav>
  </div>
}
