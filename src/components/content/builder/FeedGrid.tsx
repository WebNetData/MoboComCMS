import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import Link from '@/components/AppLink'
import { plainText } from '@/shared/text/plain'
import { formatAmount } from '@/shared/money/format'
import type { LandingPost, LandingProduct } from '@/modules/site/domain/homepage'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import type { BuilderValues } from '@/modules/site/domain/builder-surfaces'
import { GRID_HEADER, appendsCards, gridWindow, gridRequest, alternateCard } from '@/modules/site/domain/builder-grid'
import { deckOptions } from '@/modules/site/domain/builder-deck'
import FeedCarousel from './FeedCarousel'
import FeedMasonry from './FeedMasonry'
import { getPostPage, getProductPage, postQueryKey, productQueryKey, postQueryOf, productQueryOf, type BuilderContext, type GridPost } from '@/modules/site/server/builder-data'
import type { BuilderLocale } from './BuilderRenderer'
import GridControls, { FeedCover } from './LiveGrid'
import GridNavigator from './GridNavigator'

function LiveGrid(props: React.ComponentProps<typeof GridControls>) {
  if (props.deck || props.masonry) return <GridControls {...props} />
  if ((!props.filter || props.filter === 'none') && (!props.pageSize || props.pageSize >= props.entries.length)) {
    return <div className={'br-' + props.kind}>{props.children}</div>
  }
  return <GridControls {...props} />
}

type FeedProps = {
  widget: BuilderWidget
  kind: 'posts' | 'products'
  locale: BuilderLocale
  path?: string
  context: BuilderContext
  preview?: boolean
  alternate?: (values: BuilderValues) => ReactNode
  renderCard?: (values: BuilderValues) => ReactNode
  posts: Map<string, GridPost[]>
  products: Map<string, LandingProduct[]>
}

function cardValues(row: LandingProduct | LandingPost, fa: boolean) {
  const language = fa ? 'fa-IR' : 'en-US'
  const pick = (primary: string, secondary: string) => fa ? primary || secondary : secondary || primary
  const category = row.category ? pick(row.category.name, row.category.nameEn) : ''
  return 'publishedAt' in row ? {
    title: pick(row.title, row.titleEn), category, cover: row.cover, url: '/blog/' + row.slug,
    kind: fa ? 'مجله' : 'Journal', date: new Date(row.publishedAt).toLocaleDateString(language),
    excerpt: plainText(pick(row.excerpt, row.excerptEn), 120),
  } : {
    title: pick(row.name, row.nameEn), category, cover: row.image, url: '/products/' + row.slug,
    kind: fa ? 'محصول' : 'Product', price: formatAmount(row.price, row.currency, language),
  }
}

function defaultCard(values: ReturnType<typeof cardValues>, post: boolean) {
  const { title, cover, category, price, excerpt, date } = values
  const art = <FeedCover key={cover} source={cover} fallback={post ? 'HAPP / JOURNAL' : 'HAPP STORE'} />
  return post ? <>
    <div className="br-post-art">{art}</div>
    <div className="br-post-copy">
      <small>{category || 'JOURNAL'} · {date}</small>
      <h3>{title}</h3>
      <p>{excerpt}</p>
    </div>
  </> : <>
    <div className="br-product-art">{art}</div>
    <h3>{title}</h3>
    <strong>{price}</strong>
  </>
}

export default async function FeedGrid({ widget, kind, locale, path, context, preview, renderCard, alternate, posts, products }: FeedProps) {
  const { props, id } = widget
  const fa = locale === 'fa', journal = kind === 'posts'
  const heading = fa ? props.title || props.titleEn : props.titleEn || props.title
  const key = path ? createHash('sha256').update(JSON.stringify([path, id])).digest('hex').slice(0, 24) : id
  const facetMode = journal ? props.facetMode : undefined
  const deck = props.presentation === 'slides' ? deckOptions(props) : undefined
  const masonry = props.presentation === 'masonry'
  const request = props.paging === 'server'
    ? gridRequest(new URLSearchParams((await headers()).get(GRID_HEADER) || ''), key, props.filter, facetMode) : null
  const page = request ? (journal
    ? await getPostPage(postQueryOf(widget, context), request)
    : await getProductPage(productQueryOf(widget, context), request)) : null
  const rows = page ? page.rows : (journal ? posts.get(postQueryKey(postQueryOf(widget, context))) : products.get(productQueryKey(productQueryOf(widget, context)))) || []
  if (!rows.length && !request) return preview ? <div className="br-img-ph br-video-ph">{journal
    ? (fa ? 'مطلبی با این فیلتر پیدا نشد' : 'No posts match this filter')
    : (fa ? 'محصولی با این فیلتر پیدا نشد' : 'No products match this filter')}</div> : null
  const items = rows.map(row => ({ id: row.id, values: cardValues(row, fa) }))
  const append = appendsCards(props.paginationStyle)
  const segment = gridWindow(request?.page ?? 1, Number(props.limit), append)
  const cards = items.map(({ id, values }, index) => {
    const featured = alternate && alternateCard(segment.offset + index, props.alternateEvery)
    const template = featured ? alternate : renderCard
    const width = !deck && !masonry && featured && (props.alternateWidth === 'full' || (props.alternateWidth === 'wide' && Number(props.columnsD) >= 2))
      ? ' br-loop-' + props.alternateWidth : ''
    return <Link key={id} href={values.url} className={template ? 'br-loop-card' + width : journal ? 'br-post' : 'br-product'}>
      {template ? template(values) : defaultCard(values, journal)}
    </Link>
  })
  return <>
    {heading && <h2 className="br-h br-h-section">{heading}</h2>}
    {preview && ((props.cardId && !renderCard) || (props.alternateCardId && !alternate)) && <p role="status">{fa ? 'قالب کارت در دسترس نیست. کارت پیش‌فرض نمایش داده می‌شود.' : 'Card template unavailable. Showing default cards.'}</p>}
    {request && page ? <GridNavigator gridId={key} fa={fa} kind={kind} request={request} facetMode={facetMode}
      segment={append ? segment : undefined} automatic={props.paginationStyle === 'infinite'}
      filter={props.filter} groups={page.groups} pages={page.pages} label={heading} more={page.more} failed={page.failed} count={items.length}>
      {deck ? <FeedCarousel fa={fa} label={heading} options={deck} start={segment.start}
        rows={items.map(({ id, values }, index) => ({ id, title: values.title, card: cards[index] }))} />
        : masonry ? <FeedMasonry kind={kind}>{cards}</FeedMasonry> : <div className={'br-' + kind}>{cards}</div>}
    </GridNavigator>
      : <LiveGrid key={facetMode} kind={kind} fa={fa} filter={props.filter} facetMode={facetMode} pageSize={Number(props.pageSize)}
        navigation={props.paginationStyle} label={heading} deck={deck} masonry={masonry}
        entries={items.map(({ id, values: { title, category } }, index) => {
          const row = rows[index]
          return { id, title, category, ...('groups' in row && { groups: row.groups }) }
        })}>{cards}</LiveGrid>}
  </>
}
