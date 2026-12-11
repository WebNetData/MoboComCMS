import type { CSSProperties } from 'react'
import { Link, ThemeIcon, ThemeSiteSearch } from '@/themes/sdk/client'
import { themeFormatAmount } from '@/themes/sdk/server'
import { homeLive, homeText, type HomeProps } from '../mobocom/home/discovery'
import { catalogLinks } from './catalog-links'

export default function Hero({ section, site, locale, data }: HomeProps) {
  const text = (value: Parameters<typeof homeText>[0]) => homeText(value, locale)
  const fa = locale === 'fa'
  const live = (href: string) => homeLive(href, data.disabledPaths)
  const [title, ...detail] = text(section.title).split('\n')
  const highlights = data.products.slice(0, 2).map(product => ({
    href: `/products/${product.slug}`,
    title: fa ? product.name : product.nameEn || product.name,
    text: themeFormatAmount(product.price, product.currency, locale),
    icon: 'bag',
  }))
  const links = catalogLinks({ site, data, locale })
  const cloud = links.find(link => link.href === '/cloud')
  const cards = [...highlights, ...(cloud ? [cloud] : []), ...links.filter(link => link.href !== '/cloud')]
    .filter(card => live(card.href)).slice(0, 3)
  const stats = (data.stats || []).filter(stat => ['/products', '/blog'].includes(stat.href) && live(stat.href))
  const trust = section.items

  return <section id={section.id} className="m9-hero-block" aria-labelledby={`${section.id}-title`}>
    <div className="m9-hero">
      <div className="m9-hero-copy">
        {text(section.eyebrow) && <span className="m9-pill"><ThemeIcon name="shield" size={16} />{text(section.eyebrow)}</span>}
        <h1 id={`${section.id}-title`}>{title || site.brand}{detail.length > 0 && <> <em>{detail.join(' ')}</em></>}</h1>
        {text(section.description) && <p>{text(section.description)}</p>}
        <div className="m9-hero-actions">
          {live(section.action.href) && <Link className="m9-button m9-hero-bright" href={section.action.href}><ThemeIcon name="bag" size={19} />{text(section.action.label)}</Link>}
          {cloud && <Link className="m9-button m9-hero-outline" href={cloud.href}><ThemeIcon name="cloud" size={19} />{cloud.title}</Link>}
          {live('/search') && <ThemeSiteSearch className="m9-button m9-hero-outline m9-hero-search" />}
        </div>
        {stats.length > 0 && <dl className="m9-hero-stats">{stats.map(stat => <div key={stat.key}><dt>{stat.label}</dt><dd>{stat.value.toLocaleString(locale)}</dd></div>)}</dl>}
      </div>
      {cards.length > 0 && <div className="m9-hero-cards">{cards.map(card => <Link key={card.href} href={card.href}>
        <span className="m9-hero-icon"><ThemeIcon name={card.icon || 'grid'} size={22} /></span>
        <span><b>{card.title}</b>{card.text && <small>{card.text}</small>}</span>
      </Link>)}</div>}
    </div>
    {trust.length > 0 && <ul className="m9-trust" style={{ '--m9-trust-count': Math.min(trust.length, 4) } as CSSProperties}>{trust.map(item => <li key={item.title.fa}>
      <span className="m9-tile-icon"><ThemeIcon name={item.icon} size={21} /></span><span><b>{text(item.title)}</b><small>{text(item.text)}</small></span>
    </li>)}</ul>}
  </section>
}
