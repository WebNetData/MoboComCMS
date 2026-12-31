'use client'

import { useRef, useState, type RefObject } from 'react'
import SiteImage from '@/components/media/SiteImage'
import { useHorizontalSwipe } from './use-horizontal-swipe'

export type GalleryPhoto = { src: string; alt: string; title: string; group: string; canvasIndex?: number }

type Props = {
  dialog: RefObject<HTMLDialogElement | null>
  photos: GalleryPhoto[]
  index: number | null
  onSelect: (index: number) => void
  onClose: () => void
  fa: boolean
  thumbnails: boolean
  swipe: boolean
}

const photoNumber = (number: number, fa: boolean) => number.toLocaleString(fa ? 'fa-IR' : 'en-US')

function PhotoThumbnails({ photos, active, select, fa }: {
  photos: GalleryPhoto[]
  active: number
  select: (index: number) => void
  fa: boolean
}) {
  return <div className="bri-lightbox-thumbs" data-gallery-thumbnails="" role="group"
    aria-label={fa ? 'تصاویر بندانگشتی' : 'Photo thumbnails'}>
    {photos.map((photo, index) => {
      const name = photo.title || photo.alt
      const label = (fa ? 'تصویر ' : 'Photo ') + photoNumber(index + 1, fa)
      return <button key={index + ':' + photo.src} type="button" data-gallery-thumb={index}
        aria-current={active === index ? 'true' : undefined}
        aria-label={name ? label + ' · ' + name : label}
        onClick={() => select(index)}>
        <SiteImage source={photo.src} requestWidth={96} alt="" loading="lazy" decoding="async" />
      </button>
    })}
  </div>
}

export default function PhotoViewer({ dialog, photos, index, onSelect, onClose, fa, thumbnails, swipe }: Props) {
  const [zoomed, setZoomed] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const active = index === null || !photos[index] ? 0 : index
  const current = index === null ? null : photos[active]

  function select(next: number) {
    if (next === active) return
    setZoomed(false)
    onSelect(next)
  }

  function move(step: number) {
    if (photos.length > 1) select((active + step + photos.length) % photos.length)
  }

  const gestures = useHorizontalSwipe<HTMLDivElement>({
    enabled: swipe && !zoomed && photos.length > 1,
    move,
    canStart: target => target instanceof Element && !!target.closest('img'),
  })
  const zoomLabel = fa ? 'بزرگ‌نمایی تصویر' : 'Enlarge photo'
  const panLabel = fa ? 'تصویر بزرگ‌شده، قابل پیمایش' : 'Scrollable enlarged photo'

  return <dialog ref={dialog} className="bri-dialog bri-lightbox" data-gallery-viewer=""
    aria-label={fa ? 'نمایش تصویر' : 'Photo viewer'}
    onClose={() => { setZoomed(false); onClose() }}
    onKeyDown={event => {
      if (!current || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (zoomed && event.target === stage.current)) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
      move((event.key === 'ArrowLeft') === rtl ? 1 : -1)
    }}>
    <div className="bri-lightbox-head">
      <button className="bri-close" type="button" aria-label={fa ? 'بستن تصویر' : 'Close photo'}
        onClick={() => dialog.current?.close()}>×</button>
      {current && <button className="btn btn-ghost" type="button" data-gallery-zoom="" aria-pressed={zoomed}
        onClick={() => setZoomed(value => !value)}>{zoomLabel}</button>}
      {current?.canvasIndex !== undefined && <>
        <button type="button" className="btn btn-ghost" data-gallery-edit="image" data-gallery-row={current.canvasIndex}>
          {fa ? 'تغییر تصویر' : 'Replace image'}
        </button>
        <button type="button" className="btn btn-ghost" data-gallery-edit="title" data-gallery-row={current.canvasIndex}>
          {current.title ? (fa ? 'ویرایش عنوان' : 'Edit title') : (fa ? 'افزودن عنوان' : 'Add title')}
        </button>
      </>}
    </div>
    {current && <>
      <div key={active + ':' + current.src} ref={stage} className="bri-lightbox-stage"
        data-gallery-pan="" data-zoomed={zoomed || undefined} tabIndex={zoomed ? 0 : undefined}
        role={zoomed ? 'region' : undefined} aria-label={zoomed ? panLabel : undefined} {...gestures}>
        <SiteImage source={current.src} requestWidth={1600} alt={current.alt} decoding="async" />
      </div>
      <div className="bri-caption">
        {photos.length > 1 && <button className="btn btn-ghost" type="button" data-gallery-previous=""
          onClick={() => move(-1)}>{fa ? 'قبلی' : 'Previous'}</button>}
        <span aria-live="polite" aria-atomic="true" dir="auto">
          {current.title || current.alt} <bdi>{photoNumber(active + 1, fa)} / {photoNumber(photos.length, fa)}</bdi>
        </span>
        {photos.length > 1 && <button className="btn btn-ghost" type="button" data-gallery-next=""
          onClick={() => move(1)}>{fa ? 'بعدی' : 'Next'}</button>}
      </div>
      {thumbnails && photos.length > 1 && <PhotoThumbnails photos={photos} active={active} select={select} fa={fa} />}
    </>}
  </dialog>
}
