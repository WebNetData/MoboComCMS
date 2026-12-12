import { Link, ThemeIcon as Icon } from '@/themes/sdk/client'
import { themeImage } from '@/themes/sdk/server'
import DemoSearch from './demo-search'
import Image from './image'
import { mediaNames, text, visible, type SectionProps } from './content'
import { SpatialLight } from './spatial-light'

const icons = { products: 'bag', music: 'music', cinema: 'film', games: 'gamepad', software: 'code', forum: 'chat', members: 'users' }

export default function WorldHero({ section, site, locale, data }: SectionProps) {
  const fa = locale === 'fa'
  const gallery = data.showcase
    .filter(item => visible(item.href, data))
    .filter((item, index, items) => items.findIndex(entry => entry.kind === item.kind) === index)
    .slice(0, 3)
  const [cover, ...rest] = gallery
  const stats = (data.stats ?? []).filter(item => visible(item.href, data)).slice(0, 4)
  const hasDirectory = site.sections.some(item => item.enabled && item.kind === 'services')
  const titleId = `${section.id}-title`
  const kindLabel = (kind: typeof gallery[number]['kind']) => kind === 'forum'
    ? (fa ? 'تالار گفت‌وگو' : 'Community') : text(mediaNames[kind], locale)
  const intro = text(section.description, locale)
  const eyebrow = text(section.eyebrow, locale)

  return <section className="nova-world-hero" id={section.id} aria-labelledby={titleId}>
    <div className="nova-atrium" data-has-gallery={!!cover}>
      <SpatialLight />
      <div className="nova-atrium-planes" aria-hidden="true"><i /><i /><i /></div>
      <div className="nova-atrium-copy">
        {eyebrow && <p className="nova-atrium-eyebrow">{eyebrow}</p>}
        <h1 id={titleId}>{text(section.title, locale) || site.brand}</h1>
        {intro && <p className="nova-atrium-lead">{intro}</p>}
        <div className="nova-atrium-search"><DemoSearch fa={fa} /></div>
        <div className="nova-atrium-actions">
          {visible(section.action.href, data) && <Link className="btn nova-atrium-primary" href={section.action.href}>
            {text(section.action.label, locale)}<Icon name="arrow" className="nova-directional" size={18} />
          </Link>}
          {hasDirectory && section.action.href !== '#world' && <a className="nova-atrium-index" href="#world">
            {fa ? 'بخش‌های موبوکام' : 'Explore MoboCom'}<Icon name="grid" size={17} />
          </a>}
        </div>
      </div>
      {cover && <div className="nova-atrium-gallery" aria-label={fa ? 'تازه‌های موبوکام' : 'New on MoboCom'}>
        <Link className="nova-atrium-cover" href={cover.href}>
          <div className="nova-atrium-cover-art"><Image src={themeImage(cover.image || cover.cover, 720)} icon={icons[cover.kind]} eager /></div>
          <span className="nova-atrium-caption"><span><small>{kindLabel(cover.kind)}</small><strong dir="auto">{cover.title}</strong></span>
            <Icon name="arrow" className="nova-directional" size={21} />
          </span>
        </Link>
        {rest.length > 0 && <ul className="nova-atrium-rail">{rest.map(item => <li key={item.kind}><Link href={item.href}>
          <span className="nova-atrium-thumbnail"><Image src={themeImage(item.image || item.cover, 240)} icon={icons[item.kind]} /></span>
          <span><small>{kindLabel(item.kind)}</small><strong dir="auto">{item.title}</strong></span>
          <Icon name="arrow" className="nova-directional" size={15} />
        </Link></li>)}</ul>}
      </div>}
    </div>
    {stats.length > 0 && <ul className="nova-atrium-stats" aria-label={fa ? 'آمار بخش‌ها' : 'Section counts'}>
      {stats.map(stat => <li key={stat.key}><Link href={stat.href}>
        <Icon name={icons[stat.key as keyof typeof icons] || 'grid'} size={19} />
        <b>{stat.value.toLocaleString(locale)}</b><span>{stat.label}</span>
      </Link></li>)}
    </ul>}
    {section.items.length > 0 && <ul className="nova-atrium-benefits">
      {section.items.map(item => <li key={item.title.fa}><Icon name={item.icon || 'check'} size={20} /><div>
        <strong>{text(item.title, locale)}</strong>{text(item.text, locale) && <p>{text(item.text, locale)}</p>}
      </div></li>)}
    </ul>}
  </section>
}
