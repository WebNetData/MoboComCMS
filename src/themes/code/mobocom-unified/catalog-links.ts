import type { ThemeHomeProps } from '@/themes/types'
import { discoveryLinks, homeLive, homeText } from '../mobocom/home/discovery'

const order = ['/products', '/cloud', '/blog', '/music', '/cinema', '/games', '/software', '/forum', '/prompts', '/businesses']
const icons = { '/cloud': 'cloud', '/prompts': 'sparkles', '/businesses': 'store' }

export function catalogLinks({ site, data, locale }: ThemeHomeProps) {
  const links = discoveryLinks(site, data, locale)
  const byHref = new Map(links.map(link => [link.href, link]))
  const reference = order.flatMap(href => {
    const configured = byHref.get(href)
    if (configured) return [configured]
    const menu = site.navigation.find(link => link.href === href && link.enabled !== false)
    if (!menu || !homeLive(href, data.disabledPaths)) return []
    return [{
      href,
      title: homeText(menu.label, locale),
      text: menu.description ? homeText(menu.description, locale) : '',
      icon: menu.icon || icons[href as keyof typeof icons] || 'grid',
      stat: undefined,
    }]
  })
  return [...reference, ...links.filter(link => !order.includes(link.href))]
}
