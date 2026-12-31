'use client'

import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { artworkClass, cropStyle, type ArtworkMask, type PhotoOptions } from '@/modules/site/domain/builder-artwork'
import { canvasItemKey } from '@/modules/site/domain/builder-canvas-items'
import SiteImage from '@/components/media/SiteImage'
import PhotoViewer, { type GalleryPhoto } from './PhotoViewer'
import './interactive-design.css'

type CollectionProps = {
  artwork?: ArtworkMask
  photos: (GalleryPhoto & PhotoOptions)[]
  columns: number
  shape: string
  fa: boolean
  compact?: number
  narrow?: number
  gap?: number
  thumbnails?: boolean
  swipe?: boolean
}

export function PhotoCollection({
  photos, columns, shape, fa, compact, narrow, gap, thumbnails = false, swipe = true, artwork,
}: CollectionProps) {
  const [group, setGroup] = useState('')
  const [index, setIndex] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const groups = Array.from(new Set(photos.map(item => item.group).filter(Boolean)))
  const selected = groups.includes(group) ? group : ''
  const shown = selected ? photos.filter(photo => photo.group === selected) : photos
  const style: CSSProperties & Record<`--${string}`, string | number | undefined> = {
    ...artwork?.vars,
    '--bri-cols': columns,
    '--bri-cols-compact': compact,
    '--bri-cols-narrow': narrow,
    '--bri-gap': gap === undefined ? undefined : gap + 'px',
  }

  function openPhoto(position: number, button: HTMLButtonElement) {
    trigger.current = button
    setIndex(position)
    dialog.current?.showModal()
  }

  function closeViewer() {
    setIndex(null)
    trigger.current?.focus({ preventScroll: true })
    trigger.current = null
  }

  return <div className="bri-collection">
    {groups.length > 0 && <div className="bri-choice" role="group" aria-label={fa ? 'فیلتر تصاویر' : 'Filter photos'}>
      {['', ...groups].map(value => <button type="button" key={value} aria-pressed={value === selected}
        onClick={() => setGroup(value)}>{value || (fa ? 'همه' : 'All')}</button>)}
    </div>}
    <div className="bri-grid" data-shape={shape} style={style}>
      {shown.map((photo, i) => <button key={photo.src + i} type="button" className="bri-photo" data-gallery-photo={i}
        data-bld-copy={photo.canvasIndex === undefined ? undefined : canvasItemKey('filter-gallery', fa ? 'fa' : 'en', photo.canvasIndex, 'title')}
        aria-haspopup="dialog" aria-label={photo.title || photo.alt || (fa ? 'نمایش تصویر ' : 'View photo ') + (i + 1)}
        onClick={event => openPhoto(i, event.currentTarget)}>
        <SiteImage className={artworkClass(artwork, i, photo.maskUse)} style={cropStyle(photo, artwork)}
          source={photo.src} requestWidth={640} alt={photo.alt} loading="lazy" decoding="async"
          data-bld-image={photo.canvasIndex === undefined ? undefined : String(photo.canvasIndex)}
          data-bld-original={photo.canvasIndex === undefined ? undefined : photo.src} />
        {photo.title && <span>{photo.title}</span>}
      </button>)}
    </div>
    <PhotoViewer dialog={dialog} photos={shown} index={index} onSelect={setIndex} onClose={closeViewer}
      fa={fa} thumbnails={thumbnails} swipe={swipe} />
  </div>
}

export function TemplatePanel({ label, fa, position, size, children }: { label: string; fa: boolean; position: string; size: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [open, setOpen] = useState(false)
  return <>
    <button className="btn btn-primary" type="button" aria-controls={id} aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { setOpen(true); dialog.current?.showModal() }}>{label}</button>
    <dialog ref={dialog} id={id} aria-label={label} className="bri-dialog" data-position={position} data-size={size} onClose={() => setOpen(false)}>
      <button className="bri-close" type="button" aria-label={fa ? 'بستن پنل' : 'Close panel'} onClick={() => dialog.current?.close()}>×</button>
      {open && children}
    </dialog>
  </>
}

export function TemplateSwitch({ labels, first, second }: { labels: [string, string]; first: ReactNode; second: ReactNode }) {
  const [secondActive, setSecondActive] = useState(false)
  const id = useId()
  return <div className="bri-switch">
    <div className="bri-choice">
      {labels.map((label, index) => <button key={index} type="button" aria-pressed={secondActive === !!index} aria-controls={id}
        onClick={() => setSecondActive(!!index)}>{label}</button>)}
    </div>
    <div id={id}>{secondActive ? second : first}</div>
  </div>
}
