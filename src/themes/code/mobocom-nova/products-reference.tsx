'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { Link, ThemeIcon, themeClientAmount } from '@/themes/sdk/client'
import type { ThemeHomeProps } from '@/themes/types'
import Image from './image'

type PreviewProduct = ThemeHomeProps['data']['products'][number] & { coverSrc: string }

export default function ProductsReference({ products, locale, heading }: { products: PreviewProduct[]; locale: string; heading: ReactNode }) {
  const fa = locale === 'fa'
  const tabs = [
    { id: 'all', label: fa ? 'همه' : 'All' },
    { id: 'VIRTUAL', label: fa ? 'مجازی' : 'Digital' },
    { id: 'PHYSICAL', label: fa ? 'فیزیکی' : 'Physical' },
  ]
  const [selected, setSelected] = useState('all')
  const [preview, setPreview] = useState<PreviewProduct | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const name = (product: PreviewProduct) => fa ? product.name : product.nameEn || product.name
  const category = (product: PreviewProduct) => fa ? product.category?.name : product.category?.nameEn || product.category?.name
  const kind = (product: PreviewProduct) => product.kind === 'PHYSICAL' ? (fa ? 'کالای فیزیکی' : 'Physical goods') : (fa ? 'محصول مجازی' : 'Digital product')
  const price = (product: PreviewProduct) => product.price > 0 && themeClientAmount(product.price, product.currency, locale)
  const items = products.filter(product => selected === 'all' || selected === product.kind)

  function move(direction: 1 | -1) {
    const node = rail.current
    if (node) node.scrollBy({ left: (getComputedStyle(node).direction === 'rtl' ? -1 : 1) * direction * node.clientWidth, behavior: 'auto' })
  }

  return <>
    <div className="demo-product-heading">{heading}<div className="product-controls">
      <div className="tabs" role="group" aria-label={fa ? 'نوع محصول' : 'Product type'}>
        {tabs.map(tab => <button key={tab.id} className={`tab${selected === tab.id ? ' active' : ''}`} type="button" aria-pressed={selected === tab.id}
          onClick={() => { setSelected(tab.id); if (rail.current) rail.current.scrollLeft = 0 }}>{tab.label}</button>)}
      </div>
      <div className="car-nav">
        <button type="button" onClick={() => move(-1)} aria-label={fa ? 'محصولات قبلی' : 'Previous products'}>›</button>
        <button type="button" onClick={() => move(1)} aria-label={fa ? 'محصولات بعدی' : 'Next products'}>‹</button>
      </div>
    </div></div>
    {items.length > 0 ? <div className="car-wrap"><div className="car" ref={rail}>
      {items.map((product, index) => <article className="pcard" data-nova-pointer="tilt" key={product.id}>
        <div className={`pimg g${index % 4 + 1}`}>
          <Image src={product.coverSrc} icon={product.kind === 'PHYSICAL' ? 'bag' : 'bolt'} />
          <span className="type">{kind(product)}</span>
          <button type="button" className="qv" onClick={() => { setPreview(product); dialog.current?.showModal() }}>
            {fa ? 'مشاهدهٔ سریع' : 'Quick view'}
          </button>
        </div>
        <h4><Link href={`/products/${product.slug}`}>{name(product)}</Link></h4>
        {category(product) && <div className="meta">{category(product)}</div>}
        <div className="foot">
          {price(product) ? <bdi className="price">{price(product)}</bdi> : <Link className="link-arrow" href={`/products/${product.slug}`}>{fa ? 'جزئیات محصول' : 'Product details'}</Link>}
          <Link className="add" href={`/products/${product.slug}`} aria-label={`${fa ? 'انتخاب و خرید' : 'Choose and buy'} ${name(product)}`}>
            <ThemeIcon name="plus" size={20} />
          </Link>
        </div>
      </article>)}
    </div></div> : <p className="demo-no-products" role="status">{fa ? 'در این دسته محصولی برای نمایش وجود ندارد.' : 'There are no products in this group.'}</p>}
    <dialog className="demo-qv" ref={dialog} aria-labelledby={titleId}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      {preview && <div className="box">
        <form method="dialog"><button className="x" type="submit" aria-label={fa ? 'بستن' : 'Close'}><ThemeIcon name="close" size={22} /></button></form>
        <div className="mi"><Image src={preview.coverSrc} icon="bag" /></div>
        <div className="mt"><span className="eyebrow">{kind(preview)}</span><h3 id={titleId}>{name(preview)}</h3>
          {category(preview) && <p>{category(preview)}</p>}
          <bdi className="price">{price(preview)}</bdi>
          <Link href={`/products/${preview.slug}`} className="btn btn-primary" onClick={() => dialog.current?.close()}>
            {fa ? 'مشاهده و انتخاب محصول' : 'View and choose product'}
          </Link>
        </div>
      </div>}
    </dialog>
  </>
}
