import Link from '@/components/AppLink'
import type { PublicPageLink } from '@/modules/site/server/public-pages'

export default function PurchaseGuideLinks({ pages }: { pages: readonly PublicPageLink[] }) {
  if (!pages.length) return null
  return <nav className="sx-purchase-guides" aria-label="راهنمای خرید">
    <h2>پیش از خرید بخوانید</h2>
    <ul>{pages.map(page => <li key={page.id}><Link href={page.href}>{page.title}</Link></li>)}</ul>
  </nav>
}
