import {
  flattenMenu, Link, localizeMenu, ThemeIcon, ThemeNewsletterForm, ThemePluginOutlet, ThemeTrustSeals,
  useThemeI18n, useThemeModuleEnabled, useThemeSite, type PublicMenuLink,
} from '@/themes/sdk/client'
import type { ThemeFooterProps } from '@/themes/types'
import Brand from './brand'

const entertainment = new Set(['/music', '/cinema', '/games', '/software'])
const storeLinks = [
  ['/products?kind=VIRTUAL', 'محصولات مجازی', 'Digital products'],
  ['/products?kind=PHYSICAL', 'کالای فیزیکی', 'Physical goods'],
  ['/products', 'همهٔ محصولات', 'All products'],
  ['/cart', 'سبد خرید', 'Shopping cart'],
] as const

function List({ title, links }: { title: string; links: PublicMenuLink[] }) {
  return links.length > 0 && <div><h5>{title}</h5><ul>{links.map(link =>
    <li key={link.href}><Link href={link.href}>{link.label}</Link></li>
  )}</ul></div>
}

export default function Footer({ navPages }: ThemeFooterProps) {
  const site = useThemeSite()
  const { locale } = useThemeI18n()
  const store = useThemeModuleEnabled('store')
  const help = useThemeModuleEnabled('support')
  const fa = locale === 'fa'
  const links = localizeMenu(site.footerExplore ?? site.navigation, locale)
  const media = links.filter(link => entertainment.has(link.href))
  const resources = [...new Map([
    ...links.filter(link => ['/blog', '/forum'].includes(link.href)),
    ...flattenMenu(localizeMenu(site.footer, locale)),
    ...(navPages || []).map(page => ({ href: `/p/${page.slug}`, label: fa ? page.title : page.titleEn || page.title })),
  ].map(link => [link.href, link])).values()]
  const shop = store ? storeLinks.map(([href, persian, english]) => ({ href, label: fa ? persian : english })) : []
  const intro = site.sections.find(section => section.enabled && section.kind === 'hero')?.description ?? site.copyright

  return <div className="nova-demo">
    <ThemePluginOutlet slot="site.before-footer" site={site} locale={locale} />
    <footer className="nova-ref-footer" data-testid="site-footer">
      <div className="big-word" aria-hidden="true">MOBOCOM</div>
      <div className="container">
        <div className="fgrid">
          <div className="demo-footer-brand"><Brand footer /><p>{intro[locale] || intro.fa}</p><div className="demo-news"><ThemeNewsletterForm compact /></div></div>
          <List title={fa ? 'فروشگاه' : 'Store'} links={shop} />
          <List title={fa ? 'سرگرمی' : 'Entertainment'} links={media} />
          <List title={site.brand} links={resources} />
        </div>
        <ThemeTrustSeals className="demo-seals" />
        <div className="copy"><span>© {site.footerYear && <bdi>{site.footerYear}</bdi>} {site.brand}</span><span>{site.copyright[locale] || site.copyright.fa}</span></div>
      </div>
    </footer>
    {help && <Link className="demo-support" href="/dashboard/tickets" aria-label={fa ? 'پشتیبانی' : 'Support'}><ThemeIcon name="chat" size={25} /></Link>}
    <ThemePluginOutlet slot="site.after-footer" site={site} locale={locale} />
  </div>
}
