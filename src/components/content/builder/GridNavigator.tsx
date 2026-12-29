'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { gridLocation, multiFacet, type gridWindow, type GridGroup, type GridRequest } from '@/modules/site/domain/builder-grid'
import GridMore from './GridMore'
import CategoryChoices from './CategoryChoices'
import GridPages from './GridPages'
import './interactive-design.css'

function ServerChoices({ groups, request, mode, fa }: {
  groups: GridGroup[]; request: GridRequest; mode: string; fa: boolean
}) {
  const [selected, setSelected] = useState(request.groups ?? (request.group ? [request.group] : []))
  return <CategoryChoices fa={fa} mode={mode} selected={selected} groups={groups} change={setSelected} />
}

/** Change only this instance's query and let the existing route render its own authorized data. */
export default function GridNavigator({ gridId, kind, fa, filter, request, groups, more, count, failed, children, facetMode, pages, label, segment, automatic }: {
  segment?: ReturnType<typeof gridWindow>
  automatic?: boolean
  pages?: number
  label?: string
  facetMode?: string
  gridId: string
  kind: 'posts' | 'products'
  fa: boolean
  filter: string
  request: GridRequest
  groups: GridGroup[]
  more: boolean
  count: number
  failed?: boolean
  children: ReactNode
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const { page, group, term } = request
  const name = kind === 'posts' ? (fa ? 'مطالب' : 'Posts') : (fa ? 'محصولات' : 'Products')
  const go = (change: Partial<GridRequest>) => start(() => {
    const target = gridLocation(window.location.href, gridId, { ...request, ...change })
    router.replace(target, { scroll: false })
  })
  const search = filter === 'both' || filter === 'search'
  const categories = request.facets && groups.length > 0
  return <div className="bri-page" aria-busy={pending}>
    {(search || categories || group > 0) && <form className="bri-choice" key={JSON.stringify([term, group, request.groups, facetMode])}
      onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const chosen = multiFacet(facetMode) ? data.getAll('groups').map(Number) : undefined
        go({ page: 1, term: String(data.get('term') || ''), group: chosen?.[0] || Number(data.get('group')) || 0, groups: chosen })
      }}>
      {search && <input className="input" type="search" maxLength={80} name="term" defaultValue={term}
        aria-label={name} placeholder={fa ? 'جست‌وجو در ' + name : 'Search ' + name} />}
      {categories && facetMode && facetMode !== 'primary' && <ServerChoices groups={groups} request={request} mode={facetMode} fa={fa} />}
      {categories && (!facetMode || facetMode === 'primary') && <select className="select" name="group" defaultValue={group} aria-label={fa ? 'دسته‌بندی ' + name : name + ' category'}>
        <option value="0">{fa ? 'همهٔ دسته‌ها' : 'All categories'}</option>
        {groups.map(row => <option key={row.id} value={row.id}>{fa ? row.name || row.nameEn : row.nameEn || row.name}</option>)}
      </select>}
      <button className="btn btn-primary" type="submit" disabled={pending}>{search ? (fa ? 'جست‌وجو' : 'Search') : (fa ? 'اعمال' : 'Apply')}</button>
      {(term || group > 0) && <button className="btn btn-ghost" type="button" disabled={pending}
        onClick={() => go({ page: 1, term: '', group: 0, groups: undefined })}>{fa ? 'پاک کردن' : 'Clear'}</button>}
    </form>}
    {children}
    {segment && !failed && count > 0
      ? <GridMore fa={fa} label={label || name} page={page} more={more} count={count} pending={pending}
          first={segment.first} offset={segment.offset} boundary={segment.boundary}
          automatic={automatic} go={n => go({ page: n })} />
      : pages !== undefined && !failed && (count > 0 || page > pages && page > 1)
      ? <GridPages fa={fa} label={label || name} page={page} pages={pages} pending={pending} go={n => go({ page: n })} />
      : <div className="bri-caption">
      {page > 1 && <button className="btn btn-ghost" type="button" disabled={pending} onClick={() => go({ page: page - 1 })}>{fa ? 'قبلی' : 'Previous'}</button>}
      <span role="status">{pending ? (fa ? 'در حال دریافت…' : 'Loading…')
        : failed ? (fa ? 'دریافت فهرست ممکن نشد.' : 'Could not load results.')
        : !count ? (fa ? 'موردی پیدا نشد.' : 'No matches.')
        : (fa ? 'صفحهٔ ' + page.toLocaleString('fa-IR') : 'Page ' + page)}</span>
      {failed && <button className="btn btn-ghost" type="button" disabled={pending} onClick={() => start(() => router.refresh())}>{fa ? 'تلاش دوباره' : 'Retry'}</button>}
      {more && <button className="btn btn-ghost" type="button" disabled={pending} onClick={() => go({ page: page + 1 })}>{fa ? 'بعدی' : 'Next'}</button>}
      {page > 2 && <button className="btn btn-ghost" type="button" disabled={pending} onClick={() => go({ page: 1 })}>{fa ? 'صفحهٔ اول' : 'First page'}</button>}
    </div>}
  </div>
}
