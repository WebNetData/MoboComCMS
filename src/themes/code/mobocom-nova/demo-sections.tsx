import type { ReactNode } from 'react'
import { Link, ThemeIcon, ThemeNavigationIcon } from '@/themes/sdk/client'
import { themeImage, ThemePlanCards, ThemePublicForm } from '@/themes/sdk/server'
import Image from './image'
import ProductsReference from './products-reference'
import { mediaNames, serviceLinks, text, visible, type SectionProps } from './content'

const entertainment = [
  ['music', 'music', 'music'], ['cinema', 'film', 'cinema'],
  ['games', 'gamepad', 'games'], ['software', 'code', 'software'],
] as const

export function Heading({ section, locale, action, id }: Pick<SectionProps, 'section' | 'locale'> & { action?: ReactNode; id: string }) {
  return <div className="nv-heading"><div>
    {text(section.eyebrow, locale) && <span className="nv-overline">{text(section.eyebrow, locale)}</span>}
    <h2 id={`${id}-title`}>{text(section.title, locale)}</h2>
    {text(section.description, locale) && <p>{text(section.description, locale)}</p>}
  </div>{action}</div>
}

function Arrow({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="link-arrow">{children}<ThemeIcon name="arrow" className="nova-directional" size={18} /></Link>
}

function Directory({ section, site, data, locale }: SectionProps) {
  const links = serviceLinks(section, site, data)
  return links.length ? <section className="nv-slice nv-width" id="world" aria-labelledby="world-title">
    <Heading id="world" section={section} locale={locale} />
    <div className="nv-compass">
      {links.map(item => <Link className="nv-tile" key={item.href} href={item.href} data-destination={item.href}>
        <span className="nv-emblem"><ThemeNavigationIcon name={item.icon || 'layers'} size={31} /></span>
        <span>{text(item.title, locale)}</span>
        {text(item.text, locale) && <small>{text(item.text, locale)}</small>}
      </Link>)}
    </div>
  </section> : null
}

function Releases({ section, site, data, locale }: SectionProps) {
  const shelf = entertainment.flatMap(([kind, icon]) => {
    const href = '/' + kind
    if (!visible(href, data)) return []
    const menu = site.navigation.find(link => link.href === href && link.enabled !== false)
    const release = data.showcase.find(item => item.kind === kind && visible(item.href, data))
    return [{ kind, icon, href, label: text(menu?.label || mediaNames[kind], locale), release }]
  })
  const discussions = data.showcase.filter(item => item.kind === 'forum' && visible(item.href, data))
  if (!shelf.length && !discussions.length) return null
  return <section className="nv-slice nv-releases" id="fun" aria-labelledby="fun-title"><div className="nv-width">
    <Heading section={section} locale={locale} id="fun" />
    <div className="nv-shelf">{shelf.map(({ kind, icon, href, label, release }) =>
      <article key={kind} data-destination={href}>
        <Link className="nv-poster" href={release?.href || href}>
          <Image icon={icon} src={release && themeImage(release.image || release.cover, 720)} />
          <strong dir="auto">{release?.title || label}</strong>
        </Link>
        <Arrow href={href}>{label}</Arrow>
      </article>)}</div>
    {!!discussions.length && <section className="nv-topics">
      <h3>{locale === 'fa' ? 'گفت‌وگوهای تازه' : 'Latest discussions'}</h3>
      <ul>{discussions.map(item => <li key={item.href}><Arrow href={item.href}>{item.title}</Arrow></li>)}</ul>
    </section>}
  </div></section>
}

function Steps({ section, site, data, locale }: SectionProps) {
  const fa = locale === 'fa'
  const steps = site.sections.find(block => block.enabled && block.kind === 'steps')
  const telegram = /^[a-zA-Z0-9_]{5,32}$/.test(data.telegramBot) ? data.telegramBot : ''
  const buying = section.kind !== 'steps' && visible('/products', data) ? [
    { title: fa ? 'انتخاب محصول' : 'Choose a product', detail: fa ? 'محصولات فیزیکی و مجازی فروشگاه' : 'Physical and digital products', href: '/products' },
    { title: fa ? 'پرداخت امن' : 'Pay securely', detail: fa ? 'پرداخت از مسیر سبد خرید' : 'Checkout from your cart', href: '/cart' },
    { title: fa ? 'تحویل' : 'Delivery', detail: fa ? 'وضعیت ارسال در سفارش‌های شما' : 'Track delivery from your orders', href: '/dashboard/orders' },
  ] : []
  const process = section.kind !== 'features' ? [] : steps ? steps.items.map(item => ({ title: text(item.title, locale), detail: text(item.text, locale), href: visible(item.href, data) ? item.href : '' })) : buying
  return <section className="nv-slice nv-width nv-guide" id={section.id} aria-labelledby={`${section.id}-title`}><div>
    <Heading id={section.id} section={section} locale={locale} />
    <div className="nv-index">{section.items.map(item => <article key={item.title.fa || item.title.en}>
      <ThemeIcon name={item.icon || 'check'} size={24} />
      <div><h3>{visible(item.href, data) ? <Link href={item.href}>{text(item.title, locale)}</Link> : text(item.title, locale)}</h3>
        <p>{text(item.text, locale)}</p></div>
    </article>)}</div>
    {process.length > 0 && <div className="steps">{process.map((item, index) => <div className="step" key={item.title}>
      <i aria-hidden="true">{(index + 1).toLocaleString(locale)}</i>
      <h4>{item.href ? <Link href={item.href}>{item.title}</Link> : item.title}</h4><p>{item.detail}</p>
    </div>)}</div>}
    {telegram && section.kind === 'features' && <div className="band">
      <div><h3>{fa ? 'موبوکام در تلگرام هم همراهت است' : 'MoboCom on Telegram'}</h3>
        <p>{fa ? 'خرید و پیگیری سفارش‌ها در مینی‌اپ تلگرام موبوکام.' : 'Shop and track orders in the MoboCom mini app.'}</p>
        <a className="btn" href={`https://t.me/${telegram}`}>{fa ? 'باز کردن مینی‌اپ' : 'Open the mini app'}</a></div>
      <ThemeIcon name="telegram" size={38} />
    </div>}
  </div></section>
}

export default function Collection({ section, site, data, locale }: SectionProps) {
  const props = { section, site, data, locale }
  const fa = locale === 'fa'
  switch (section.kind) {
    case 'services': return <Directory {...props} />
    case 'products':
      return visible('/products', data) && data.products.length > 0 ? <section className="nv-slice" id="shop" aria-labelledby="shop-title"><div className="nv-width">
        <ProductsReference products={data.products.map(product => ({ ...product, coverSrc: themeImage(product.image, 480) }))} locale={locale}
          heading={<Heading id="shop" section={section} locale={locale} />} />
        <div className="nv-more"><Link className="btn btn-primary" href="/products">{fa ? 'ورود به فروشگاه' : 'Visit the store'}</Link></div>
      </div></section> : null
    case 'showcase': return <Releases {...props} />
    case 'features': return <Steps {...props} />
    case 'posts':
      return visible('/blog', data) && data.posts.length > 0 ? <section className="nv-slice" id="mag" aria-labelledby="mag-title"><div className="nv-width">
        <Heading id="mag" section={section} locale={locale} action={<Arrow href="/blog">{fa ? 'همهٔ مطالب مجله' : 'All magazine articles'}</Arrow>} />
        <div className="nv-journal">{data.posts.slice(0, 5).map((post, index) => <Link className="nv-story" key={post.id} href={post.translatedPath || `/blog/${post.slug}`} translate={post.translatedPath ? 'no' : undefined}>
          <div className="nv-cover"><Image src={themeImage(post.cover, index ? 240 : 720)} icon="book" /></div>
          <div className="mbody">
            {post.category && <small>{fa ? post.category.name : post.category.nameEn || post.category.name}</small>}
            <h3>{fa ? post.title : post.titleEn || post.title}</h3><p>{fa ? post.excerpt : post.translatedPath ? post.excerptEn : post.excerptEn || post.excerpt}</p>
            <div className="rt"><time dateTime={post.publishedAt.toISOString()}>{post.publishedAt.toLocaleDateString(locale)}</time></div>
          </div>
        </Link>)}</div>
      </div></section> : null
    case 'faq':
      return section.items.length > 0 ? <section className="nv-slice" id="faq" aria-labelledby="faq-title"><div className="nv-width nv-questions">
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
      return visible(section.action.href, data) ? <section className="nv-callout nv-width" id={section.id} aria-labelledby={`${section.id}-title`}>
        <h2 id={`${section.id}-title`}>{text(section.title, locale)}</h2><p>{text(section.description, locale)}</p>
        <Link className="btn btn-primary" href={section.action.href}>{text(section.action.label, locale)}</Link>
      </section> : null
    case 'steps':
      return site.sections.some(item => item.enabled && item.kind === 'features') ? null : <Steps {...props} />
    case 'plans':
      return visible('/plans', data) && data.plans.length > 0 ? <section className="nv-slice nv-width" id={section.id}>
        <Heading id={section.id} section={section} locale={locale} /><ThemePlanCards plans={data.plans} tomanRate={data.tomanRate} showWallet={false} />
      </section> : null
    case 'form': {
      const form = data.forms.find(item => item.slug === section.formSlug)
      return form ? <section className="nv-slice nv-width" id={section.id}>
        <Heading id={section.id} section={section} locale={locale} /><ThemePublicForm form={form} />
      </section> : null
    }
    default:
      return section.items.length ? <Steps {...props} /> : null
  }
}
