'use client'

import { useId, useMemo, useState, type ReactNode } from 'react'
import Icon from '@/components/site/Icon'
import { useI18n } from '@/i18n/LocaleProvider'
import { compactPersian } from '@/shared/text/persian'
import s from './CategoryChecklist.module.css'

export type ChecklistCategory = { id: number; parentId?: number | null; name: string; disabled?: boolean }
type Branch = { category: ChecklistCategory; path: string; children: Branch[] }

function indexCategories(categories: ChecklistCategory[]) {
  const ids = new Set(categories.map(category => category.id))
  const byParent = new Map<number | null, ChecklistCategory[]>()
  for (const category of categories) {
    const parent = category.parentId != null && ids.has(category.parentId) ? category.parentId : null
    const siblings = byParent.get(parent)
    if (siblings) siblings.push(category)
    else byParent.set(parent, [category])
  }

  const paths = new Map<number, string>()
  function build(category: ChecklistCategory, parentPath = ''): Branch[] {
    if (paths.has(category.id)) return []
    const path = parentPath ? parentPath + ' / ' + category.name : category.name
    paths.set(category.id, path)
    return [{ category, path, children: (byParent.get(category.id) ?? []).flatMap(child => build(child, path)) }]
  }

  const roots = (byParent.get(null) ?? []).flatMap(category => build(category))
  // Keep imported rows reachable even if their parent chain contains a cycle.
  return { roots: [...roots, ...categories.flatMap(category => build(category))], paths }
}

function findBranches(branches: Branch[], query: string): Branch[] {
  return branches.flatMap(branch => {
    const children = findBranches(branch.children, query)
    return children.length || compactPersian(branch.path).includes(query) ? [{ ...branch, children }] : []
  })
}

export default function CategoryChecklist({ label, categories, selected, onToggle, primary, onPrimary, action, hint, empty }: {
  label: string
  categories: ChecklistCategory[]
  selected: readonly number[]
  onToggle: (id: number, checked: boolean) => void
  primary?: number | null
  onPrimary?: (id: number) => void
  action?: ReactNode
  hint?: string
  empty?: string
}) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const treeId = useId()
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<Set<number>>(() => new Set())
  const { roots, paths } = useMemo(() => indexCategories(categories), [categories])
  const needle = compactPersian(query)
  const visible = needle ? findBranches(roots, needle) : roots
  const chosen = new Set(selected)

  function toggleBranch(id: number) {
    setClosed(current => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function renderBranches(branches: Branch[], depth: number) {
    return <ul role="list" className={depth ? s.branch : s.roots} data-indent={depth > 0 && depth <= 4 || undefined}>
      {branches.map(({ category, path, children }) => {
        const { id, name } = category
        const checked = chosen.has(id)
        const isPrimary = id === primary
        const open = Boolean(needle) || !closed.has(id)
        const childId = treeId + '-' + id
        return <li key={id}>
          <div className={s.row} data-checked={checked || undefined}>
            {children.length > 0 && !needle ?
              <button type="button" className={s.fold} aria-expanded={open} aria-controls={childId}
                aria-label={`${open ? (fa ? 'بستن' : 'Collapse') : (fa ? 'باز کردن' : 'Expand')} ${path}`}
                onClick={() => toggleBranch(id)}><Icon name="chevron" size={15} /></button>
              : <span className={s.spacer} aria-hidden="true" />}
            <label className={s.check}>
              <input type="checkbox" checked={checked} disabled={category.disabled} onChange={event => onToggle(id, event.target.checked)} aria-describedby={depth ? childId + '-path' : undefined} />
              <span dir="auto">{name}</span>
              {depth > 0 && <small aria-hidden="true" id={childId + '-path'} className={depth <= 4 ? 'sr-only' : s.path} dir="auto">{path}</small>}
            </label>
            {checked && (isPrimary ? <span className={s.primary}>{fa ? 'دستهٔ اصلی' : 'Primary'}</span> :
              onPrimary && !category.disabled && <button type="button" className={s.makePrimary} onClick={() => onPrimary(id)} aria-label={`${fa ? 'انتخاب دستهٔ اصلی' : 'Make primary'}: ${path}`}>{fa ? 'اصلی شود' : 'Make primary'}</button>)}
          </div>
          {children.length > 0 && <div id={childId} hidden={!open}>{open && renderBranches(children, depth + 1)}</div>}
        </li>
      })}
    </ul>
  }

  return <fieldset className={s.picker}>
    <legend className="sr-only">{label}</legend>
    <div className={s.toolbar}>
      <input className="input" type="search" value={query} onChange={event => setQuery(event.target.value)}
        aria-label={fa ? 'جست‌وجوی دسته‌بندی' : 'Search categories'} placeholder={fa ? 'نام دسته یا زیر‌دسته را جست‌وجو کنید…' : 'Search categories or subcategories…'} />
      {action}
    </div>
    <div className={s.selection}>
      <span role="status">{fa ? `${chosen.size.toLocaleString('fa-IR')} دسته انتخاب‌شده` : `${chosen.size} selected`}</span>
      {chosen.size > 0 && <ul role="list" aria-label={fa ? 'دسته‌های انتخاب‌شده' : 'Selected categories'}>
        {[...chosen].map(id => <li key={id}><bdi>{paths.get(id) ?? String(id)}</bdi>{id === primary && <span className={s.primary}>{fa ? 'اصلی' : 'Primary'}</span>}</li>)}
      </ul>}
    </div>
    <div className={s.viewport} tabIndex={0} role="region" aria-label={fa ? 'درخت دسته‌بندی' : 'Category hierarchy'}>
      {visible.length > 0 ? renderBranches(visible, 0) :
        <p className={s.empty} role="status">{roots.length
          ? (fa ? 'دسته‌ای با این عبارت پیدا نشد.' : 'No matching categories.')
          : empty || (fa ? 'هنوز دسته‌ای ثبت نشده است.' : 'No categories yet.')}</p>}
    </div>
    {hint && <p className={s.hint}>{hint}</p>}
  </fieldset>
}
