'use client'

import SiteImage from '@/components/media/SiteImage'
import { useState, type CSSProperties, type ReactNode } from 'react'
import './interactive-design.css'

const normalize = (value: string) => value.trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]/g, '')

/** Only the server-authorized list is filtered. Card markup stays with its original renderer. */
export default function GridControls({ kind, fa, filter, pageSize, entries, children }: {
  kind: 'products' | 'posts'
  fa: boolean
  filter: string
  pageSize: number
  entries: { title: string; category: string }[]
  children: ReactNode[]
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [requested, setRequested] = useState(0)
  const groups = Array.from(new Set(entries.map(row => row.category).filter(Boolean)))
  const search = filter === 'both' || filter === 'search'
  const categories = (filter === 'both' || filter === 'category') && groups.length > 0
  const selected = categories && groups.includes(category) ? category : ''
  const term = search ? normalize(query) : ''
  const rows = entries.map((row, i) => ({ ...row, card: children[i] })).filter(row =>
    (!term || normalize(row.title).includes(term)) && (!selected || row.category === selected))
  const limit = pageSize || entries.length || 1
  const count = Math.ceil(rows.length / limit)
  const page = Math.max(0, Math.min(requested, count - 1))
  const current = rows.slice(page * limit, (page + 1) * limit)
  const name = kind === 'posts' ? (fa ? 'مطالب' : 'Posts') : (fa ? 'محصولات' : 'Products')
  return <>
    {(search || categories) && <div className="bri-choice">
      {search && <input className="input" type="search" aria-label={name} placeholder={fa ? 'جست‌وجو در ' + name : 'Search ' + name} value={query} onChange={event => { setQuery(event.target.value); setRequested(0) }} />}
      {categories && <select className="select" aria-label={fa ? 'دسته‌بندی ' + name : name + ' category'} value={selected} onChange={event => { setCategory(event.target.value); setRequested(0) }}>
        <option value="">{fa ? 'همهٔ دسته‌ها' : 'All categories'}</option>
        {groups.map(group => <option key={group} value={group}>{group}</option>)}
      </select>}
    </div>}
    <div className={'br-' + kind}>{current.map(row => row.card)}</div>
    {!rows.length && <p role="status">{fa ? 'موردی پیدا نشد.' : 'No matches.'}</p>}
    {count > 1 && <div className="bri-caption">
      <button type="button" className="btn btn-ghost" disabled={!page} onClick={() => setRequested(page - 1)}>{fa ? 'قبلی' : 'Previous'}</button>
      <span role="status">{fa ? `صفحهٔ ${page + 1} از ${count}` : `Page ${page + 1} of ${count}`}</span>
      <button type="button" className="btn btn-ghost" disabled={page >= count - 1} onClick={() => setRequested(page + 1)}>{fa ? 'بعدی' : 'Next'}</button>
    </div>}
  </>
}

/** A failed editorial cover collapses to a text card, without a broken-image placeholder. */
export function CardCover({ source, style }: { source: string; style?: CSSProperties }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  // A cached 404 can arrive before React attaches the error listener.
  return <span ref={node => {
    const image = node?.querySelector('img')
    if (image?.complete && !image.naturalWidth) setFailed(true)
  }}><SiteImage source={source} requestWidth={640} alt="" style={style} loading="lazy"
    referrerPolicy="no-referrer" onError={() => setFailed(true)} /></span>
}
