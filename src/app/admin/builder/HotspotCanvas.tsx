'use client'

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import SiteImage from '@/components/media/SiteImage'
import Icon from '@/components/site/Icon'
import { BOX_ICONS, type JsonItem } from '@/modules/site/domain/builder'
import { imagePosition, markerFor, markerPosition, nudge, percentage, type Position } from '@/modules/site/domain/builder-hotspots'

export type PinControls = {
  items: JsonItem[]
  labels: string[]
  active: number
  L: (en: string, fa: string) => string
  select: (index: number) => void
  place: (index: number, position: Position) => void
}
type CanvasProps = PinControls & { src: string }
type Drag = { id: number; index: number; startX: number; startY: number }
const locationOf = (item: JsonItem) => ({ x: percentage(item.x), y: percentage(item.y) })

function usePinDrag(select: PinControls['select'], place: PinControls['place']) {
  const drag = useRef<Drag | null>(null)
  const [preview, setPreview] = useState<{ index: number; position: Position } | null>(null)
  const cancel = () => {
    drag.current = null
    setPreview(null)
  }
  const start = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, index, startX: event.clientX, startY: event.clientY }
    select(index)
  }
  const move = (event: PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const current = drag.current
    if (!current || event.pointerId !== current.id) return
    const rect = event.currentTarget.parentElement?.querySelector('img')?.getBoundingClientRect()
    const moved = Math.hypot(event.clientX - current.startX, event.clientY - current.startY) >= 3
    const position = moved && rect ? imagePosition(rect, event.clientX, event.clientY) : undefined
    if (!commit) {
      setPreview(position ? { index: current.index, position } : null)
      return
    }
    cancel()
    if (position) place(current.index, position)
  }
  return { preview, start, move, cancel }
}

export default function HotspotCanvas({ src, items, labels, active, L, select, place }: CanvasProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const help = useId()
  const drag = usePinDrag(select, place)
  const keyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape' && drag.preview) {
      event.preventDefault()
      drag.cancel()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = nudge(locationOf(items[index]), event.key, event.shiftKey)
    if (!next) return
    event.preventDefault()
    select(index)
    place(index, next)
  }
  const current = drag.preview?.position ?? (items[active] && locationOf(items[active]))
  if (status === 'error') return <p role="status">{L('Image unavailable. Check the address or enter coordinates below.', 'تصویر بارگیری نشد. نشانی را بررسی کنید یا مختصات را وارد کنید.')}</p>
  return <div className="bld-pin-canvas">
    <div className="bld-pin-image">
      <SiteImage source={src} requestWidth={1280} alt="" draggable={false} referrerPolicy="no-referrer"
        onLoad={() => setStatus('ready')} onError={() => setStatus('error')} />
      {status === 'ready' && <>
        <button type="button" className="bld-pin-plane" aria-describedby={help}
          aria-label={L('Place on image, Enter for center', 'تعیین جای نقطه روی تصویر، اینتر برای مرکز')}
          onClick={event => {
            const rect = event.currentTarget.parentElement?.querySelector('img')?.getBoundingClientRect()
            const position = event.detail === 0 ? { x: 50, y: 50 } : rect && imagePosition(rect, event.clientX, event.clientY)
            if (position) place(active, position)
          }} />
        {items.map((item, index) => {
          const position = drag.preview?.index === index ? drag.preview.position : locationOf(item)
          const { icon, label } = markerFor(item, BOX_ICONS, L('en', 'fa') === 'fa')
          return <button type="button" key={index} className="bld-image-pin" data-label={label ? '' : undefined} style={markerPosition(position, label)}
            aria-pressed={index === active} aria-label={label ? label + " · " + labels[index] : labels[index]} aria-describedby={help}
            onPointerDown={event => drag.start(event, index)} onPointerMove={event => drag.move(event, false)}
            onPointerUp={event => drag.move(event, true)} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
            onClick={() => select(index)} onKeyDown={event => keyDown(event, index)}>
            {icon ? <Icon name={icon} size={17} /> : label ? <bdi>{label}</bdi> : (index + 1).toLocaleString(L('en-US', 'fa-IR'))}
          </button>
        })}
      </>}
    </div>
    <div className="bld-pin-readout">
      <span>{L('Position', 'موقعیت')}</span>
      <output dir="ltr" aria-live={drag.preview ? 'off' : 'polite'}>{current ? `X ${current.x}% · Y ${current.y}%` : '—'}</output>
    </div>
    <small id={help}>{L('Click to place or drag a point. Arrow keys move 1%, Shift + arrow moves 5%.',
      'روی تصویر بزنید یا نقطه را بکشید. با کلیدهای جهت ۱٪ و همراه Shift پنج درصد جابه‌جا کنید.')}</small>
  </div>
}
