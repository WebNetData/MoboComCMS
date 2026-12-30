'use client'

import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import type { Sel } from './state'
import type { DragState } from './canvas'
import { BuilderDiscovery } from './builder-discovery'
import { discoveryTerms, matchesDiscovery } from './discovery-search'
import { useBulkSelection } from './bulk-selection-context'
import { moveLayer, moveParentGroup, moveSelectedLayers } from './layer-moves'
import LayerMoveControls from './LayerMoveControls'
import './builder-layer-navigator.css'
import './bulk-layer-selection.css'
import './layer-moves.css'

function layerMoveKeys(helpId: string, allowParent: boolean, move: (delta: -1 | 1, parent: boolean) => void) {
  const keys = 'Alt+ArrowUp Alt+ArrowDown'
  return {
    'aria-describedby': allowParent ? `${helpId} ${helpId}-parent` : helpId,
    'aria-keyshortcuts': allowParent ? keys + ' Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : keys,
    onKeyDown(event: KeyboardEvent<HTMLButtonElement | HTMLInputElement>) {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing || event.defaultPrevented) return
      if (event.shiftKey && !allowParent) return
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) move(event.key === 'ArrowUp' ? -1 : 1, event.shiftKey)
    },
  }
}

type Props = {
  doc: BuilderDoc
  sel: Sel | null
  L: (en: string, fa: string) => string
  drag: DragState
  setDrag: (drag: DragState) => void
  onSelect: (sel: Sel) => void
  onLayerMove: (next: BuilderDoc, selection: Sel, history: true) => void
  onDropWidget: (to: { sectionId: string; columnId: string; index?: number }) => void
  onDropSection: (toSectionId: string) => void
}

const contentKeys = ['title', 'titleEn', 'text', 'textEn', 'label', 'labelEn', 'heading', 'description',
  'alt', 'question', 'answer', 'q', 'a', 'name'] as const
const plainText = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

function widgetText(widget: BuilderWidget) {
  const props = widget.props
  const direct = [...contentKeys.map(key => props[key]), props.html]
  if (!props.items) return direct.filter(Boolean).map(plainText).filter(Boolean)
  let items: unknown
  try { items = JSON.parse(props.items) } catch { /* Older documents may contain malformed item data. */ }
  const rows = Array.isArray(items) ? items.flatMap((item: unknown) =>
    item && typeof item === 'object'
      ? contentKeys.map(key => (item as Record<string, unknown>)[key]).filter((value): value is string => typeof value === 'string')
      : typeof item === 'string' ? [item] : []) : []
  return [...direct, ...rows].filter(Boolean).map(plainText).filter(Boolean)
}

function excerpt(text: string, limit: number) {
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}

function layerKey(sel: Sel) {
  return JSON.stringify(sel.kind === 'section' ? [sel.sectionId]
    : sel.kind === 'column' ? [sel.sectionId, sel.columnId] : [sel.sectionId, sel.columnId, sel.widgetId])
}

type Layer = { target: Sel; layerName?: string; en: string; fa: string; path: string; anchor?: string; group?: string; texts: string[] }

function collectLayers(sections: BuilderDoc['sections']) {
  const layers: Layer[] = []
  sections.forEach((section, si) => {
    const sectionId = section.id
    const path = String(si + 1)
    const anchor = section.anchor
    layers.push({ target: { kind: 'section', sectionId }, en: 'Section', fa: 'بخش', layerName: section.layerName, path, anchor, texts: [] })
    section.columns.forEach((column, ci) => {
      const columnId = column.id
      const columnPath = `${path}.${ci + 1}`
      const groups = new Map(column.containers?.map(container => [container.id, container.name]))
      layers.push({ target: { kind: 'column', sectionId, columnId }, en: 'Column', fa: 'ستون', layerName: column.layerName, path: columnPath, anchor, texts: [] })
      column.widgets.forEach((widget, wi) => layers.push({
        target: { kind: 'widget', sectionId, columnId, widgetId: widget.id },
        ...WIDGET_LABELS[widget.type], layerName: widget.layerName, path: `${columnPath}.${wi + 1}`, anchor,
        group: widget.containerId ? groups.get(widget.containerId) : undefined, texts: widgetText(widget),
      }))
    })
  })
  return layers
}

function LayerMatches({ matches, sel, L, onReach }: {
  matches: { layer: Layer; context: string | undefined }[]
  sel: Sel | null
  L: Props['L']
  onReach: (target: Sel) => void
}) {
  return <ul className="bld-layer-results" aria-label={L('Matching layers', 'لایه‌های پیدا‌شده')}>
    {matches.map(({ layer, context }) => <li key={layerKey(layer.target)}>
      <button type="button" className="btn btn-ghost btn-sm bld-layer-result"
        aria-current={sel && layerKey(sel) === layerKey(layer.target) ? true : undefined}
        onClick={() => onReach(layer.target)}>
        <span>{layer.layerName && <><bdi>{layer.layerName}</bdi> · </>}{L(layer.en, layer.fa)}{context && <> · <bdi>{excerpt(context, 70)}</bdi></>}</span>
        <small>{L('Path', 'مسیر')} <bdi dir="ltr">{layer.path}</bdi>{layer.anchor && <> · <bdi>#{layer.anchor}</bdi></>}
          {layer.group && <> · {L('Group', 'گروه')} <bdi>{layer.group}</bdi></>}</small>
      </button>
    </li>)}
  </ul>
}


function BulkLayerControls({ bulk, L, canSelectAny, stopDrag }: {
  bulk: NonNullable<ReturnType<typeof useBulkSelection>>
  L: Props['L']
  canSelectAny: boolean
  stopDrag: () => void
}) {
  const count = bulk.selected.size.toLocaleString(L('en-US', 'fa-IR'))
  return <div className="bld-bulk-layers">
    <button type="button" className="btn btn-ghost btn-sm" aria-pressed={bulk.active}
      onClick={() => {
        if (!bulk.active) stopDrag()
        bulk.setActive(!bulk.active)
      }}>{L('Multi-select', 'انتخاب گروهی')}</button>
    {bulk.active && <div className="bld-bulk-layers-actions">
      <span className="muted text-sm" role="status">{L(`${count} selected`, `${count} انتخاب‌شده`)}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={bulk.selectAll} disabled={!canSelectAny}>
        {L('Select all blocks', 'انتخاب همهٔ بلوک‌ها')}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={bulk.clear} disabled={!bulk.selected.size}>
        {L('Clear selection', 'پاک‌کردن انتخاب')}
      </button>
    </div>}
  </div>
}

export default function LayerNavigator({ doc, sel, L, drag, setDrag, onSelect, onLayerMove, onDropWidget, onDropSection }: Props) {
  const bulk = useBulkSelection()
  const bulkActive = bulk?.active === true
  const [folded, setFolded] = useState<Record<string, boolean>>({})
  const [query, setQuery] = useState('')
  const layerControls = useRef(new Map<string, HTMLElement>())
  const keyboardHelp = useId()
  const focusAfterMove = useRef<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; doc: BuilderDoc; bulk: boolean; sequence: number } | null>(null)
  const layerIndex = useMemo(() => new Map(collectLayers(doc.sections).map(layer => [layerKey(layer.target), layer])), [doc.sections])
  const selected = sel ? layerIndex.get(layerKey(sel)) : undefined
  const terms = discoveryTerms(query)
  const matches = terms.length ? [...layerIndex.values()]
    .filter(layer => matchesDiscovery(terms, layer.layerName, layer.en, layer.fa, layer.anchor, layer.path, layer.group, ...layer.texts))
    .map(layer => ({ layer, context: layer.texts.find(text => matchesDiscovery(terms, text)) ?? layer.texts[0] })) : []

  function remember(key: string) {
    return (control: HTMLElement | null) => {
      if (control) layerControls.current.set(key, control)
      else layerControls.current.delete(key)
    }
  }

  useLayoutEffect(() => {
    const key = focusAfterMove.current
    if (!key) return
    focusAfterMove.current = null
    const row = layerControls.current.get(key)
    if (row) {
      row.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [doc])

  const checked = bulkActive && bulk.selected.size
    ? [...layerIndex.values()].find(({ target }) => target.kind === 'widget' && bulk.selected.has(target.widgetId))
    : undefined
  const anchor = bulkActive ? checked : selected

  function reorder(target: Sel, direction: -1 | 1, parent: boolean, fromRow: boolean) {
    if (drag) return
    const result = bulkActive ? { ...moveSelectedLayers(doc, bulk.selected, direction), batch: true }
      : parent ? moveParentGroup(doc, target, direction) : moveLayer(doc, target, direction)
    if ('error' in result) {
      const failures = {
        first: L('Already first in this group.', 'این لایه در ابتدای گروه است.'),
        last: L('Already last in this group.', 'این لایه در انتهای گروه است.'),
        protected: L('This move would reposition a protected layer.', 'این جابه‌جایی جای یک لایهٔ محافظت‌شده را تغییر می‌دهد.'),
        missing: L('Select a layer in the current document.', 'لایه‌ای از سند فعلی را انتخاب کنید.'),
      }
      const blocked = bulkActive && (result.error === 'first' || result.error === 'last')
      const text = blocked ? L('Nothing moved. A selection reached the edge of its group.', 'هیچ بلوکی جابه‌جا نشد. یکی از انتخاب‌ها به مرز گروه رسیده است.') : failures[result.error]
      setNotice(previous => ({ text, doc, bulk: bulkActive, sequence: (previous?.sequence || 0) + 1 }))
      return
    }
    if (fromRow) focusAfterMove.current = layerKey(target)
    onLayerMove(result.doc, target, true)
    const name = layerIndex.get(layerKey(target))
    const label = parent ? name?.group || L('Group', 'گروه') : name ? name.layerName || L(name.en, name.fa) : L('Layer', 'لایه')
    const count = bulk?.selected.size.toLocaleString(L('en-US', 'fa-IR'))
    const text = 'position' in result
      ? L(`${label} moved to position ${result.position} of ${result.total}.`,
          `${label} به جایگاه ${result.position.toLocaleString('fa-IR')} از ${result.total.toLocaleString('fa-IR')} منتقل شد.`)
      : direction < 0 ? L(`${count} blocks moved up.`, `${count} بلوک بالا رفت.`) : L(`${count} blocks moved down.`, `${count} بلوک پایین رفت.`)
    setNotice(previous => ({ text, doc: result.doc, bulk: bulkActive, sequence: (previous?.sequence || 0) + 1 }))
  }

  function shortcut(target: Sel) {
    if (bulkActive && (target.kind !== 'widget' || !bulk.selected.has(target.widgetId))) return {}
    const grouped = !bulkActive && layerIndex.get(layerKey(target))?.group !== undefined
    return layerMoveKeys(keyboardHelp, grouped, (direction, parent) => reorder(target, direction, parent, true))
  }

  function reach(target: Sel) {
    if (target.kind !== 'section' && folded[target.sectionId]) {
      setFolded(now => ({ ...now, [target.sectionId]: false }))
    }
    onSelect(target)
    requestAnimationFrame(() => layerControls.current.get(layerKey(target))?.focus())
  }
  return <>
    <h2>{L('Structure', 'ساختار صفحه')}</h2>
    {bulk && <BulkLayerControls bulk={bulk} L={L} stopDrag={() => setDrag(null)}
      canSelectAny={[...layerIndex.values()].some(({ target }) => target.kind === 'widget' && bulk.canSelect(target.widgetId))} />}
    <div data-layer-search="">
      <BuilderDiscovery label={L('Find a layer', 'یافتن لایه')} query={query} onQuery={setQuery}
        count={terms.length ? matches.length : layerIndex.size} L={L} />
    </div>
    {matches.length > 0 && <LayerMatches matches={matches} sel={sel} L={L} onReach={reach} />}
    <LayerMoveControls L={L} helpId={keyboardHelp} bulk={bulkActive} disabled={!!drag}
      label={anchor && (bulkActive ? L('Reorder selection', 'تغییر ترتیب انتخاب‌ها') : L(`Reorder ${anchor.layerName || anchor.en}`, `تغییر ترتیب ${anchor.layerName || anchor.fa}`))}
      group={bulkActive ? undefined : selected?.group}
      move={(direction, parent) => { if (anchor) reorder(anchor.target, direction, parent, false) }}
      feedback={notice?.doc === doc && notice.bulk === bulkActive ? notice : undefined} />
    <div className="bld-tree">
      {doc.sections.map((section, sectionIndex) => {
        const sectionSel = sel?.kind === 'section' && sel.sectionId === section.id
        return <div className="bld-tree-section" key={section.id}>
          <div
            className={`bld-tree-row ${sectionSel ? 'is-selected' : ''}`}
            draggable={!bulkActive}
            onDragStart={bulkActive ? undefined : () => setDrag({ kind: 'section', sectionId: section.id })}
            onDragEnd={bulkActive ? undefined : () => setDrag(null)}
            onDragOver={bulkActive ? undefined : (event) => { if (drag) event.preventDefault() }}
            onDrop={bulkActive ? undefined : (event) => { event.preventDefault(); event.stopPropagation(); if (drag?.kind === 'section' || drag?.kind === 'palette-section') onDropSection(section.id) }}
          >
            <button type="button" className="bld-tree-fold" aria-expanded={!folded[section.id]} aria-label={folded[section.id] ? L('Show what is inside', 'نمایش محتوا') : L('Fold', 'جمع کردن')} onClick={() => setFolded((now) => ({ ...now, [section.id]: !now[section.id] }))}>{folded[section.id] ? '▸' : '▾'}</button>
            <button type="button" ref={remember(layerKey({ kind: 'section', sectionId: section.id }))}
              {...shortcut({ kind: 'section', sectionId: section.id })}
              onClick={() => onSelect({ kind: 'section', sectionId: section.id })}>
              <small>{sectionIndex + 1}</small>
              <span title={section.layerName}>{section.layerName ? <bdi>{section.layerName}</bdi> : section.anchor ? `#${section.anchor}` : L('Section', 'بخش')} · {section.columns.length}{L(' col', ' ستون')}{section.adv && <em className="bld-tree-fx" title={L('Has advanced style', 'استایل پیشرفته دارد')}>✦</em>}</span>
            </button>
          </div>
          {!folded[section.id] && section.columns.map((column, columnIndex) => <div className="bld-tree-col" key={column.id}>
            <div className={`bld-tree-row is-col ${sel?.kind === 'column' && sel.columnId === column.id ? 'is-selected' : ''}`}>
              <button type="button" ref={remember(layerKey({ kind: 'column', sectionId: section.id, columnId: column.id }))}
                {...shortcut({ kind: 'column', sectionId: section.id, columnId: column.id })}
                onClick={() => onSelect({ kind: 'column', sectionId: section.id, columnId: column.id })}>
                <small>{sectionIndex + 1}.{columnIndex + 1}</small>
                <span title={column.layerName}>{column.layerName ? <bdi>{column.layerName}</bdi> : L('Column', 'ستون')} {column.width}%</span>
              </button>
            </div>
            {column.widgets.map((widget, widgetIndex) => {
              const target = { kind: 'widget' as const, sectionId: section.id, columnId: column.id, widgetId: widget.id }
              const key = layerKey(target)
              const layer = layerIndex.get(key)
              const snippet = layer?.texts[0]
              const protectedLayer = bulkActive && !bulk.canSelect(widget.id)
              const name = widget.type === 'media' ? L('Media', 'رسانه') : L(WIDGET_LABELS[widget.type].en, WIDGET_LABELS[widget.type].fa)
              const details = widget.layerName ? [name, snippet].filter(Boolean).join(' · ') : snippet
              const label = widget.layerName || name
              const text = <span title={details ? label + ' · ' + details : label}><bdi>{label}</bdi>{details && <i className="bld-tree-snip">{excerpt(details, 26)}</i>}
                {layer?.group && <small className="bld-layer-group">{L('Group', 'گروه')} <bdi>{excerpt(layer.group, 32)}</bdi></small>}
                {widget.adv && <em className="bld-tree-fx" title={L('Has advanced style', 'استایل پیشرفته دارد')}>✦</em>}</span>
              return <div
              className={`bld-tree-row is-widget ${sel?.kind === 'widget' && sel.widgetId === widget.id ? 'is-selected' : ''}`}
              key={widget.id}
              draggable={!bulkActive}
              onDragStart={bulkActive ? undefined : () => setDrag({ kind: 'widget', ref: { sectionId: section.id, columnId: column.id, widgetId: widget.id } })}
              onDragEnd={bulkActive ? undefined : () => setDrag(null)}
              onDragOver={bulkActive ? undefined : (event) => { if (drag?.kind === 'widget' || drag?.kind === 'palette') event.preventDefault() }}
              onDrop={bulkActive ? undefined : (event) => { event.preventDefault(); event.stopPropagation(); if (drag?.kind === 'widget' || drag?.kind === 'palette') onDropWidget({ sectionId: section.id, columnId: column.id, index: widgetIndex }) }}
            >
              {bulkActive ? <label className="bld-bulk-layer-choice"
                tabIndex={protectedLayer ? -1 : undefined} ref={protectedLayer ? remember(key) : undefined}>
                <input type="checkbox" {...shortcut(target)} ref={protectedLayer ? undefined : remember(key)} disabled={protectedLayer}
                  checked={!protectedLayer && bulk.selected.has(widget.id)} onChange={() => bulk.toggle(widget.id)} />
                {text}
                {protectedLayer && <small>{L('Protected', 'محافظت‌شده')}</small>}
              </label> : <button type="button" ref={remember(key)} {...shortcut(target)} onClick={() => onSelect(target)}>
                <small>·</small>
                {text}
              </button>}
            </div>})}
            {!column.widgets.length && <div
              className="bld-tree-row is-empty"
              onDragOver={bulkActive ? undefined : (event) => { if (drag?.kind === 'widget' || drag?.kind === 'palette') event.preventDefault() }}
              onDrop={bulkActive ? undefined : (event) => { event.preventDefault(); event.stopPropagation(); if (drag?.kind === 'widget' || drag?.kind === 'palette') onDropWidget({ sectionId: section.id, columnId: column.id, index: 0 }) }}
            ><span>{L('empty — drop a block here', 'خالی — بلوک را اینجا رها کنید')}</span></div>}
          </div>)}
        </div>
      })}
      {!doc.sections.length && <p className="muted text-sm">{L('No sections yet — add one above.', 'هنوز بخشی نیست — از بالا اضافه کنید.')}</p>}
    </div>
  </>
}
