'use client'

import { useLayoutEffect, useRef, useState } from 'react'

type KeyedRow<T> = { row: T; id: number }

/** Match immutable draft rows by identity and keep their keys through edits and moves.
 * The keys belong to this editor session and never enter saved media data. */
export function useEditorRows<T extends object>(value: T[], onChange: (value: T[]) => void) {
  const [previous, setPrevious] = useState(() => ({
    value,
    entries: value.map((row, id) => ({ row, id })),
    nextId: value.length,
  }))
  let current = previous
  if (previous.value !== value) {
    let nextId = previous.nextId
    const remaining = new Map<T, KeyedRow<T>[]>()
    for (const entry of previous.entries) {
      const list = remaining.get(entry.row) ?? []
      list.push(entry)
      remaining.set(entry.row, list)
    }
    const entries = value.map(row => remaining.get(row)?.shift() ?? { row, id: nextId++ })
    current = { value, entries, nextId }
    setPrevious(current)
  }
  const committed = useRef({ current, onChange })
  useLayoutEffect(() => { committed.current = { current, onChange } }, [current, onChange])

  function update(id: number, patch: (row: T) => Partial<T>) {
    // An upload may finish after a move or deletion. Apply it only to its original draft row.
    const snapshot = committed.current.current
    const previous = snapshot.entries.find(entry => entry.id === id)
    if (!previous) return
    const row = { ...previous.row, ...patch(previous.row) }
    const entries = snapshot.entries.map(entry => entry.id === id ? { id, row } : entry)
    const next = { ...snapshot, entries, value: entries.map(entry => entry.row) }
    committed.current.current = next
    setPrevious(next)
    committed.current.onChange(next.value)
  }
  return { entries: current.entries, update }
}
