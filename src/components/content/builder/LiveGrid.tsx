'use client'

import SiteImage from '@/components/media/SiteImage'
import { appendsCards, type GridGroup } from '@/modules/site/domain/builder-grid'
import GridMore from './GridMore'
import type { DeckOptions } from '@/modules/site/domain/builder-deck'
import FeedCarousel from './FeedCarousel'
import FeedMasonry from './FeedMasonry'
import CategoryChoices from './CategoryChoices'
import GridPages from './GridPages'
import { useState, type CSSProperties, type ReactNode } from 'react'
import './interactive-design.css'

const normalize = (value: string) => value.trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]/g, '')

/** Only the server-authorized list is filtered. Card markup stays with its original renderer. */
export default function GridControls({ kind, fa, filter, pageSize, entries, children, facetMode, navigation, label, deck, masonry }: {
  deck?: DeckOptions
  masonry?: boolean
  navigation?: string
  label?: string
  facetMode?: string
  kind: 'products' | 'posts' | 'media-grid'
  fa: boolean
  filter: string
  pageSize: number
  entries: { id: number; title: string; category: string; groups?: GridGroup[] }[]
  children: ReactNode[]
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [chosen, setChosen] = useState<number[]>([])
  const [requested, setRequested] = useState(0)
  const groups = Array.from(new Set(entries.map(row => row.category).filter(Boolean)))
  const search = filter === 'both' || filter === 'search'
  const showGroups = filter === 'both' || filter === 'category'
  const mode = showGroups && facetMode !== 'primary' ? facetMode : undefined
  const available = new Map<number, GridGroup>()
  if (mode) for (const row of entries) for (const group of row.groups ?? []) available.set(group.id, group)
  const active = chosen.filter(id => available.has(id))
  const categories = showGroups && !mode && groups.length > 0
  const selected = categories && groups.includes(category) ? category : ''
  const term = search ? normalize(query) : ''
  const rows = entries.map((row, i) => ({ ...row, card: children[i] })).filter(row => {
    if (term && !normalize(row.title).includes(term)) return false
    if (!active.length) return !selected || row.category === selected
    const includes = (id: number) => row.groups?.some(group => group.id === id)
    return mode === 'all' ? active.every(includes) : active.some(includes)
  })
  const limit = pageSize || entries.length || 1
  const count = Math.ceil(rows.length / limit)
  const page = Math.max(0, Math.min(requested, count - 1))
  const append = appendsCards(navigation)
  const current = rows.slice(append ? 0 : page * limit, (page + 1) * limit)
  const name = kind === 'media-grid' ? label || (fa ? 'رسانه‌ها' : 'Media')
    : kind === 'posts' ? (fa ? 'مطالب' : 'Posts') : (fa ? 'محصولات' : 'Products')
  return <>
    {(search || categories || available.size > 0) && <div className="bri-choice">
      {mode && available.size > 0 && <CategoryChoices mode={mode} fa={fa} selected={active} groups={[...available.values()]}
        change={ids => { setChosen(ids); setRequested(0) }} />}
      {search && <input className="input" type="search" aria-label={name} placeholder={fa ? 'جست‌وجو در ' + name : 'Search ' + name} value={query} onChange={event => { setQuery(event.target.value); setRequested(0) }} />}
      {categories && <select className="select" aria-label={fa ? 'دسته‌بندی ' + name : name + ' category'} value={selected} onChange={event => { setCategory(event.target.value); setRequested(0) }}>
        <option value="">{fa ? 'همهٔ دسته‌ها' : 'All categories'}</option>
        {groups.map(group => <option key={group} value={group}>{group}</option>)}
      </select>}
    </div>}
    {deck ? <FeedCarousel rows={current} label={label || name} fa={fa} options={deck} start={append ? page * limit : 0} />
      : masonry ? <FeedMasonry kind={kind}>{current.map(row => row.card)}</FeedMasonry>
        : <div className={'br-' + kind}>{current.map(row => row.card)}</div>}
    {!rows.length && <p role="status">{fa ? 'موردی پیدا نشد.' : 'No matches.'}</p>}
    {append && count > 1 && <GridMore fa={fa} label={label || name} page={page + 1} count={current.length}
      automatic={navigation === 'infinite'} more={page + 1 < count} go={n => setRequested(n - 1)} />}
    {navigation === 'numbers' && count > 1 && <GridPages fa={fa} label={label || name} page={page + 1} pages={count} go={n => setRequested(n - 1)} />}
    {!append && navigation !== 'numbers' && count > 1 && <div className="bri-caption">
      <button type="button" className="btn btn-ghost" disabled={!page} onClick={() => setRequested(page - 1)}>{fa ? 'قبلی' : 'Previous'}</button>
      <span role="status">{fa ? `صفحهٔ ${page + 1} از ${count}` : `Page ${page + 1} of ${count}`}</span>
      <button type="button" className="btn btn-ghost" disabled={page >= count - 1} onClick={() => setRequested(page + 1)}>{fa ? 'بعدی' : 'Next'}</button>
    </div>}
  </>
}

/** Keep the original card size and branding when an imported cover no longer loads. */
export function FeedCover({ source, fallback }: { source: string; fallback: string }) {
  const [failed, setFailed] = useState(false)
  if (failed || !source) return <span dir="ltr">{fallback}</span>
  return <img src={source} alt="" loading="lazy" onError={() => setFailed(true)} ref={image => {
    if (image?.complete && !image.naturalWidth) setFailed(true)
  }} />
}

/** A failed editorial cover collapses to a text card, without a broken-image placeholder. */
export function CardCover({ source, style, className }: { source: string; style?: CSSProperties; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  // A cached 404 can arrive before React attaches the error listener.
  return <span ref={node => {
    const image = node?.querySelector('img')
    if (image?.complete && !image.naturalWidth) setFailed(true)
  }}><SiteImage source={source} requestWidth={640} alt="" className={className} style={style} loading="lazy"
    referrerPolicy="no-referrer" onError={() => setFailed(true)} /></span>
}
