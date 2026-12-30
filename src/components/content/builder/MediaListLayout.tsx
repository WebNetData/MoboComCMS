import type { ReactNode } from 'react'
import Link from '@/components/AppLink'
import type { BuilderWidget } from '@/modules/site/domain/builder'

export type MediaListLink = { href: string; label: string }

type Props = {
  title: string
  more: MediaListLink | null
  fa: boolean
  native?: boolean
  props: BuilderWidget['props']
  children: ReactNode
}

function linkClass(style: string, native: boolean) {
  switch (style) {
    case 'primary': return 'btn btn-primary btn-sm'
    case 'ghost': return 'btn btn-ghost btn-sm'
    case 'text': return 'br-media-text'
    default: return native ? 'md-more' : 'btn btn-ghost btn-sm'
  }
}

function ListLink({ title, more, fa, native = false, props }: Omit<Props, 'children'>) {
  if (!more) return null
  const original = native ? (fa ? 'همه ←' : 'All →') : (fa ? 'مشاهدهٔ همه' : 'View all')
  const label = more.label || original
  return <Link href={more.href} className={linkClass(props.moreStyle, native)}
    data-media-more={props.morePosition === 'footer' ? 'footer' : 'header'} aria-label={title ? label + ' · ' + title : undefined}>
    {label}
  </Link>
}

/** Keep the original headings and links in both layouts unless the author customizes them. */
export default function MediaListLayout({ children, ...settings }: Props) {
  const { title, native, props, more } = settings
  const below = props.morePosition === 'footer'
  const link = more && <ListLink {...settings} />
  return <>
    {(title || (link && !below)) && <div className="md-shelf-head br-media-head">
      {title ? <h2>{title}</h2> : native && <span />}
      {!below && link}
    </div>}
    {children}
    {below && link && <div className="br-media-foot">{link}</div>}
  </>
}
