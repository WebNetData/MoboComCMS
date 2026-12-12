'use client'

import { useId, useState, type ReactNode } from 'react'
import { Link, ThemeIcon, ThemeNavigationIcon, type PublicMenuLink } from '@/themes/sdk/client'
import { normalizePersian, searchableText } from '@/shared/text/persian'
import { currentFor } from './header-menu'

type MenuMatch = {
  key: string
  link: PublicMenuLink
  trail: string[]
  text: string
}

function menuIndex(links: PublicMenuLink[], trail: string[] = [], parent = ''): MenuMatch[] {
  return links.flatMap((link, index) => {
    const key = link.id || `${parent}.${index}`
    const descendants = menuIndex(link.children ?? [], [...trail, link.label], key)
    return link.href === '#' ? descendants : [{
      key, link, trail,
      text: searchableText(link.label, link.description ?? '', ...trail, link.href),
    }, ...descendants]
  })
}

export function MenuEntryLabel({ link, detail = link.description }: { link: PublicMenuLink; detail?: string }) {
  return <>
    {link.icon && <span className="nova-directory-icon" aria-hidden="true"><ThemeNavigationIcon name={link.icon} size={18} /></span>}
    <span className="nova-directory-copy">
      <strong>{link.label}</strong>
      {detail && <small>{detail}</small>}
    </span>
  </>
}

export default function MenuSearch({ links, path, fa, onNavigate, children }: {
  links: PublicMenuLink[]
  path: string
  fa: boolean
  onNavigate?: () => void
  children: ReactNode
}) {
  const [query, setQuery] = useState('')
  const id = useId()
  const normalized = normalizePersian(query)
  const terms = normalized.split(' ')
  const matches = normalized ? menuIndex(links).filter(entry => terms.every(term => entry.text.includes(term))) : []
  const searchLabel = fa ? 'جست‌وجو در منو' : 'Search navigation'

  return <>
    <div className="nova-menu-search">
      <label htmlFor={id} className="sr-only">{searchLabel}</label>
      <ThemeIcon name="search" size={18} />
      <input id={id} type="search" placeholder={searchLabel} value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {normalized ? <div className="nova-menu-results">
      <p className={matches.length ? 'sr-only' : 'nova-menu-empty'} role="status">
        {matches.length
          ? (fa ? `${matches.length.toLocaleString('fa')} پیوند پیدا شد` : `${matches.length} links found`)
          : (fa ? 'پیوندی با این عبارت پیدا نشد.' : 'No links match your search.')}
      </p>
      {!!matches.length && <ul aria-label={fa ? 'نتایج جست‌وجوی منو' : 'Navigation search results'}>
        {matches.map(({ key, link, trail }) => <li key={key}>
          <Link className="nova-directory-entry" href={link.href} aria-current={currentFor(path, link.href)} onClick={onNavigate}>
            <MenuEntryLabel link={link} detail={trail.length ? trail.join(' / ') : link.description} />
          </Link>
        </li>)}
      </ul>}
    </div> : children}
  </>
}
