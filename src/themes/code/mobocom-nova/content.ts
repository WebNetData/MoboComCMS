import type { ThemeHomeProps } from '@/themes/types'

export type Section = ThemeHomeProps['site']['sections'][number]
export type SectionProps = ThemeHomeProps & { section: Section }

export const text = (value: { [locale: string]: string }, locale: string) => value[locale] || value.fa || value.en || ''

export function visible(href: string, data: ThemeHomeProps['data']) {
  const [path] = href.split(/[?#]/, 1)
  return Boolean(href) && !data.disabledPaths.some(base => path === base || path.startsWith(`${base}/`))
}

export function serviceLinks(section: Section, site: ThemeHomeProps['site'], data: ThemeHomeProps['data']) {
  const preferred = new Set(['/products', '/music', '/cinema', '/prompts', '/forum', '/blog', '/games', '/software'])
  const configured = section.items
  const supplemental = site.navigation.flatMap(link => {
    if (link.enabled === false || !preferred.has(link.href) || configured.some(item => item.href === link.href)) return []
    return [{ href: link.href, icon: link.icon || 'grid', title: link.label, text: link.description || { fa: '', en: '' } }]
  })
  return [...configured, ...supplemental].filter((link, index, links) => visible(link.href, data) && links.findIndex(item => item.href === link.href) === index)
}

export const mediaNames = {
  cinema: { fa: 'فیلم و سریال', en: 'Movies & series' },
  music: { fa: 'موزیک', en: 'Music' },
  games: { fa: 'بازی', en: 'Games' },
  software: { fa: 'نرم‌افزار', en: 'Software' },
  forum: { fa: 'انجمن', en: 'Forum' },
}
