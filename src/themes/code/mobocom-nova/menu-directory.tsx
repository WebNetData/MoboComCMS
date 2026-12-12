'use client'

import { useId, useRef, useState, type CSSProperties } from 'react'
import { Link, ThemeIcon, ThemeNavigationIcon, type PublicMenuLink } from '@/themes/sdk/client'
import { currentFor } from './header-menu'
import MenuSearch, { MenuEntryLabel } from './menu-search'

type Props = { links: PublicMenuLink[]; path: string; fa: boolean }

export default function MenuDirectory({ links, path, fa }: Props) {
  const [selected, setSelected] = useState<number | null>(() => {
    const index = links.findIndex(link => link.children?.length && currentFor(path, link.href))
    return index < 0 ? null : index
  })
  const rail = useRef<HTMLUListElement>(null)
  const heading = useId()
  const content = useId()
  const active = selected === null ? undefined : links[selected]
  const railLabel = fa ? 'گروه‌های منو' : 'Menu groups'
  const allLabel = fa ? 'همهٔ پیوندها' : 'All links'
  const openGroup = (index: number) => {
    rail.current?.querySelector<HTMLButtonElement>(`[data-group-index="${index}"]`)?.focus()
    setSelected(index)
  }

  return <MenuSearch links={links} path={path} fa={fa}>
    <div className="nova-directory-workspace">
      <ul className="nova-directory-rail" ref={rail} aria-label={railLabel}>
        <li><button type="button" aria-controls={content} aria-pressed={!active} onClick={() => setSelected(null)}>
          <ThemeIcon name="grid" size={17} /><span>{allLabel}</span>
        </button></li>
        {links.map((link, index) => !!link.children?.length && <li key={link.id || index}>
          <button type="button" data-group-index={index} aria-controls={content} aria-pressed={selected === index} onClick={() => setSelected(index)}>
            <span className="nova-rail-icon" aria-hidden="true"><ThemeNavigationIcon name={link.icon || 'layers'} size={17} /></span>
            <span>{link.label}</span>
            <ThemeIcon name="chevron" size={14} className="nova-menu-next" />
          </button>
        </li>)}
      </ul>
      <section className="nova-directory-body" id={content} aria-labelledby={heading}>
        {active ? <>
          <div className="nova-directory-group-head">
            <div>
              <h3 id={heading}>{active.label}</h3>
              {active.description && <p>{active.description}</p>}
            </div>
            {active.href !== '#' && <Link className="nova-directory-group-link" href={active.href}>
              {fa ? 'ورود به بخش' : 'Open section'}<ThemeIcon name="chevron" size={14} className="nova-menu-next" />
            </Link>}
          </div>
          <div style={{ '--nova-menu-columns': active.menuColumns ?? 2 } as CSSProperties}>
            <MenuColumns links={active.children ?? []} path={path} />
          </div>
        </> : <>
          <h3 id={heading} className="sr-only">{allLabel}</h3>
          <ul className="nova-directory-overview">
            {links.map((link, index) => {
              const label = fa ? `زیرمنوی ${link.label}` : `${link.label} submenu`
              if (link.href === '#' && !link.children?.length) return null
              return <li key={link.id || index} data-nova-destination={link.href}>
                {link.href === '#'
                  ? <button className="nova-directory-entry" type="button" onClick={() => openGroup(index)}><MenuEntryLabel link={link} /><ThemeIcon name="chevron" size={14} className="nova-menu-next" /></button>
                  : <>
                    <Link className="nova-directory-entry" href={link.href} aria-current={currentFor(path, link.href)}>
                      <MenuEntryLabel link={link} />
                    </Link>
                    {!!link.children?.length && <button className="nova-directory-expand" type="button" aria-label={label} onClick={() => openGroup(index)}>
                      <ThemeIcon name="chevron" size={14} className="nova-menu-next" />
                    </button>}
                  </>}
              </li>
            })}
          </ul>
        </>}
      </section>
    </div>
  </MenuSearch>
}

export function BranchDeck({ link, path, fa }: { link: PublicMenuLink; path: string; fa: boolean }) {
  const links = link.children ?? []
  return <MenuSearch links={links} path={path} fa={fa}>
    <div className="nova-branch-workspace" data-nova-destination={link.href}>
      <aside className="nova-branch-identity" aria-label={link.label}>
        <ThemeNavigationIcon name={link.icon || 'layers'} size={36} />
        <span>{link.label}</span>
        {link.description && <p>{link.description}</p>}
      </aside>
      <div className="nova-branch-links" style={{ '--nova-menu-columns': link.menuColumns ?? 3 } as CSSProperties}>
        <MenuColumns links={links} path={path} />
      </div>
    </div>
  </MenuSearch>
}

function MenuColumns({ links, path, nested = false }: { links: PublicMenuLink[]; path: string; nested?: boolean }) {
  return <ul className={nested ? 'nova-directory-nested' : 'nova-directory-columns'}>
    {links.map((link, index) => <li key={link.id || index}>
      {link.href === '#'
        ? <div className="nova-directory-entry"><MenuEntryLabel link={link} /></div>
        : <Link className="nova-directory-entry" href={link.href} aria-current={currentFor(path, link.href)}><MenuEntryLabel link={link} /></Link>}
      {!!link.children?.length && <MenuColumns links={link.children} path={path} nested />}
    </li>)}
  </ul>
}
