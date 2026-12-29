'use client'

import { MAX_GRID_GROUPS, type GridGroup } from '@/modules/site/domain/builder-grid'
import './category-choices.css'

export default function CategoryChoices({ fa, mode, groups, selected, change }: {
  fa: boolean
  mode: string
  groups: GridGroup[]
  selected: number[]
  change: (ids: number[]) => void
}) {
  const name = (row: GridGroup) => fa ? row.name || row.nameEn : row.nameEn || row.name
  const label = fa ? 'دسته‌بندی مطالب' : 'Post categories'
  if (mode === 'assigned') return <select className="select" name="group" aria-label={label}
    data-grid-facet="assigned" value={selected[0] || 0} onChange={event => change(event.target.value === '0' ? [] : [Number(event.target.value)])}>
    <option value="0">{fa ? 'همهٔ دسته‌ها' : 'All categories'}</option>
    {groups.map(row => <option key={row.id} value={row.id}>{name(row)}</option>)}
  </select>

  const ids = new Set(selected)
  const chosen = groups.filter(row => ids.has(row.id)).map(name)
  const rule = mode === 'all' ? (fa ? 'شامل همهٔ انتخاب‌ها' : 'Match all selected') : (fa ? 'شامل حداقل یک انتخاب' : 'Match any selected')
  const count = (n: number) => n.toLocaleString(fa ? 'fa-IR' : 'en-US')
  return <details className="bri-facets" data-grid-facet={mode}>
    <summary data-grid-facet-toggle="">{label} · {chosen.length ? chosen.join(fa ? '، ' : ', ') : (fa ? 'همه' : 'All')}</summary>
    <fieldset>
      <legend>{rule}</legend>
      <div className="bri-facet-options">
        {groups.map(row => <label key={row.id}>
          <input type="checkbox" name="groups" value={row.id} data-grid-facet-group={row.id}
            checked={ids.has(row.id)} disabled={!ids.has(row.id) && ids.size >= MAX_GRID_GROUPS}
            onChange={event => change(event.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} />
          <bdi>{name(row)}</bdi>
        </label>)}
      </div>
      <div className="bri-facet-actions">
        <span role="status">{fa ? `${count(ids.size)} از ${count(MAX_GRID_GROUPS)} دسته` : `${count(ids.size)} of ${MAX_GRID_GROUPS} selected`}</span>
        <button type="button" data-grid-facet-clear="" disabled={!ids.size} onClick={() => change([])}>
          {fa ? 'لغو انتخاب‌ها' : 'Deselect all'}
        </button>
      </div>
    </fieldset>
  </details>
}
