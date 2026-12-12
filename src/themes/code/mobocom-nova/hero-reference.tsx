import { Link, ThemeIcon } from '@/themes/sdk/client'
import { themeImage } from '@/themes/sdk/server'
import DemoSearch from './demo-search'
import Image from './image'
import { mediaNames, text, visible, type SectionProps } from './content'
import { SpatialLight } from './spatial-light'

const icons = { products: 'bag', music: 'music', cinema: 'film', games: 'gamepad', software: 'code', forum: 'chat', members: 'users' }

export default function HeroReference({ section, site, locale, data }: SectionProps) {
  const fa = locale === 'fa'
  const [first, ...rest] = text(section.title, locale).split('\n')
  const stats = (data.stats ?? []).filter(item => visible(item.href, data)).slice(0, 4)
  const features = data.showcase
    .filter(item => visible(item.href, data))
    .filter((item, index, items) => items.findIndex(entry => entry.kind === item.kind) === index)
    .slice(0, 3)
  const hasDirectory = site.sections.some(item => item.enabled && item.kind === 'services')
  const titleId = `${section.id}-title`

  return <section className="nova-universe" id={section.id} aria-labelledby={titleId}>
    <div className="nova-universe-frame">
      <SpatialLight />
      <div className="nova-universe-copy">
        {text(section.eyebrow, locale) && <p className="nova-universe-label">{text(section.eyebrow, locale)}</p>}
        <h1 id={titleId}>{first || site.brand}
          {!!rest.length && <span>{rest.join(' ')}</span>}
        </h1>
        {text(section.description, locale) && <p className="nova-universe-lead">{text(section.description, locale)}</p>}
        <div className="nova-universe-search"><DemoSearch fa={fa} /></div>
        <div className="nova-universe-actions">
          {visible(section.action.href, data) && <Link className="btn btn-primary" href={section.action.href}>{text(section.action.label, locale)}</Link>}
          {hasDirectory && section.action.href !== '#world' && <a className="btn btn-ghost" href="#world">{fa ? 'بخش‌های موبوکام' : 'Explore MoboCom'}</a>}
        </div>
      </div>
      <div className="nova-universe-scene">
        <div className="nova-universe-sphere" aria-hidden="true" />
        {features.length > 0 && <ul className="nova-universe-features" aria-label={fa ? 'تازه‌های موبوکام' : 'New on MoboCom'}>
          {features.map(item => <li key={item.kind} data-world={item.kind}><Link href={item.href}>
            <div className="nova-universe-feature-art">
              <Image src={themeImage(item.image || item.cover, 480)} icon={icons[item.kind]} eager />
            </div>
            <span className="nova-universe-feature-copy">
              <small>{item.kind === 'forum' ? (fa ? 'تالار گفتمان' : 'Community') : text(mediaNames[item.kind], locale)}</small>
              <strong dir="auto">{item.title}</strong>
            </span>
            <ThemeIcon name="arrow" className="nova-directional" size={18} />
          </Link></li>)}
        </ul>}
      </div>
      {stats.length > 0 && <ul className="nova-universe-stats" aria-label={fa ? 'آمار بخش‌ها' : 'Section counts'}>
        {stats.map(stat => <li key={stat.key}><Link href={stat.href}>
          <ThemeIcon name={icons[stat.key as keyof typeof icons] || 'grid'} size={19} />
          <b>{stat.value.toLocaleString(locale)}</b><span>{stat.label}</span>
        </Link></li>)}
      </ul>}
    </div>
    {!!section.items.length && <ul className="nova-universe-benefits">
      {section.items.map(item => <li key={item.title.fa}><ThemeIcon name={item.icon || 'check'} size={19} /><div>
        <strong>{text(item.title, locale)}</strong>{text(item.text, locale) && <p>{text(item.text, locale)}</p>}
      </div></li>)}
    </ul>}
  </section>
}
