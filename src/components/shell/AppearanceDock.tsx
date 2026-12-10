import Link from '@/platform/routing/Link'
import Icon from '@/components/site/Icon'

type DockLink = { href: string; label: string; icon?: string; exact?: boolean }

export default function AppearanceDock({ label, path, links, priority }: {
  label: string
  path: string
  links: readonly DockLink[]
  priority: readonly string[]
}) {
  const selected = priority.flatMap(href => {
    const link = links.find(item => item.href === href)
    return link ? [link] : []
  })
  const active = selected.filter(link => path === link.href || (!link.exact && path.startsWith(link.href + '/')))
    .sort((a, b) => b.href.length - a.href.length)[0]
  if (!selected.length) return null

  return <nav className="mcu-dock" aria-label={label}>
    {selected.map(link => <Link key={link.href} href={link.href} aria-current={link === active ? (link.href === path ? 'page' : 'location') : undefined}>
      <Icon name={link.icon || 'grid'} size={19} /><span>{link.label}</span>
    </Link>)}
  </nav>
}
