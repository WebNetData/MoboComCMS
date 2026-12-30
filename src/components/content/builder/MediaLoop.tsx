import type { ReactNode } from 'react'
import Link from '@/components/AppLink'
import type { BuilderMediaFeed } from '@/modules/media/server/queries'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import type { BuilderValues } from '@/modules/site/domain/builder-surfaces'
import { deckOptions } from '@/modules/site/domain/builder-deck'
import { alternateCard, loopCardClass } from '@/modules/site/domain/builder-grid'
import { LiveGrid } from './FeedGrid'
import { mediaLoopValues } from './media-loop-values'
import MediaListLayout, { type MediaListLink } from './MediaListLayout'

type Props = {
  widget: BuilderWidget
  feed: BuilderMediaFeed
  title: string
  more: MediaListLink | null
  fa: boolean
  preview?: boolean
  resolve: (id: string) => ((values: BuilderValues) => ReactNode) | undefined
}

function coverRatio(kind: BuilderMediaFeed['kind'], ratio: string) {
  if (ratio && ratio !== 'auto') return ratio
  if (kind === 'tracks' || kind === 'albums') return 'square'
  return kind === 'titles' ? 'poster' : 'landscape'
}

function cardTemplates(props: BuilderWidget['props'], resolve: Props['resolve']) {
  const chosen = props.cardId ? resolve(props.cardId) : undefined
  const primary = chosen ?? resolve('loop-feature')
  const alternate = props.alternateCardId ? resolve(props.alternateCardId) : undefined
  const missing = (props.cardId && !chosen) || (props.alternateCardId && !alternate)
  return { primary, alternate, missing }
}

/** Resolve each design once. Only the projected labels and rendered cards cross the client boundary. */
export default function MediaLoop({ widget, feed, title, more, fa, preview, resolve }: Props) {
  const { props } = widget
  const { primary, alternate, missing } = cardTemplates(props, resolve)
  const rows = mediaLoopValues(feed, fa)
  const entries = rows.map(({ id, values: { title, category } }) => ({ id, title, category }))
  const cards = rows.map(({ id, values }, index) => {
    const featured = !!alternate && alternateCard(index, props.alternateEvery)
    const template = featured ? alternate : primary
    return <Link key={id} href={values.url} className={loopCardClass(props, featured)}>
      {template ? template(values) : <h3>{values.title}</h3>}
    </Link>
  })
  const label = title || rows[0]?.values.kind || (fa ? 'رسانه‌ها' : 'Media')
  return <div className="br-media-loop" data-media-loop={props.presentation}
    data-card-ratio={coverRatio(feed.kind, props.mediaRatio)} data-card-fit={props.mediaFit}>
    <MediaListLayout title={title} more={more} fa={fa} props={props}>
      {preview && missing && <p role="status">{fa
        ? 'یکی از قالب‌های کارت در دسترس نیست. برای آن موارد کارت جایگزین نمایش داده می‌شود.'
        : 'A card template is unavailable. The list uses a fallback for those cards.'}</p>}
      <LiveGrid key={props.source} kind="media-grid" fa={fa} entries={entries} label={label}
        filter={props.filter} pageSize={Number(props.pageSize)} navigation={props.paginationStyle}
        deck={props.presentation === 'slides' ? deckOptions(props) : undefined}
        masonry={props.presentation === 'masonry'}>{cards}</LiveGrid>
    </MediaListLayout>
  </div>
}
