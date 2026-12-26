import {
  flattenMenu, Link, localizeMenu, ThemeIcon, ThemeNewsletterForm, ThemePluginOutlet, ThemeTrustSeals,
  useThemeI18n, useThemeMenuLocale, useThemeModuleEnabled, useThemeSite, type PublicMenuLink,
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

function List({ title, links, icon }: { title: string; links: PublicMenuLink[]; icon: string }) {
  return links.length > 0 && <section className="nova-footer-panel"><h3><ThemeIcon name={icon} size={19} />{title}</h3><ul>{links.map(link =>
    <li key={link.href}><Link href={link.href}>{link.label}</Link></li>
  )}</ul></section>
}

export default function Footer({ navPages }: ThemeFooterProps) {
  const site = useThemeSite()
  const { locale } = useThemeI18n()
  const menuLocale = useThemeMenuLocale(locale)
  const store = useThemeModuleEnabled('store')
  const help = useThemeModuleEnabled('support')
  const fa = locale === 'fa'
  const links = localizeMenu(site.footerExplore ?? site.navigation, menuLocale)
  const media = [...new Map(links.filter(link => entertainment.has(link.href)).map(link => [link.href, link])).values()]
  const resources = [...new Map([
    ...links.filter(link => ['/blog', '/forum', '/prompts'].includes(link.href)),
    ...flattenMenu(localizeMenu(site.footer, menuLocale)),
    ...(navPages || []).map(page => ({ href: `/p/${page.slug}`, label: fa ? page.title : page.titleEn || page.title })),
  ].filter(link => link.href !== '#').map(link => [link.href, link])).values()]
  const shop = store ? storeLinks.map(([href, persian, english]) => ({ href, label: fa ? persian : english })) : []
  const intro = site.sections.find(section => section.enabled && section.kind === 'hero')?.description ?? site.copyright

  return <div className="nv-end">
    <ThemePluginOutlet slot="site.before-footer" site={site} locale={locale} />
    <footer className="nv-footer" data-testid="site-footer">
      <div className="nv-width">
        <div className="nv-signature">
          <div><Brand footer /><p>{intro[menuLocale] || intro[locale] || intro.fa}</p></div>
          <ThemeNewsletterForm compact />
        </div>
        <div className="nv-sitemap">
          <List title={fa ? 'فروشگاه' : 'Store'} links={shop} icon="bag" />
          <List title={fa ? 'سرگرمی' : 'Entertainment'} links={media} icon="film" />
          <List title={fa ? 'راهنما و پیوندها' : 'Resources'} links={resources} icon="layers" />
          <ThemeTrustSeals className="nv-seals" />
        </div>
        <div className="nv-legal">
          <span>© {site.footerYear && <bdi>{site.footerYear}</bdi>} {site.brand} · {site.copyright[menuLocale] || site.copyright[locale] || site.copyright.fa}</span>
          {help && <Link href="/dashboard/tickets"><ThemeIcon name="chat" size={18} />{fa ? 'پشتیبانی' : 'Support'}</Link>}
          <a href="#">{fa ? 'ابتدای صفحه' : 'Back to top'} ↑</a>
        </div>
      </div>
    </footer>
    <ThemePluginOutlet slot="site.after-footer" site={site} locale={locale} />
  </div>
}
