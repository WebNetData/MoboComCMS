'use client'

import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import SiteImage from '@/components/media/SiteImage'
import './interactive-design.css'

type Point = { x: number; y: number; title: string; text: string; href: string }
type Photo = { src: string; alt: string; title: string; group: string }

export function ImagePoints({ src, alt, points, fa }: { src: string; alt: string; points: Point[]; fa: boolean }) {
  const [active, setActive] = useState(0)
  const detail = useId()
  const point = points[active] ?? points[0]
  return <figure className="bri-map">
    <div className="bri-picture">
      <SiteImage source={src} requestWidth={1280} alt={alt} loading="lazy" decoding="async" />
      {points.map((item, index) => <button type="button" className="bri-pin" style={{ left: `clamp(22px, ${item.x}%, 100% - 22px)`, top: `clamp(22px, ${item.y}%, 100% - 22px)` }}
        key={index} aria-label={item.title} aria-pressed={item === point} aria-controls={detail} onClick={() => setActive(index)}>
        {(index + 1).toLocaleString(fa ? 'fa-IR' : 'en-US')}
      </button>)}
    </div>
    {point && <figcaption className="bri-detail" id={detail} aria-live="polite" aria-atomic="true">
      <strong>{point.href && point.href !== '#' ? <a href={point.href}>{point.title} ↗</a> : point.title}</strong>
      {point.text && <p>{point.text}</p>}
    </figcaption>}
  </figure>
}

export function PhotoCollection({ photos, columns, shape, fa }: { photos: Photo[]; columns: number; shape: string; fa: boolean }) {
  const [group, setGroup] = useState('')
  const [index, setIndex] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const groups = Array.from(new Set(photos.map(item => item.group).filter(Boolean)))
  const selected = groups.includes(group) ? group : ''
  const shown = selected ? photos.filter(photo => photo.group === selected) : photos
  const current = shown[index] ?? shown[0]
  const move = (offset: number) => setIndex(position => (position + offset + shown.length) % shown.length)
  const close = fa ? 'بستن تصویر' : 'Close photo'
  return <div className="bri-collection">
    {groups.length > 0 && <div className="bri-choice" role="group" aria-label={fa ? 'فیلتر تصاویر' : 'Filter photos'}>
      {['', ...groups].map(value => <button type="button" key={value} aria-pressed={value === selected} onClick={() => { setGroup(value); setIndex(0) }}>{value || (fa ? 'همه' : 'All')}</button>)}
    </div>}
    <div className="bri-grid" data-shape={shape} style={{ '--bri-cols': columns } as CSSProperties}>
      {shown.map((photo, i) => <button key={photo.src + i} type="button" className="bri-photo" aria-haspopup="dialog"
        aria-label={photo.title || photo.alt || (fa ? 'نمایش تصویر ' : 'View photo ') + (i + 1)}
        onClick={() => { setIndex(i); dialog.current?.showModal() }}>
        <SiteImage source={photo.src} requestWidth={640} alt={photo.alt} loading="lazy" decoding="async" />
        {photo.title && <span>{photo.title}</span>}
      </button>)}
    </div>
    {current && <dialog ref={dialog} className="bri-dialog bri-lightbox" aria-label={fa ? 'نمایش تصویر' : 'Photo viewer'}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          move((event.key === 'ArrowLeft') === fa ? 1 : -1)
        }
      }}>
      <button className="bri-close" type="button" aria-label={close} onClick={() => dialog.current?.close()}>×</button>
      <SiteImage source={current.src} requestWidth={1600} alt={current.alt} loading="lazy" decoding="async" />
      <div className="bri-caption">
        {shown.length > 1 && <button className="btn btn-ghost" type="button" onClick={() => move(-1)}>{fa ? 'قبلی' : 'Previous'}</button>}
        <span aria-live="polite">{current.title || current.alt} <bdi>{index + 1} / {shown.length}</bdi></span>
        {shown.length > 1 && <button className="btn btn-ghost" type="button" onClick={() => move(1)}>{fa ? 'بعدی' : 'Next'}</button>}
      </div>
    </dialog>}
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
