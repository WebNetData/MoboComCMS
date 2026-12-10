import Link from '@/platform/routing/Link'
import { ThemeLiveSearch } from '@/themes/sdk/client'
import { themeImage, themeImageSet } from '@/themes/sdk/server'
import Icon from '../mobocom/icons'
import { discoveryLinks, homeLive, homeText, type HomeProps } from '../mobocom/home/discovery'

export default function UnifiedHero({ section, site, locale, data }: HomeProps) {
  const T = (value: Parameters<typeof homeText>[0]) => homeText(value, locale)
  const L = (fa: string, en: string) => site.copy?.[en]?.[locale] || (locale === 'fa' ? fa : en)
  const live = (href: string) => homeLive(href, data.disabledPaths)
  const directory = site.sections.find(item => item.enabled && item.kind === 'services')
  const links = discoveryLinks(site, data, locale).slice(0, 4)
  const featured = data.showcase.find(item => item.kind === 'cinema' && item.image && live(item.href))
    ?? data.showcase.find(item => item.kind !== 'forum' && (item.image || item.cover) && live(item.href))
  const artwork = featured && (featured.image || featured.cover)
  const [title, ...detail] = T(section.title).split('\n').map(line => line.trim()).filter(Boolean)

  return <section className="mu-hero mb-container" id={section.id} aria-labelledby={`${section.id}-title`}>
    <div className="mu-lead">
      <div className="mu-intro">
        {T(section.eyebrow) && <p className="mu-eyebrow"><span aria-hidden="true" />{T(section.eyebrow)}</p>}
        <h1 id={`${section.id}-title`}>{title || site.brand}{detail.length > 0 && <span>{detail.join('\n')}</span>}</h1>
        {T(section.description) && <p className="mu-description">{T(section.description)}</p>}
        {live('/search') && <form className="mu-search mbx-search" action="/search" role="search" aria-label={L('جست‌وجو در موبوکام', 'Search MoboCom')}>
          <Icon name="search" size={21} />
          <ThemeLiveSearch action="/search" types={[]} placeholder={L('نام محصول، فیلم یا مطلب…', 'Search for a product, film or article…')} />
          <button type="submit">{L('جست‌وجو', 'Search')}</button>
        </form>}
        {(live(section.action.href) || directory) && <div className="mu-actions">
          {live(section.action.href) && <Link className="mu-primary" href={section.action.href}>{T(section.action.label)}<Icon name="arrow" size={18} /></Link>}
          {directory && <Link className="mu-secondary" href={`/#${directory.id}`}>{L('مشاهدهٔ بخش‌ها', 'Explore sections')}<Icon name="chevron" size={16} /></Link>}
        </div>}
      </div>

      <div className="mu-visual">
        {featured && artwork ? <Link className="mu-feature" href={featured.href}>
          <img src={themeImage(artwork, 900)} srcSet={themeImageSet(artwork, 900)} sizes="(max-width: 760px) calc(100vw - 32px), 48vw" width={900} height={600} alt="" decoding="async" fetchPriority="high" />
          <span className="mu-feature-caption"><span><b>{featured.title}</b>{featured.meta && <small>{featured.meta}</small>}</span><Icon name="arrow" size={22} /></span>
        </Link> : <div className="mu-atlas" aria-hidden="true">
          <img src="/images/network-earth.webp" width={640} height={640} alt="" decoding="async" />
          <span className="mu-atlas-name" dir="ltr">{site.brand}</span>
        </div>}
        {links.length > 0 && <nav className="mu-quick" aria-label={L('دسترسی سریع به بخش‌ها', 'Quick access to sections')}>
          {links.map(item => <Link key={item.href} href={item.href}>
            <span className="mu-quick-icon" aria-hidden="true"><Icon name={item.icon || 'grid'} size={19} /></span>
            <span>{item.title}</span>
            <Icon name="chevron" size={15} />
          </Link>)}
        </nav>}
      </div>
    </div>
  </section>
}
