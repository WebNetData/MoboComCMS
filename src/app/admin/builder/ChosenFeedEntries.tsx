'use client'

import { useState, type DragEvent } from 'react'

type L = (en: string, fa: string) => string

/** Only a drag originating in this list can move a selection. The payload never supplies IDs. */
function useEntryDrag(ids: number[], move: (from: number, to: number) => void) {
  const [source, setSource] = useState<number | null>(null)
  const [target, setTarget] = useState<number | null>(null)
  const start = (event: DragEvent, id: number) => {
    event.stopPropagation()
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-mobocom-feed-entry', 'move')
    setSource(id)
  }
  const reset = () => { setSource(null); setTarget(null) }
  const destination = (id: number, index: number) => ({
    'data-drop': target === id && source !== null && source !== id
      ? ids.indexOf(source) < index ? 'after' : 'before' : undefined,
    onDragOver(event: DragEvent) {
      if (source === null) return
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'move'
      if (target !== id) setTarget(id)
    },
    onDragLeave(event: DragEvent) {
      if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
      setTarget(null)
    },
    onDrop(event: DragEvent) {
      if (source === null) return
      event.preventDefault()
      event.stopPropagation()
      reset()
      move(ids.indexOf(source), index)
    },
  })
  return { start, reset, destination }
}

export default function ChosenEntries({ ids, titles, manual, onChange, focusSearch, L }: {
  ids: number[]
  titles: Record<number, string | null>
  manual: boolean
  onChange: (ids: number[]) => void
  focusSearch: () => void
  L: L
}) {
  const [movement, setMovement] = useState('')
  const number = (id: number) => id.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  function move(from: number, to: number) {
    if (!manual || from < 0 || from === to || to < 0 || to >= ids.length) return
    const next = [...ids]
    const [id] = next.splice(from, 1)
    next.splice(to, 0, id)
    setMovement(L(`Item ${number(id)} moved to position ${number(to + 1)}.`, `مورد ${number(id)} به جایگاه ${number(to + 1)} منتقل شد.`))
    onChange(next)
  }
  const drag = useEntryDrag(ids, move)
  const draggable = manual && ids.length > 1
  return <>
    <ol className="bld-feed-entry-selected" aria-label={L('Selected items', 'موارد انتخاب‌شده')}>
      {ids.map((id, index) => {
        const title = titles[id]
        const display = title ? title + ' · ' + number(id) : title === null
          ? L(`Unavailable item (${number(id)})`, `مورد در دسترس نیست (${number(id)})`)
          : L(`Item ${number(id)}`, `مورد ${number(id)}`)
        return <li key={id} data-feed-entry-row={id} {...(draggable && drag.destination(id, index))}>
          <div className="bld-feed-entry-title" draggable={draggable}
            title={draggable ? L('Drag to reorder', 'برای جابه‌جایی بکشید') : undefined}
            onDragStart={event => drag.start(event, id)} onDragEnd={drag.reset}>
            {draggable && <svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true" fill="currentColor">
              <path d="M4 3h3v3H4zm5 0h3v3H9zM4 9h3v3H4zm5 0h3v3H9zM4 15h3v3H4zm5 0h3v3H9z" />
            </svg>}
            <bdi>{display}</bdi>
          </div>
          <div className="bld-feed-entry-actions">
            {manual && <>
              <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-up={id} aria-disabled={index === 0}
                aria-label={L('Move up ', 'بالا بردن ') + display} onClick={() => move(index, index - 1)}>
                {L('Move up', 'بالا')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-down={id} aria-disabled={index === ids.length - 1}
                aria-label={L('Move down ', 'پایین بردن ') + display} onClick={() => move(index, index + 1)}>
                {L('Move down', 'پایین')}
              </button>
            </>}
            <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-remove={id}
              aria-label={L('Remove ', 'حذف ') + display} onClick={() => {
                focusSearch()
                onChange(ids.filter(value => value !== id))
              }}>{L('Remove', 'حذف')}</button>
          </div>
        </li>
      })}
    </ol>
    {manual && <span role="status" className="muted">{movement}</span>}
    <div className="bld-feed-entry-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-feed-entry-clear=""
        onClick={() => { focusSearch(); onChange([]) }}>{L('Clear selection', 'پاک کردن انتخاب‌ها')}</button>
    </div>
  </>
}
