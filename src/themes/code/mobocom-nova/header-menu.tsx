import { Link, ThemeNavigationIcon, ThemeNavigationBranch, type PublicMenuLink } from '@/themes/sdk/client'
import type { ReactNode } from 'react'

const destinations: Record<string, { icon: string; fa: string; en: string }> = {
  '/products': { icon: 'bag', fa: 'محصولات و خدمات دیجیتال', en: 'Digital products and services' },
  '/music': { icon: 'music', fa: 'آهنگ‌ها و هنرمندان', en: 'Tracks and artists' },
  '/cinema': { icon: 'film', fa: 'فیلم و سریال', en: 'Movies and TV shows' },
  '/games': { icon: 'gamepad', fa: 'بازی‌ها و تازه‌های گیم', en: 'Games and new releases' },
  '/software': { icon: 'download', fa: 'برنامه‌ها و ابزارها', en: 'Apps and tools' },
  '/blog': { icon: 'book', fa: 'مقاله‌ها و راهنماها', en: 'Articles and guides' },
  '/forum': { icon: 'chat', fa: 'گفت‌وگو و پرسش‌وپاسخ', en: 'Discussions and questions' },
  '/prompts': { icon: 'sparkles', fa: 'کتابخانهٔ پرامپت‌ها', en: 'Prompt library' },
}

export function headerMenu(links: PublicMenuLink[], fa: boolean) {
  const sectionRoutes = new Set<string>()
  const sections = new Set<PublicMenuLink>()
  const entries = links.map(link => {
    const destination = destinations[link.href]
    if (!destination) return link
    const entry = {
      ...link,
      icon: link.icon ?? destination.icon,
      description: link.description || (fa ? destination.fa : destination.en),
    }
    if (!sectionRoutes.has(link.href)) {
      sectionRoutes.add(link.href)
      sections.add(entry)
    }
    return entry
  })
  const availableSlots = Math.max(0, Object.keys(destinations).length - sections.size)
  const supplemental = new Set(entries.filter(link =>
    !destinations[link.href] && (link.href !== '/' && link.href !== '#' || !!link.children?.length),
  ).slice(0, availableSlots))
  const shortcuts = entries.filter(link => sections.has(link) || supplemental.has(link))
  return { shortcuts, entries }
}

export function currentFor(path: string, href: string): 'page' | 'location' | undefined {
  if (!href.startsWith('/') || href.includes('?') || href.includes('#')) return undefined
  if (path === href) return 'page'
  if (href !== '/' && path.startsWith(`${href}/`)) return 'location'
  return undefined
}

export function HeaderNavItem({ link, path, inline, close, panel }: {
  link: PublicMenuLink
  path: string
  inline?: boolean
  close?: () => void
  panel?: ReactNode
}) {
  return <ThemeNavigationBranch link={link} inline={inline} onNavigate={close} panelClassName={panel ? 'nova-branch-deck' : undefined} panelContent={panel}>
    {link.href === '#' ? (link.children?.length ? null : <span className="nova-nav-label">{link.label}</span>)
      : <Link className="nova-nav-link" href={link.href} title={inline ? undefined : link.label} aria-current={currentFor(path, link.href)} onClick={close}>
        {link.icon && <span className="nova-nav-icon" aria-hidden="true"><ThemeNavigationIcon name={link.icon} size={17} /></span>}
        <span>{link.label}</span>
      </Link>}
  </ThemeNavigationBranch>
}
