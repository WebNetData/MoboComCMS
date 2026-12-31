'use client'

import type { BuilderColumn, BuilderWidget } from '@/modules/site/domain/builder'
import {
  COLUMN_GAPS, CONTAINER_TONES, DEFAULT_LAYOUT, DEFAULT_SPAN, DEFAULT_TRACKS, GRID_LIMITS, MAX_CONTAINERS, MAX_DEPTH,
  canNest, containerChain, readLayout, type ColumnLayout, type GridSpan, type LayoutContainer, type Tracks,
} from '@/modules/site/domain/builder-layout'
import { assignContainer, editContainer, unwrapContainer, wrapWidget } from './container-edits'
import GridTrackFields from './GridTrackFields'
import GridBreakpointFields from './GridBreakpointFields'
import GridPlacementFields from './GridPlacementFields'
import './layout-inspector.css'

type Translate = (en: string, fa: string) => string
type Change = (column: BuilderColumn, history?: boolean) => void
const devices = ['desktop', 'tablet', 'mobile'] as const
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

function TrackFields({ L, tracks, max = GRID_LIMITS, title, change }: {
  L: Translate; tracks: Tracks; max?: Tracks; title: string; change: (tracks: Tracks) => void
}) {
  const names = { desktop: L('Desktop', 'دسکتاپ'), tablet: L('Tablet', 'تبلت'), mobile: L('Mobile', 'موبایل') }
  return <fieldset className="bld-tracks">
    <legend>{title}</legend>
    {devices.map(device => <label key={device}>
      <span>{names[device]}</span>
      <select aria-label={title + ' · ' + names[device]} className="select" value={Math.min(max[device], tracks[device])}
        onChange={event => change({ ...tracks, [device]: Number(event.target.value) })}>
        {numbers(max[device]).map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      <span className="bld-track-map" aria-hidden="true">
        {numbers(Math.min(max[device], tracks[device])).map(n => <i key={n} />)}
      </span>
    </label>)}
  </fieldset>
}

export function ColumnFlowFields({ layout, L, change }: {
  layout: ColumnLayout; L: Translate; change: (layout: ColumnLayout, history: boolean) => void
}) {
  const set = (patch: Partial<ColumnLayout>) => change({ ...layout, ...patch }, false)
  const pick = (key: 'dir' | 'gap' | 'justify' | 'align', label: string, options: [string, string][]) => <label className="bld-field"><span>{label}</span><select className="select" value={layout[key]} onChange={(event) => set({ [key]: event.target.value })}>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
  return <>
    {pick('dir', L('Direction', 'جهت'), [['column', L('One under another', 'زیر هم')], ['row', L('Side by side', 'کنار هم')], ['grid', L('Grid', 'شبکه')]])}
    <ColumnTracks layout={layout} L={L} change={next => change(next, true)} />
    {pick('gap', L('Space between blocks', 'فاصلهٔ بلوک‌ها'), [['none', L('None', 'بدون')], ['sm', L('Small', 'کم')], ['md', L('Medium', 'متوسط')], ['lg', L('Large', 'زیاد')], ['xl', L('Very large', 'خیلی زیاد')]])}
    {layout.dir !== 'grid' && pick('justify', layout.dir === 'row' ? L('Horizontal alignment', 'چیدمان افقی') : L('Vertical alignment', 'چیدمان عمودی'), [['start', L('Start', 'ابتدا')], ['center', L('Centre', 'وسط')], ['end', L('End', 'انتها')], ['between', L('Spread out', 'پخش در فاصله')]])}
    {pick('align', layout.dir !== 'column' ? L('Vertical alignment', 'تراز عمودی') : L('Horizontal alignment', 'تراز افقی'), [['stretch', L('Full', 'کشیده')], ['start', L('Start', 'ابتدا')], ['center', L('Centre', 'وسط')], ['end', L('End', 'انتها')]])}
    {layout.dir === 'row' && <label className="sa-check"><input type="checkbox" checked={layout.wrap} onChange={(event) => set({ wrap: event.target.checked })} /> {L('Wrap to the next line when there is no room', 'رفتن به خط بعد وقتی جا نیست')}</label>}
  </>
}

export function ColumnTracks({ layout, L, change, groupId }: { layout: ColumnLayout; groupId?: string; L: Translate; change: (layout: ColumnLayout) => void }) {
  if (layout.dir !== 'grid') return null
  return <>
    <TrackFields L={L} title={L('Grid columns', 'ستون‌های شبکه')} tracks={layout.tracks || DEFAULT_TRACKS}
      change={tracks => change(readLayout({ ...layout, tracks }))} />
    <GridBreakpointFields layout={layout} L={L} change={change} />
    <GridTrackFields layout={layout} groupId={groupId} L={L} change={change} />
  </>
}

function Spans({ parent, target, column, L, change }: {
  target: BuilderWidget | LayoutContainer; column: BuilderColumn
  parent?: ColumnLayout; L: Translate; change: (span: GridSpan) => void
}) {
  if (parent?.dir !== 'grid') return null
  const value = target.span || DEFAULT_SPAN
  return <>
    <TrackFields L={L} title={L('Column span', 'پهنای بلوک به ستون')} tracks={value}
      max={parent.tracks || DEFAULT_TRACKS} change={tracks => change({ ...value, ...tracks })} />
    <GridPlacementFields column={column} target={target} tracks={parent.tracks || DEFAULT_TRACKS}
      custom={!!parent.breakpoints} L={L} change={change} />
  </>
}

function ContainerFields({ column, group, L, change }: { column: BuilderColumn; group: LayoutContainer; L: Translate; change: Change }) {
  const all = column.containers || []
  const parent = all.find(g => g.id === group.parentId)?.layout || column.layout
  const set = (patch: Partial<LayoutContainer>, history = true) => change(editContainer(column, group.id, patch), history)
  const layout = group.layout
  const flow = (patch: Partial<ColumnLayout>) => set({ layout: { ...layout, ...patch } })
  const tones = { none: L('Clear','ساده'), outline: L('Outline','حاشیه'), soft: L('Tint','ملایم'), accent: L('Accent','تأکیدی') }
  const gaps = { none: L('None','بدون'), sm: L('Small','کم'), md: L('Medium','متوسط'), lg: L('Large','زیاد'), xl: L('Extra large','خیلی زیاد') }
  return <details className="bld-nest">
    <summary>{group.name || L('Container','کانتینر')}</summary>
    <label className="bld-field"><span>{L('Container name','نام کانتینر')}</span>
      <input className="input" value={group.name} maxLength={60} onChange={e => set({ name: e.target.value }, false)} />
    </label>
    <label className="bld-field"><span>{L('Parent container','کانتینر والد')}</span>
      <select className="select" value={group.parentId || ''} onChange={e => set({ parentId: e.target.value || undefined })}>
        <option value="">{L('Column root','ریشهٔ ستون')}</option>
        {all.filter(g => g.id !== group.id && editContainer(column, group.id, { parentId: g.id }) !== column)
          .map(g => <option key={g.id} value={g.id}>{g.name || g.id}</option>)}
      </select>
    </label>
    <label className="bld-field"><span>{L('Container layout','چیدمان کانتینر')}</span>
      <select className="select" value={layout.dir} onChange={e => flow({ dir: e.target.value as ColumnLayout['dir'] })}>
        <option value="column">{L('Stack','زیر هم')}</option><option value="row">{L('Row','کنار هم')}</option>
        <option value="grid">{L('Grid','شبکه')}</option>
      </select>
    </label>
    <ColumnTracks key={group.id} layout={layout} groupId={group.id} L={L} change={layout => set({ layout })} />
    {layout.dir === 'row' && <label className="sa-check">
      <input type="checkbox" checked={layout.wrap} onChange={e => flow({ wrap: e.target.checked })} />
      {L('Wrap blocks','رفتن به خط بعد')}
    </label>}
    <label className="bld-field"><span>{L('Gap','فاصلهٔ داخلی بلوک‌ها')}</span>
      <select className="select" value={layout.gap} onChange={e => flow({ gap: e.target.value as ColumnLayout['gap'] })}>
        {COLUMN_GAPS.map(gap => <option key={gap} value={gap}>{gaps[gap]}</option>)}
      </select>
    </label>
    <label className="bld-field"><span>{L('Surface','ظاهر کانتینر')}</span>
      <select className="select" value={group.tone} onChange={e => set({ tone: e.target.value as LayoutContainer['tone'] })}>
        {CONTAINER_TONES.map(tone => <option key={tone} value={tone}>{tones[tone]}</option>)}
      </select>
    </label>
    {(['inset','radius'] as const).map(key => <label className="bld-field" key={key}>
      <span>{key === 'inset' ? L('Padding','فاصله از لبه') : L('Corner radius','گردی گوشه‌ها')} · {group[key]}px</span>
      <input type="range" min={0} max={key === 'inset' ? 96 : 64} value={group[key]} onChange={e => set({ [key]: Number(e.target.value) }, false)} />
    </label>)}
    <Spans parent={parent} target={group} column={column} L={L} change={span => set({ span })} />
    <button className="btn btn-ghost btn-sm" type="button" onClick={() => change(unwrapContainer(column, group.id), true)}>
      {L('Ungroup and keep blocks','باز کردن گروه با حفظ بلوک‌ها')}
    </button>
  </details>
}

export default function LayoutInspector({ column, widget, change, L }: {
  column: BuilderColumn; widget: BuilderWidget; change: Change; L: Translate
}) {
  const groups = column.containers || []
  const chain = containerChain(groups, widget.containerId)
  const parent = chain.at(-1)?.layout || column.layout || DEFAULT_LAYOUT
  const allowed = canNest(widget.type)
  if (!allowed && parent.dir !== 'grid') return null
  const setSpan = (span: GridSpan) => change({ ...column, widgets: column.widgets.map(w => w === widget ? { ...w, span } : w) }, true)
  const name = L('Container ', 'کانتینر ') + (groups.length + 1)
  return <div className="bld-layout-tools">
    <Spans parent={parent} target={widget} column={column} L={L} change={setSpan} />
    {allowed && <>
      {groups.length > 0 && <label className="bld-field"><span>{L('Move block into','جایگاه بلوک')}</span>
        <select className="select" value={widget.containerId || ''} onChange={e => change(assignContainer(column, widget.id, e.target.value || undefined), true)}>
          <option value="">{L('Column root','ریشهٔ ستون')}</option>
          {groups.map(g => <option key={g.id} value={g.id}>{containerChain(groups, g.id).map(item => item.name || item.id).join(' / ')}</option>)}
        </select>
      </label>}
      {chain.map(group => <ContainerFields key={group.id} column={column} group={group} L={L} change={change} />)}
      {groups.length < MAX_CONTAINERS && chain.length < MAX_DEPTH && <button className="btn btn-ghost btn-sm" type="button"
        onClick={() => change(wrapWidget(column, widget, name), true)}>
        {L('Wrap in container','قرار دادن در کانتینر')}
      </button>}
    </>}
  </div>
}
