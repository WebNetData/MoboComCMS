import { Link, ThemeIcon } from '@/themes/sdk/client'
import { themeFormatAmount, themeImage } from '@/themes/sdk/server'
import DemoSearch from './demo-search'
import DemoMotion from './demo-motion'
import Image from './image'
import { text, visible, type SectionProps } from './content'

const statIcons = { products: 'bag', music: 'music', cinema: 'film', games: 'gamepad', software: 'code', forum: 'chat', members: 'users' }
const tagLinks = [
  ['/products?kind=VIRTUAL', 'محصولات مجازی', 'Digital products'],
  ['/products?kind=PHYSICAL', 'کالای فیزیکی', 'Physical goods'],
  ['/prompts', 'پرامپت', 'Prompts'],
  ['/music', 'موزیک', 'Music'],
  ['/software', 'نرم‌افزار', 'Software'],
] as const

export default function HeroReference({ section, site, locale, data }: SectionProps) {
  const fa = locale === 'fa'
  const [first, ...rest] = text(section.title, locale).split('\n')
  const tail = rest.join(' ')
  const [intro, ...ending] = tail.split('،')
  const store = visible('/products', data)
  const product = store ? data.products.find(item => /chatgpt-plus/.test(item.slug)) ?? data.products.find(item => item.image) ?? data.products[0] : undefined
  const benefit = section.items
  const stats = (data.stats || []).filter(item => visible(item.href, data)).slice(0, 4)
  const title = fa ? product?.name : product?.nameEn || product?.name
  const play = site.sections.some(item => item.enabled && item.kind === 'showcase') && ['/music', '/cinema', '/games', '/software'].some(path => visible(path, data))
  const highlights = data.products.filter(item => item.kind === 'VIRTUAL' && item.slug.includes('chatgpt')).slice(0, 1)

  return <>
    <section className="hero" id={section.id} data-nova-field aria-labelledby={`${section.id}-title`}>
      <div className="blob b1" aria-hidden="true" /><div className="blob b2" aria-hidden="true" />
      <div className="demo-stars" aria-hidden="true" /><DemoMotion />
      <div className="container hero-inner">
        <div>
          {text(section.eyebrow, locale) && <span className="pill"><b>{site.brand}</b><span className="live" aria-hidden="true" />{text(section.eyebrow, locale)}</span>}
          <h1 id={`${section.id}-title`}>{first || site.brand}
            {tail && <><br />{ending.length ? <>{intro}، <span className="grad-text">{ending.join('،').trim()}</span></> : <span className="grad-text">{tail}</span>}</>}
          </h1>
          <p className="lead">{text(section.description, locale)}</p>
          <DemoSearch fa={fa} />
          <div className="tags">
            {highlights.map(item => <Link key={item.id} href={`/products/${item.slug}`}>{item.nameEn ? item.nameEn.split(/\s+/).slice(0, 2).join(' ') : item.name}</Link>)}
            {tagLinks.filter(([href]) => visible(href, data)).map(([href, persian, english]) => <Link key={href} href={href}>{fa ? persian : english}</Link>)}
          </div>
          <div className="hero-cta">
            {visible(section.action.href, data) && <Link className="btn btn-primary" data-nova-pointer="magnet" href={section.action.href}>
              <span className="demo-button-label">{text(section.action.label, locale)}</span>
            </Link>}
            {play && <a className="btn btn-ghost" href="#fun">{fa ? 'کشف سرگرمی‌ها' : 'Explore entertainment'}</a>}
          </div>
        </div>
        <div className="visual" data-nova-pointer="stack">
          <div className="orbit o1" aria-hidden="true">{['gamepad', 'film', 'music', 'code'].map(icon => <span className="planet" key={icon}><ThemeIcon name={icon} /></span>)}</div>
          <div className="orbit o2" aria-hidden="true">{['gift', 'sparkles'].map(icon => <span className="planet" key={icon}><ThemeIcon name={icon} /></span>)}</div>
          <div className="stack">
            <div className="hcard back back2" aria-hidden="true" /><div className="hcard back" aria-hidden="true" />
            {product ? <Link className="hcard demo-product-hero" href={`/products/${product.slug}`}>
              <div className="cover"><Image src={themeImage(product.image, 480)} icon="bag" eager /></div>
              <h4>{title}</h4>
              <div className="row">
                {product.price > 0 && <bdi className="price">{themeFormatAmount(product.price, product.currency, locale)}</bdi>}
                <span className="badge">{product.kind === 'PHYSICAL' ? (fa ? 'کالای فیزیکی' : 'Physical goods') : (fa ? 'محصول مجازی' : 'Digital product')}</span>
              </div>
            </Link> : <div className="hcard"><div className="cover"><Image src={site.logo || '/pwa-icon/180'} icon="grid" eager /></div><h4>{site.brand}</h4></div>}
          </div>
          {[benefit[1], benefit[0]].map((item, index) => item && <div className={`chip c${index + 1}`} key={item.title.fa}>
            <i aria-hidden="true"><ThemeIcon name={item.icon} size={19} /></i>
            <div>{text(item.title, locale)}<small>{text(item.text, locale)}</small></div>
          </div>)}
        </div>
      </div>
      {stats.length > 0 && <div className="container"><div className="stats">
        {stats.map(stat => <Link className="stat" key={stat.key} href={stat.href}>
          <i aria-hidden="true"><ThemeIcon name={statIcons[stat.key as keyof typeof statIcons] || 'grid'} /></i><div><b>{stat.value.toLocaleString(locale)}</b><span>{stat.label}</span></div>
        </Link>)}
      </div></div>}
    </section>
    {benefit.length > 0 && <div className="marquee"><div className="track">
      {benefit.map(item => <span key={item.title.fa}>{text(item.title, locale)}</span>)}
      {benefit.map(item => <span key={item.title.fa} aria-hidden="true">{text(item.title, locale)}</span>)}
    </div></div>}
  </>
}
