import type { ReactNode } from 'react'
import { Link, ThemeIcon } from '@/themes/sdk/client'
import { themeImage, ThemePlanCards, ThemePublicForm } from '@/themes/sdk/server'
import Image from './image'
import ProductsReference from './products-reference'
import { mediaNames, serviceLinks, text, visible, type SectionProps } from './content'

const serviceStyle = [
  ['/products', 'bag', 'big'], ['/music', 'music', ''], ['/cinema', 'film', ''],
  ['/prompts', 'sparkles', 'wide'], ['/forum', 'chat', ''], ['/blog', 'book', ''],
] as const
const entertainment = [
  ['music', 'music', 'music'], ['cinema', 'film', 'cinema'],
  ['games', 'gamepad', 'games'], ['software', 'code', 'software'],
] as const

export function Heading({ section, locale, action, id }: Pick<SectionProps, 'section' | 'locale'> & { action?: ReactNode; id: string }) {
  return <div className="sec-head"><div>
    {text(section.eyebrow, locale) && <span className="eyebrow">{text(section.eyebrow, locale)}</span>}
    <h2 id={`${id}-title`}>{text(section.title, locale)}</h2>
    {text(section.description, locale) && <p>{text(section.description, locale)}</p>}
  </div>{action}</div>
}

function Arrow({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="link-arrow">{children}<ThemeIcon name="arrow" className="nova-directional" size={18} /></Link>
}

function ServiceCards({ section, site, data, locale }: SectionProps) {
  const links = serviceLinks(section, site, data)
  const selected = serviceStyle.flatMap(([href, icon, wide]) => {
    const link = links.find(item => item.href === href)
    return link ? [{ ...link, glyph: icon, wide }] : []
  })
  return selected.length > 0 ? <section className="sec" id="world" aria-labelledby="world-title">
    <div className="container">
      <Heading id="world" section={section} locale={locale}
        action={visible('/products', data) ? <Arrow href="/products">{locale === 'fa' ? 'دنیای موبوکام را کشف کن' : 'Explore MoboCom'}</Arrow> : undefined} />
      <div className="bento">{selected.map(item => <Link className={`tile ${item.wide}`} data-nova-pointer="spot" key={item.href} href={item.href}>
        {item.wide === 'big' && <div className="rings" aria-hidden="true" />}
        <span className="go" aria-hidden="true"><ThemeIcon name="arrow" className="nova-tile-arrow" size={16} /></span>
        <div className="ico" aria-hidden="true"><ThemeIcon name={item.glyph} size={28} /></div>
        <div><h3>{text(item.title, locale)}</h3><p>{text(item.text, locale)}</p></div>
      </Link>)}</div>
    </div>
  </section> : null
}

function Entertainment({ section, site, locale, data }: SectionProps) {
  const cards = entertainment.flatMap(([kind, icon, color]) => {
    const href = `/${kind}`
    if (!visible(href, data)) return []
    const menu = site.navigation.find(link => link.href === href && link.enabled !== false)
    const service = site.sections.find(block => block.enabled && block.kind === 'services')?.items.find(item => item.href === href)
    const latest = data.showcase.find(item => item.kind === kind && visible(item.href, data))
    const total = data.stats?.find(stat => stat.href === href)
    return [{ href, kind, icon, color, label: text(menu?.label || service?.title || mediaNames[kind], locale), detail: latest?.title || (service ? text(service.text, locale) : ''), total }]
  })
  return cards.length ? <section className="sec ent" id="fun" aria-labelledby="fun-title"><div className="glow" aria-hidden="true" /><div className="container">
    <Heading id="fun" section={section} locale={locale}
      action={visible('/cinema', data) ? <Arrow href="/cinema">{locale === 'fa' ? 'همهٔ سرگرمی‌ها' : 'Explore entertainment'}</Arrow> : undefined} />
    <div className="ent-grid">{cards.map(card => <Link href={card.href} className={`ecard demo-${card.color}`} data-nova-pointer="spot" key={card.href}>
      <span className="emoji" aria-hidden="true"><ThemeIcon name={card.icon} size={32} /></span>
      {card.kind === 'music' && <div className="eq" aria-hidden="true"><span /><span /><span /><span /></div>}
      <h3>{card.label}</h3>{card.detail && <p>{card.detail}</p>}
      {card.total && <span className="cnt">{card.total.value.toLocaleString(locale)} {card.total.label}</span>}
    </Link>)}</div>
  </div></section> : null
}

function Steps({ section, site, data, locale }: SectionProps) {
  const fa = locale === 'fa'
  const steps = site.sections.find(block => block.enabled && block.kind === 'steps')
  const telegram = /^[a-zA-Z0-9_]{5,32}$/.test(data.telegramBot) ? data.telegramBot : ''
  const buying = visible('/products', data) ? [
    { title: fa ? 'انتخاب محصول' : 'Choose a product', detail: fa ? 'محصولات فیزیکی و مجازی فروشگاه' : 'Physical and digital products', href: '/products' },
    { title: fa ? 'پرداخت امن' : 'Pay securely', detail: fa ? 'پرداخت از مسیر سبد خرید' : 'Checkout from your cart', href: '/cart' },
    { title: fa ? 'تحویل' : 'Delivery', detail: fa ? 'وضعیت ارسال در سفارش‌های شما' : 'Track delivery from your orders', href: '/dashboard/orders' },
  ] : []
  const process = steps ? steps.items.map(item => ({ title: text(item.title, locale), detail: text(item.text, locale), href: visible(item.href, data) ? item.href : '' })) : buying
  return <section className="sec" id={section.id} aria-labelledby={`${section.id}-title`}><div className="container">
    <Heading id={section.id} section={section} locale={locale} />
    <div className="why">{section.items.map((item, index) => <article className="wcard" key={item.title.fa}>
      <span className="num" aria-hidden="true" data-number={(index + 1).toLocaleString(locale, { minimumIntegerDigits: 2 })} />
      <div className="wi"><ThemeIcon name={item.icon} size={26} /></div><h3>{text(item.title, locale)}</h3><p>{text(item.text, locale)}</p>
    </article>)}</div>
    {process.length > 0 && <div className="steps">{process.map((item, index) => <div className="step" key={item.title}>
      <i aria-hidden="true">{(index + 1).toLocaleString(locale)}</i>
      <h4>{item.href ? <Link href={item.href}>{item.title}</Link> : item.title}</h4><p>{item.detail}</p>
    </div>)}</div>}
    {telegram && <div className="band">
      <div><h3>{fa ? 'موبوکام در تلگرام هم همراهت است' : 'MoboCom on Telegram'}</h3>
        <p>{fa ? 'خرید و پیگیری سفارش‌ها در مینی‌اپ تلگرام موبوکام.' : 'Shop and track orders in the MoboCom mini app.'}</p>
        <a className="btn" href={`https://t.me/${telegram}`}>{fa ? 'باز کردن مینی‌اپ' : 'Open the mini app'}</a></div>
      <div className="phone" aria-hidden="true"><div className="tg"><ThemeIcon name="telegram" size={28} /></div><div className="bar s" /><div className="blk" /><div className="bar" /><div className="blk" /><div className="bar s" /></div>
    </div>}
  </div></section>
}

export default function DemoSection({ section, site, data, locale }: SectionProps) {
  const props = { section, site, data, locale }
  const fa = locale === 'fa'
  switch (section.kind) {
    case 'services': return <ServiceCards {...props} />
    case 'products':
      return visible('/products', data) && data.products.length > 0 ? <section className="sec demo-compact" id="shop" aria-labelledby="shop-title"><div className="container">
        <ProductsReference products={data.products.map(product => ({ ...product, coverSrc: themeImage(product.image, 480) }))} locale={locale}
          heading={<Heading id="shop" section={section} locale={locale} />} />
        <div className="demo-center"><Link className="btn btn-primary" href="/products">{fa ? 'ورود به فروشگاه' : 'Visit the store'}</Link></div>
      </div></section> : null
    case 'showcase': return <Entertainment {...props} />
    case 'features': return <Steps {...props} />
    case 'posts':
      return visible('/blog', data) && data.posts.length > 0 ? <section className="sec demo-compact" id="mag" aria-labelledby="mag-title"><div className="container">
        <Heading id="mag" section={section} locale={locale} action={<Arrow href="/blog">{fa ? 'همهٔ مطالب مجله' : 'All magazine articles'}</Arrow>} />
        <div className="mag">{data.posts.slice(0, 3).map((post, index) => <Link className="mcard" key={post.id} href={`/blog/${post.slug}`}>
          <div className={`mtop demo-mag-${index + 1}`}><Image src={themeImage(post.cover, 480)} icon="news" /></div>
          <div className="mbody">
            {post.category && <small>{fa ? post.category.name : post.category.nameEn || post.category.name}</small>}
            <h3>{fa ? post.title : post.titleEn || post.title}</h3><p>{fa ? post.excerpt : post.excerptEn || post.excerpt}</p>
            <div className="rt"><time dateTime={post.publishedAt.toISOString()}>{post.publishedAt.toLocaleDateString(locale)}</time></div>
          </div>
        </Link>)}</div>
      </div></section> : null
    case 'faq':
      return section.items.length > 0 ? <section className="sec demo-compact" id="faq" aria-labelledby="faq-title"><div className="container faq-wrap">
        <div className="faq-side"><Heading id="faq" section={section} locale={locale} />
          {visible('/dashboard/tickets', data) && <div className="card">
            <strong>{fa ? 'پاسخ را پیدا نکردید؟' : 'Still have a question?'}</strong>
            <p>{fa ? 'از پنل کاربری با پشتیبانی تماس بگیرید.' : 'Reach support from your account.'}</p>
            <Link href="/dashboard/tickets" className="btn btn-primary">{fa ? 'ثبت تیکت' : 'Open a ticket'}</Link>
          </div>}
        </div>
        <div>{section.items.map((item, index) => <details className="qa" key={item.title.fa} open={index === 0}>
          <summary>{text(item.title, locale)}<span className="plus" aria-hidden="true">+</span></summary>
          <div className="ans"><p>{text(item.text, locale)}</p></div>
        </details>)}</div>
      </div></section> : null
    case 'cta':
      return visible(section.action.href, data) ? <section className="cta" id={section.id} aria-labelledby={`${section.id}-title`}>
        <h2 id={`${section.id}-title`}>{text(section.title, locale)}</h2><p>{text(section.description, locale)}</p>
        <Link className="btn btn-primary" href={section.action.href}>{text(section.action.label, locale)}</Link>
      </section> : null
    case 'steps':
      return site.sections.some(item => item.enabled && item.kind === 'features') ? null : <Steps {...props} />
    case 'plans':
      return visible('/plans', data) && data.plans.length > 0 ? <section className="sec container" id={section.id}>
        <Heading id={section.id} section={section} locale={locale} /><ThemePlanCards plans={data.plans} tomanRate={data.tomanRate} showWallet={false} />
      </section> : null
    case 'form': {
      const form = data.forms.find(item => item.slug === section.formSlug)
      return form ? <section className="sec container" id={section.id}>
        <Heading id={section.id} section={section} locale={locale} /><ThemePublicForm form={form} />
      </section> : null
    }
    default:
      return section.items.length ? <Steps {...props} /> : null
  }
}
