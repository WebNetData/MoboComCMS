'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { bulkWidgetIds } from './bulk-operations'

type Selection = {
  active: boolean
  selected: ReadonlySet<string>
  setActive: (active: boolean) => void
  canSelect: (id: string) => boolean
  toggle: (id: string) => void
  selectAll: () => void
  clear: () => void
}

export const BulkSelectionContext = createContext<Selection | null>(null)
export const useBulkSelection = () => useContext(BulkSelectionContext)

export function useBulkSelectionState(doc: BuilderDoc | null, onBegin: () => void) {
  const [enabled, setEnabled] = useState(false)
  const [raw, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const eligible = useMemo(() => bulkWidgetIds(doc), [doc])
  const active = enabled && doc?.mode === 'builder'
  const selected = useMemo(() => new Set(active ? [...raw].filter(id => eligible.has(id)) : []), [active, raw, eligible])

  const clear = useCallback(() => setSelected(new Set()), [])
  const setActive = useCallback((next: boolean) => {
    if (next) onBegin()
    else clear()
    setEnabled(next)
  }, [clear, onBegin])
  const toggle = (id: string) => {
    if (!active || !eligible.has(id)) return
    setSelected(previous => {
      const current = new Set([...previous].filter(item => eligible.has(item)))
      if (current.has(id)) current.delete(id)
      else current.add(id)
      return current
    })
  }
  const selectAll = () => { if (active) setSelected(eligible) }
  const context: Selection = { active, selected, setActive, canSelect: id => eligible.has(id), toggle, selectAll, clear }

  return { context, setSelected }
}
