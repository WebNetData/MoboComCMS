import { Link, ThemeIcon } from '@/themes/sdk/client'
import { text, visible, type SectionProps } from './content'
import Nightscape from './nightscape'

const statNames: Record<string, string> = {
  products: 'Products', games: 'Games', cinema: 'Films & series', music: 'Tracks',
  software: 'Apps', forum: 'Discussions', members: 'Members',
}

export default function Horizon({ section, site, locale, data }: SectionProps) {
  const fa = locale === 'fa'
  const action = section.action
  const explore = site.sections.some(item => item.enabled && item.kind === 'services') && action.href !== '#world'
  const title = text(section.title, locale) || site.brand
  const intro = text(section.description, locale)
  const kicker = text(section.eyebrow, locale)
  const stats = data.stats?.filter(item => visible(item.href, data))
  return <section className="nv-horizon" id={section.id} aria-labelledby="nv-title">
    <Nightscape>
      <div className="nv-width nv-lead">
        {kicker && <p className="nv-kicker">{kicker}</p>}
        <h1 id="nv-title">{title}</h1>
        {intro && <p className="nv-intro">{intro}</p>}
        <div className="nv-calls">
          {visible(action.href, data) && <Link className="nv-primary" href={action.href}>
            {text(action.label, locale)}<ThemeIcon name="arrow" size={20} className="nv-forward" />
          </Link>}
          {explore && <a className="nv-explore" href="#world">{fa ? 'کشف بخش‌ها' : 'Explore'}<span aria-hidden="true">↓</span></a>}
        </div>
      </div>
    </Nightscape>
    {!!stats?.length && <ul className="nv-census nv-width" aria-label={fa ? 'آمار موبوکام' : 'MoboCom in numbers'}>
      {stats.map(stat => <li key={stat.key}><Link href={stat.href}>
        <b>{stat.value.toLocaleString(locale)}</b> {fa ? stat.label : statNames[stat.key] || stat.label}
      </Link></li>)}
    </ul>}
    {!!section.items.length && <ul className="nv-benefits nv-width">{section.items.map(item => <li key={item.title.fa || item.title.en}>
      <ThemeIcon name={item.icon || 'check'} size={21} />
      <div><strong>{text(item.title, locale)}</strong><p>{text(item.text, locale)}</p></div>
    </li>)}</ul>}
  </section>
}
