import {
  DEFAULT_FOOTER_ACCOUNT, flattenMenu, Link, localizeMenu, themeContactSocialHref, ThemeIcon, ThemeNewsletterForm,
  ThemePluginOutlet, ThemeTrustSeals, useThemeI18n, useThemeMenuLocale, useThemeSite, type PublicMenuLink,
} from '@/themes/sdk/client'
import type { ThemeFooterProps } from '@/themes/types'
import Brand from './brand'

const shop = new Set(['/products', '/cart', '/files', '/prompts', '/cloud', '/pay'])
const media = new Set(['/blog', '/music', '/cinema', '/games', '/software', '/celebrities'])
const community = new Set(['/forum', '/businesses', '/p/contact'])
const networks = [['telegram', 'send', 'تلگرام', 'Telegram'], ['instagram', 'instagram', 'اینستاگرام', 'Instagram'], ['x', 'external', 'ایکس', 'X']] as const

function unique(links: PublicMenuLink[]) {
  return links.filter((item, index) => links.findIndex(other => other.href === item.href) === index)
}

function FooterLinks({ title, links }: { title: string; links: PublicMenuLink[] }) {
  if (!links.length) return null
  return <section className="m9-footer-links"><h2>{title}</h2><ul>{links.map(link => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}</ul></section>
}

export default function Footer({ navPages }: ThemeFooterProps) {
  const site = useThemeSite()
  const { locale } = useThemeI18n()
  const menuLocale = useThemeMenuLocale(locale)
  const fa = locale === 'fa'
  const explore = unique(flattenMenu(localizeMenu(site.footerExplore ?? site.navigation, menuLocale)))
  const resources = unique([
    ...flattenMenu(localizeMenu(site.footer, menuLocale)),
    ...explore.filter(link => community.has(link.href)),
    ...localizeMenu(site.footerAccount ?? DEFAULT_FOOTER_ACCOUNT, menuLocale),
    ...(navPages || []).map(page => ({ href: `/p/${page.slug}`, label: fa ? page.title : page.titleEn || page.title })),
  ])
  const contact = site.contact
  const intro = site.sections.find(section => section.enabled && section.kind === 'hero')?.description ?? site.copyright
  const socials = networks.flatMap(([network, icon, persian, english]) => {
    const value = contact?.[network]
    return value ? [{ href: themeContactSocialHref(network, value), icon, label: fa ? persian : english }] : []
  })

  return <>
    <ThemePluginOutlet slot="site.before-footer" site={site} locale={locale} />
    <footer className="m9-site-footer" data-testid="site-footer">
      <div className="m9-wrap">
        <div className="m9-footer-columns">
          <section className="m9-footer-brand">
            <Brand footer />
            <p>{intro[menuLocale] || intro[locale] || intro.fa}</p>
            {(socials.length > 0 || contact?.email) && <div className="m9-socials">
              {socials.map(link => <a key={link.href} href={link.href} aria-label={link.label}><ThemeIcon name={link.icon} size={17} /></a>)}
              {contact?.email && <a href={`mailto:${contact.email}`} aria-label={fa ? 'ایمیل' : 'Email'}><ThemeIcon name="mail" size={17} /></a>}
            </div>}
          </section>
          <FooterLinks title={fa ? 'فروشگاه' : 'Store'} links={explore.filter(link => shop.has(link.href))} />
          <FooterLinks title={fa ? 'سرگرمی' : 'Entertainment'} links={explore.filter(link => media.has(link.href))} />
          <FooterLinks title={site.brand} links={resources} />
          <section className="m9-newsletter">
            <h2>{fa ? `خبرنامهٔ ${site.brand}` : `${site.brand} newsletter`}</h2>
            <p>{fa ? 'تازه‌ترین مطالب و پیشنهادها در ایمیل شما.' : 'Get the latest articles and offers by email.'}</p>
            <ThemeNewsletterForm compact />
          </section>
        </div>
        <ThemeTrustSeals className="m9-seals" />
        <div className="m9-footer-bottom"><span>© {site.footerYear && <bdi>{site.footerYear}</bdi>} {site.brand}</span><span>{fa ? 'همهٔ حقوق محفوظ است' : 'All rights reserved'}</span></div>
      </div>
    </footer>
    <ThemePluginOutlet slot="site.after-footer" site={site} locale={locale} />
  </>
}
