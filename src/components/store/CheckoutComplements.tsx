import Link from '@/components/AppLink'

export default function CheckoutComplements({ items, fa }: {
  items: readonly { id: number; slug: string; name: string; nameEn: string }[]
  fa: boolean
}) {
  if (!items.length) return null
  return <details className="sx-purchase-guides" dir={fa ? 'rtl' : 'ltr'}>
    <summary>{fa ? 'کالاهای مکمل سبد شما' : 'Products that complement your cart'}</summary>
    <p className="muted text-sm mt-3">{fa ? 'صفحهٔ کالا در زبانهٔ جدید باز می‌شود.' : 'Product pages open in a new tab.'}</p>
    <ul className="mt-3">
      {items.map(item => <li key={item.id}>
        <Link href={`/products/${encodeURIComponent(item.slug)}`} target="_blank" rel="noopener noreferrer">
          <bdi>{fa ? item.name : item.nameEn || item.name}</bdi>
        </Link>
      </li>)}
    </ul>
  </details>
}
