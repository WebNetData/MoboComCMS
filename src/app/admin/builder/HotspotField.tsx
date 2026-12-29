'use client'

import { useId, useRef, useState } from 'react'
import { safeSrc, type JsonItem } from '@/modules/site/domain/builder'
import { HOTSPOT_LIMIT, percentage, type Position } from '@/modules/site/domain/builder-hotspots'
import DynamicFields from './DynamicFields'
import HotspotCanvas, { type PinControls } from './HotspotCanvas'
import PointAppearance from './PointAppearance'
import './hotspot-field.css'

type Props = Pick<PinControls, 'items' | 'L'> & {
  image?: string
  onChange: (items: JsonItem[], history: boolean) => void
}

function PointSelector({ labels, active, L, select }: PinControls) {
  if (!labels.length) return null
  return <label className="bld-field"><span>{L('Selected point', 'نقطهٔ انتخابی')}</span>
    <select className="select" value={active} onChange={event => select(Number(event.currentTarget.value))}>
      {labels.map((label, index) => <option key={label} value={index}>{label}</option>)}
    </select>
  </label>
}

function Placement({ src, ...controls }: PinControls & { src: string }) {
  const title = useId()
  const modal = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const { L } = controls
  if (!src) return <small>{L('Choose an image to place points visually.', 'برای چیدن نقطه‌ها روی تصویر، ابتدا عکس را انتخاب کنید.')}</small>
  return <>
    <HotspotCanvas key={src} src={src} {...controls} />
    <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" data-pin-expand=""
      onClick={() => { modal.current?.showModal(); setOpen(true) }}>{L('Open large view', 'تنظیم در نمای بزرگ')}</button>
    <dialog className="bld-pin-dialog" ref={modal} aria-labelledby={title} onClose={() => setOpen(false)}>
      <div className="bld-pin-header">
        <h3 id={title}>{L('Point placement', 'جای‌گذاری نقاط')}</h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => modal.current?.close()}>{L('Done', 'پایان')}</button>
      </div>
      {open && <>
        <PointSelector {...controls} />
        <HotspotCanvas key={src} src={src} {...controls} />
      </>}
    </dialog>
  </>
}

function PointDetails({ item, L, patch, replace }: {
  item: JsonItem
  L: Props['L']
  patch: (change: JsonItem, history?: boolean) => void
  replace: (next: JsonItem, history?: boolean) => void
}) {
  const fields = [
    ['title', L('Title (FA)', 'عنوان (فارسی)')], ['titleEn', L('Title (EN)', 'عنوان (انگلیسی)')],
    ['text', L('Details (FA)', 'توضیح (فارسی)')], ['textEn', L('Details (EN)', 'توضیح (انگلیسی)')], ['href', L('Link', 'پیوند')],
  ]
  return <>
    <div className="bld-pin-pair">
      {(['x', 'y'] as const).map(axis => <label key={axis} className="bld-item-row">
        <span>{axis === 'x' ? L('From left (%)', 'درصد از چپ') : L('From top (%)', 'درصد از بالا')}</span>
        <input className="input" dir="ltr" inputMode="decimal" data-pin-axis={axis} value={item[axis] ?? ''} placeholder="50"
          onChange={event => patch({ [axis]: event.currentTarget.value })}
          onBlur={event => {
            const raw = event.currentTarget.value
            const next = String(percentage(raw))
            if (next !== raw) patch({ [axis]: next })
          }} />
      </label>)}
    </div>
    <PointAppearance item={item} L={L} patch={patch} />
    <DynamicFields widget={{ type: 'hotspot-point', props: item }} L={L} onApply={replace} />
    {fields.map(([name, label]) => {
      const props = { 'data-pin-detail': name, dir: name.endsWith('En') || name === 'href' ? 'ltr' : undefined, value: item[name] ?? '', maxLength: 600 }
      return <label key={name} className="bld-item-row"><span>{label}</span>
        {name.startsWith('text')
          ? <textarea {...props} rows={2} onChange={event => patch({ [name]: event.currentTarget.value })} />
          : <input {...props} className="input" onChange={event => patch({ [name]: event.currentTarget.value })} />}
      </label>
    })}
  </>
}

export default function HotspotField({ image, items, onChange, L }: Props) {
  const [selected, select] = useState(0)
  const active = Math.max(0, Math.min(selected, items.length - 1))
  const item = items[active]
  const full = items.length >= HOTSPOT_LIMIT
  const add = ({ x, y }: Position) => {
    if (full) return
    select(items.length)
    onChange([...items, { x: String(x), y: String(y) }], true)
  }
  const place = (index: number, position: Position) => {
    if (!items.length) return add(position)
    if (!items[index]) return
    select(index)
    const x = String(position.x), y = String(position.y)
    if (items[index].x === x && items[index].y === y) return
    onChange(items.map((entry, i) => i === index ? { ...entry, x, y } : entry), true)
  }
  const move = (offset: number) => {
    const next = [...items]
    const target = active + offset
    if (!next[target]) return
    next.splice(target, 0, ...next.splice(active, 1))
    select(target)
    onChange(next, true)
  }
  const labels = items.map((row, index) => {
    const title = L(row.titleEn || row.title, row.title || row.titleEn)
    return [L('Point ', 'نقطهٔ ') + (index + 1), title].filter(Boolean).join(' · ')
  })
  const controls = { items, labels, active, L, select, place }
  return <section className="bld-pin-field" aria-label={L('Image points', 'نقاط تصویر')}>
    <div className="bld-pin-header">
      <strong>{L('Points', 'نقاط')} <bdi dir="ltr">{items.length} / {HOTSPOT_LIMIT}</bdi></strong>
      <button type="button" className="btn btn-ghost btn-sm" data-pin-add="" disabled={full}
        onClick={() => add({ x: 50, y: 50 })}>＋ {L('Add point', 'افزودن نقطه')}</button>
    </div>
    <PointSelector {...controls} />
    <Placement src={safeSrc(image)} {...controls} />
    {item && <>
      <PointDetails item={item} L={L}
        patch={(change, history = false) => onChange(items.map((row, i) => i === active ? { ...row, ...change } : row), history)}
        replace={(next, history = true) => onChange(items.map((row, i) => i === active ? next : row), history)} />
      <div className="bld-pin-actions">
        <button type="button" className="btn btn-ghost btn-sm" disabled={!active} onClick={() => move(-1)}>{L('Earlier', 'بالاتر')}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={active === items.length - 1} onClick={() => move(1)}>{L('Later', 'پایین‌تر')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
          select(Math.max(0, active - 1))
          onChange(items.filter((_, i) => i !== active), true)
        }}>{L('Delete point', 'حذف نقطه')}</button>
      </div>
    </>}
  </section>
}
