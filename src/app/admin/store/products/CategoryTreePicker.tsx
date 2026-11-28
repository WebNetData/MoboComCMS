'use client'

import CategoryChecklist, { type ChecklistCategory } from '@/components/admin/CategoryChecklist'

type Category = ChecklistCategory & { kind?: string }

export default function CategoryTreePicker({ categories, kind, main, extras, onChange }: {
  categories: Category[]; kind: string; main: string; extras: string[]; onChange: (main: string, extras: string[]) => void
}) {
  const selected = [main, ...extras].filter(Boolean).map(Number)
  const byId = new Map(categories.map(category => [category.id, category]))
  const selectedBranch = new Set<number>()
  for (const id of selected) {
    let current = byId.get(id)
    while (current && !selectedBranch.has(current.id)) {
      selectedBranch.add(current.id)
      current = current.parentId == null ? undefined : byId.get(current.parentId)
    }
  }
  const eligible = (category: Category) => !category.kind || category.kind === kind
  const chosen = new Set(selected)
  const available = categories.filter(category => eligible(category) || selectedBranch.has(category.id))
    .map(category => ({ ...category, disabled: !eligible(category) && !chosen.has(category.id) }))

  function toggle(id: number, checked: boolean) {
    const key = String(id)
    if (checked) {
      if (!main) onChange(key, extras.filter(item => item !== key))
      else if (key !== main && !extras.includes(key)) onChange(main, [...extras, key])
      return
    }
    if (key === main) {
      const [next = '', ...rest] = extras
      onChange(next, rest)
    } else onChange(main, extras.filter(item => item !== key))
  }

  return <CategoryChecklist label="دسته‌بندی‌های محصول" categories={available} selected={selected} primary={main ? Number(main) : null}
    onToggle={toggle} onPrimary={id => onChange(String(id), [...extras.filter(item => item !== String(id)), ...(main ? [main] : [])])}
    empty="هنوز دسته‌ای برای این نوع محصول ثبت نشده است."
    hint="محصول در دسته‌های تیک‌خورده نمایش داده می‌شود. دستهٔ اصلی مسیر محصول و فیلدهای مشخصات فنی را تعیین می‌کند." />
}
