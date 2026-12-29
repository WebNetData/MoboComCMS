'use client'

import type { KeyboardEvent } from 'react'
import { useGridDevice } from './grid-preview'
import type { BuilderColumn, BuilderWidget } from '@/modules/site/domain/builder'
import {
  DEFAULT_SPAN, MAX_GRID_START, MAX_ROW_SPAN, gridItem, layoutItems, planGrid, readSpan,
  type GridPlacement, type GridSpan, type GridStart, type LayoutContainer, type LayoutItem, type Tracks,
} from '@/modules/site/domain/builder-layout'

type Translate = (en: string, fa: string) => string
type Device = keyof Tracks
type Target = LayoutContainer | BuilderWidget
const sequence = (n: number) => Array.from({ length: n }, (_, index) => index + 1)

function siblings(items: LayoutItem[], target: Target): Target[] | undefined {
  const members = items.map(gridItem)
  if (members.includes(target)) return members
  for (const item of items) {
    if ('group' in item) {
      const match = siblings(item.children, target)
      if (match) return match
    }
  }
}

function contains(cell: GridPlacement | undefined, row: number, column: number) {
  return cell && row >= cell.row && row < cell.row + cell.rows && column >= cell.column && column < cell.column + cell.width
}

function navigate(event: KeyboardEvent<HTMLButtonElement>, columns: number, index: number) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
  const root = event.currentTarget.parentElement
  if (!root) return
  const next = getComputedStyle(root).direction === 'rtl' ? -1 : 1
  const steps: Record<string, number> = { ArrowRight: next, ArrowLeft: -next, ArrowUp: -columns, ArrowDown: columns }
  const step = steps[event.key]
  if (!step) return
  event.preventDefault()
  const button = root.querySelectorAll('button')[index + step]
  button?.focus()
}

function PositionMap({ columns, cells, index, start, change, L }: {
  start?: GridStart
  columns: number; cells: (GridPlacement | undefined)[]; index: number; change: (point: GridStart) => void; L: Translate
}) {
  const current = cells[index]
  // Page by the requested row so a collision never removes the button holding focus.
  const anchor = Math.min(start?.row ?? current?.row ?? 1, MAX_GRID_START)
  const first = 1 + Math.floor((anchor - 1) / 4) * 4
  const rows = sequence(4).map(n => n + first - 1)
  const focus = current && current.row <= first + 3 ? current.row : anchor
  return <div className="bld-pin-map" role="group" aria-label={L('Choose a starting cell', 'انتخاب خانهٔ شروع')}
    style={{ gridTemplateColumns: `repeat(${columns}, minmax(var(--pin-size, 32px), 1fr))` }}>
    {rows.map(row => sequence(columns).map(column => {
      const selected = current?.row === row && column === current.column
      const active = contains(current, row, column)
      const taken = !active && cells.some(cell => contains(cell, row, column))
      const label = L(`Row ${row}, column ${column}`, `ردیف ${row}، ستون ${column}`) + (taken ? L(' · occupied', ' · اشغال شده') : '')
      return <button key={row + '-' + column} type="button" data-grid-cell={row + '-' + column}
        data-filled={active ? 'self' : taken ? 'other' : undefined} aria-pressed={selected}
        aria-label={label} title={label} tabIndex={row === focus && column === (current?.column ?? 1) ? 0 : -1}
        onKeyDown={event => navigate(event, columns, (row - first) * columns + column - 1)}
        onClick={() => change({ row, column })}>
        <span aria-hidden="true">{selected ? '✓' : taken ? '–' : column === 1 ? row : ''}</span>
      </button>
    }))}
  </div>
}

export default function GridPlacementFields({ column, target, tracks, custom = false, L, change }: {
  column: BuilderColumn; target: Target; tracks: Tracks; custom?: boolean; L: Translate; change: (next: GridSpan) => void
}) {
  const { device, setDevice } = useGridDevice(custom)
  const span = target.span ?? DEFAULT_SPAN
  const height = device === 'desktop' ? 'rows' : device === 'tablet' ? 'rowsT' : 'rowsM'
  const start = span.start?.[device]
  const members = siblings(layoutItems(column), target) || [target]
  const index = members.indexOf(target)
  const cells = planGrid(members.map(item => item.span), tracks, device)
  const actual = cells[index]
  const moved = actual && ((start?.row && actual.row !== start.row) || (start?.column && actual.column !== start.column))
  const update = (patch: Partial<GridSpan>) => change(readSpan({ ...span, ...patch }).span ?? DEFAULT_SPAN)
  const pin = (point: GridStart) => update({ start: { ...span.start, [device]: point } })
  const auto = L('Auto', 'خودکار')
  const names = { desktop: L('Desktop','دسکتاپ'), tablet: L('Tablet','تبلت'), mobile: L('Phone','موبایل') }
  return <fieldset className="bld-placement" data-grid-target={target.id}>
    <legend>{L('Grid position', 'جایگاه در شبکه')}</legend>
    <div className="bld-adv-device" role="group" aria-label={custom
      ? L('Position by breakpoint', 'جایگاه در نقطه‌های شکست') : L('Position by device','جایگاه در دستگاه‌ها')}>
      {(['desktop','tablet','mobile'] as const).map(key => <button key={key} type="button" data-grid-device={key}
        className={device === key ? 'is-on' : ''} aria-pressed={device === key} onClick={() => setDevice(key)}>{names[key]}</button>)}
    </div>
    <div className="bld-pin-fields">
      {(['row','column'] as const).map(axis => {
        const max = axis === 'row' ? MAX_GRID_START : tracks[device]
        return <label key={axis}><span>{axis === 'row' ? L('Start row','ردیف شروع') : L('Start column','ستون شروع')}</span>
          <select className="select" data-grid-field={axis} value={start?.[axis] ?? ''}
            onChange={event => pin({ ...start, [axis]: Number(event.target.value) || undefined })}>
            <option value="">{auto}</option>
            {sequence(Math.max(max, start?.[axis] ?? 0)).map(n => <option value={n} key={n} disabled={n > max}>{n}</option>)}
          </select>
        </label>
      })}
    </div>
    <label className="bld-field"><span>{L('Row span', 'ارتفاع به ردیف')}</span>
      <select className="select" data-grid-field="height" value={span[height] ?? ''}
        onChange={event => update({ [height]: Number(event.target.value) || undefined })}>
        {device !== 'desktop' && <option value="">{L(`Use desktop (${span.rows})`, `همان دسکتاپ (${span.rows})`)}</option>}
        {sequence(MAX_ROW_SPAN).map(n => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
    <PositionMap columns={tracks[device]} cells={cells} index={index} start={start} change={pin} L={L} />
    <div className="bld-pin-result">
      <span role="status">{actual ? L(`Row ${actual.row}, column ${actual.column}`, `ردیف ${actual.row}، ستون ${actual.column}`) : auto}</span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={!start} onClick={() => pin({})}>{L('Unpin','جایگاه خودکار')}</button>
    </div>
    {moved && <small>{L('Position adjusted to fit the grid and avoid earlier blocks.', 'برای جا شدن در شبکه و جلوگیری از هم‌پوشانی، جایگاه تغییر کرد.')}</small>}
    <small>{L('Choose a cell to pin this item. Dashes mark other pins. Keyboard reading order follows Layers.',
      'خانهٔ شروع را انتخاب کنید. خط تیره جای عناصر دیگر را نشان می‌دهد. ترتیب پیمایش با صفحه‌کلید از فهرست لایه‌ها پیروی می‌کند.')}</small>
  </fieldset>
}
