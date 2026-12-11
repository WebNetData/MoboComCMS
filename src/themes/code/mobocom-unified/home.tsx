import type { ReactNode } from 'react'
import { Link, ThemeIcon } from '@/themes/sdk/client'
import { themeFormatAmount, themeImage, ThemePlanCards, ThemePublicForm } from '@/themes/sdk/server'
import type { ThemeHomeProps, ThemeServerModule } from '@/themes/types'
import { homeLive, homeText, type HomeProps } from '../mobocom/home/discovery'
import Hero from './hero'
import { catalogLinks } from './catalog-links'

const media = { cinema: 'film', music: 'music', games: 'gamepad', software: 'download', forum: 'chat' }

function SectionFrame({ section, locale, action, children }: Pick<HomeProps, 'section' | 'locale'> & { action?: string; children: ReactNode }) {
  const title = homeText(section.title, locale)
  const eyebrow = homeText(section.eyebrow, locale)
  const description = homeText(section.description, locale)
  return <section id={section.id} className="m9-section" aria-labelledby={`${section.id}-title`}>
    <header className="m9-section-heading">
      <div>{eyebrow && <span className="m9-kicker">{eyebrow}</span>}<h2 id={`${section.id}-title`}>{title}</h2>{description && <p>{description}</p>}</div>
      {action && <Link className="m9-button m9-secondary" href={action}>{locale === 'fa' ? 'مشاهدهٔ همه' : 'View all'}<ThemeIcon name="arrow" size={17} /></Link>}
    </header>
    {children}
  </section>
}

function Cover({ src, icon }: { src: string; icon: string }) {
  return <span className="m9-cover">{src ? <img src={themeImage(src, 480)} alt="" loading="lazy" decoding="async" /> : <ThemeIcon name={icon} size={36} />}</span>
}

function HomeSection({ section, site, locale, data }: HomeProps) {
  const text = (value: Parameters<typeof homeText>[0]) => homeText(value, locale)
  const live = (href: string) => homeLive(href, data.disabledPaths)
  const fa = locale === 'fa'
  const frame = (children: ReactNode, href?: string) => <SectionFrame section={section} locale={locale} action={href && live(href) ? href : undefined}>{children}</SectionFrame>
  switch (section.kind) {
    case 'hero':
      return <Hero section={section} site={site} locale={locale} data={data} />
    case 'services': {
      const links = catalogLinks({ site: { ...site, sections: [section] }, data, locale })
      return links.length ? frame(<div className="m9-grid m9-five">{links.map(link => <Link key={link.href} className="m9-category" href={link.href}>
        <span className="m9-tile-icon"><ThemeIcon name={link.icon || 'grid'} size={25} /></span>
        <b>{link.title}</b>{link.text && <small>{link.text}</small>}
      </Link>)}</div>) : null
    }
    case 'products':
      return live('/products') && data.products.length > 0 ? frame(<div className="m9-grid m9-four">{data.products.slice(0, 4).map(product => <Link className="m9-card" key={product.id} href={`/products/${product.slug}`}>
        <Cover src={product.image} icon="bag" />
        <div className="m9-card-body">
          {product.category && <small>{fa ? product.category.name : product.category.nameEn || product.category.name}</small>}
          <h3>{fa ? product.name : product.nameEn || product.name}</h3>
          <strong>{themeFormatAmount(product.price, product.currency, locale)}</strong>
          {product.listPrice && product.listPrice > product.price ? <del className="m9-list-price">{themeFormatAmount(product.listPrice, product.currency, locale)}</del> : null}
        </div>
      </Link>)}</div>, '/products') : null
    case 'showcase': {
      const items = data.showcase.filter(item => live(item.href))
      const kinds = Object.keys(media) as (keyof typeof media)[]
      const lead = kinds.flatMap(kind => items.find(item => item.kind === kind) || [])
      const chosen = [...lead, ...items.filter(item => !lead.includes(item))].slice(0, 5)
      const cloud = catalogLinks({ site, data, locale }).find(link => link.href === '/cloud')
      const cloudAlreadyPlaced = site.sections.some(item => item.enabled && item.kind === 'cta' && item.action.href === '/cloud')
      return <>
        {chosen.length > 0 && frame(<div className="m9-grid m9-five">{chosen.map(item => <Link className="m9-card m9-media-card" key={item.href} href={item.href}>
        <Cover src={item.cover || item.image || ''} icon={media[item.kind]} />
        <div className="m9-card-body"><h3>{item.title}</h3>{item.meta && <small>{item.meta}</small>}</div>
        </Link>)}</div>, '/cinema')}
        {cloud && !cloudAlreadyPlaced && <section className="m9-cta" aria-label={cloud.title}>
          <div><span className="m9-pill"><ThemeIcon name="cloud" size={17} />{cloud.title}</span><h2>{fa ? 'سرور ابری، میزبانی وب و دامنه' : 'Cloud servers, web hosting and domains'}</h2></div>
          <Link className="m9-button m9-hero-bright" href={cloud.href}>{fa ? 'مشاهدهٔ سرویس‌های ابری' : 'Explore cloud services'}<ThemeIcon name="arrow" size={18} /></Link>
        </section>}
      </>
    }
    case 'posts':
      return live('/blog') && data.posts.length > 0 ? frame(<div className="m9-grid m9-three">{data.posts.slice(0, 3).map(post => <Link className="m9-card" key={post.id} href={`/blog/${post.slug}`}>
        <Cover src={post.cover} icon="news" />
        <div className="m9-card-body"><h3>{fa ? post.title : post.titleEn || post.title}</h3>{post.excerpt && <p>{fa ? post.excerpt : post.excerptEn || post.excerpt}</p>}</div>
      </Link>)}</div>, '/blog') : null
    case 'faq':
      return section.items.length ? frame(<div className="m9-faq">
        <div>{section.items.map(item => <details key={item.title.fa}><summary>{text(item.title)}</summary><p>{text(item.text)}</p></details>)}</div>
        <aside className="m9-card m9-faq-side"><span className="m9-tile-icon"><ThemeIcon name="chat" size={23} /></span><h3>{fa ? 'در کنار شما' : 'Here to help'}</h3><Link className="m9-button m9-primary" href="/dashboard/tickets">{fa ? 'ارتباط با پشتیبانی' : 'Contact support'}</Link></aside>
      </div>) : null
    case 'form': {
      const form = data.forms.find(item => item.slug === section.formSlug)
      return form ? frame(<ThemePublicForm form={form} />) : null
    }
    case 'cta':
      return live(section.action.href) ? <section id={section.id} className="m9-cta">
        <div><span className="m9-pill">{text(section.eyebrow)}</span><h2>{text(section.title)}</h2><p>{text(section.description)}</p></div>
        <Link className="m9-button m9-hero-bright" href={section.action.href}>{text(section.action.label)}<ThemeIcon name="arrow" size={19} /></Link>
      </section> : null
    case 'plans':
      return live('/plans') && data.plans.length > 0 ? frame(<ThemePlanCards plans={data.plans} tomanRate={data.tomanRate} showWallet={false} />, '/plans') : null
    case 'network':
      return data.locations.length ? frame(<ul className="m9-location-list">{data.locations.map(location => <li key={location.id}>{location.flag} {fa ? location.countryFa : location.country} · {location.city}</li>)}</ul>) : null
    default:
      return section.items.length ? frame(<div className="m9-grid m9-four">{section.items.map(item => <article className="m9-card m9-card-body" key={item.title.fa}>
        <span className="m9-tile-icon"><ThemeIcon name={item.icon} size={21} /></span>
        <h3>{live(item.href) ? <Link href={item.href}>{text(item.title)}</Link> : text(item.title)}</h3><p>{text(item.text)}</p>
      </article>)}</div>) : null
  }
}

function Home(props: ThemeHomeProps) {
  return <main className="m9-wrap m9-home" id="main-content">
    {props.site.sections.filter(section => section.enabled).map(section => <HomeSection key={section.id} {...props} section={section} />)}
  </main>
}

export const theme: ThemeServerModule = { Home, homeSectionBar: false }
