'use client'

import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import SiteImage from '@/components/media/SiteImage'
import Icon from '@/components/site/Icon'
import { detailAnchor, markerPosition, type PointDetail, type PointMarker, type Position } from '@/modules/site/domain/builder-hotspots'
import './interactive-design.css'
import './point-details.css'

type Point = PointMarker & Position & { title: string; text: string; href: string }
type MapProps = { src: string; alt: string; points: Point[]; fa: boolean; previewCover?: boolean }

/** Use local offsets so a scaled preview, text zoom or transformed parent never changes the origin. */
function usePlacement(figure: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, side?: PointDetail, index?: number) {
  useLayoutEffect(() => {
    const card = panel.current
    const picture = figure.current?.querySelector<HTMLElement>('.bri-picture')
    const pin = picture?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
    if (!card || !picture || !pin || !side || typeof ResizeObserver === 'undefined') return
    const layout = () => {
      const width = pin.offsetWidth, height = pin.offsetHeight
      const result = detailAnchor(side, { width: picture.clientWidth, height: picture.clientHeight }, {
        left: pin.offsetLeft - width / 2, top: pin.offsetTop - height / 2, width, height,
      }, { width: card.offsetWidth, height: card.offsetHeight })
      if (!result) {
        delete card.dataset.side
        return
      }
      card.style.setProperty('--pin-left', result.left + 'px')
      card.style.setProperty('--pin-top', result.top + 'px')
      card.style.setProperty('--pin-tip', result.tip + 'px')
      card.dataset.side = result.side
    }
    const observer = new ResizeObserver(layout)
    observer.observe(picture)
    observer.observe(card)
    observer.observe(pin)
    layout()
    return () => {
      observer.disconnect()
      delete card.dataset.side
    }
  }, [figure, panel, side, index])
}

function Pin({ item, number, fa, selected, controls, activate }: {
  item: Point; number: number; fa: boolean; selected: boolean; controls: string
  activate: (button: HTMLButtonElement, keyboard: boolean) => void
}) {
  const ordinal = number.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const pointName = (fa ? 'نقطهٔ ' : 'Point ') + ordinal
  const title = [item.label, pointName, item.title === pointName ? '' : item.title].filter(Boolean).join(' · ')
  return <button type="button" className="bri-pin" style={markerPosition(item, item.label)}
    aria-label={title} aria-expanded={item.detail ? selected : undefined}
    aria-pressed={item.detail ? undefined : selected} aria-controls={selected || !item.detail ? controls : undefined}
    data-label={item.label ? '' : undefined} onClick={event => activate(event.currentTarget, event.detail === 0)}>
    {item.icon ? <Icon name={item.icon} size={20} /> : item.label ? <bdi>{item.label}</bdi> : ordinal}
  </button>
}

export default function ImagePoints({ src, alt, points, fa, previewCover }: MapProps) {
  const [active, setActive] = useState<number | null>(() => points[0]?.detail ? null : 0)
  const detail = useId()
  const figure = useRef<HTMLElement>(null)
  const panel = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const focusDetail = useRef(false)
  const point = active === null ? undefined : points[active]
  usePlacement(figure, panel, point?.detail, active ?? undefined)

  useLayoutEffect(() => {
    if (!point?.detail) return
    if (focusDetail.current) panel.current?.focus({ preventScroll: true })
    focusDetail.current = false
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !figure.current?.contains(event.target)) setActive(null)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [point?.detail, active])

  const dismiss = () => {
    setActive(null)
    trigger.current?.focus({ preventScroll: true })
  }
  return <figure className="bri-map" data-pin-cover={previewCover ? src : undefined} ref={figure} onKeyDown={event => {
    if (event.key === 'Escape' && point?.detail) {
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    }
  }}>
    <div className="bri-picture">
      <SiteImage source={src} requestWidth={1280} alt={alt} loading="lazy" decoding="async" />
      {points.map((item, index) => <Pin key={index} item={item} number={index + 1} fa={fa} selected={item === point}
        controls={detail} activate={(button, keyboard) => {
          if (item.detail && item === point) return dismiss()
          trigger.current = button
          focusDetail.current = keyboard && !!item.detail
          setActive(index)
        }} />)}
    </div>
    <figcaption className="bri-detail" id={detail} hidden={!point} ref={panel}
      data-disclosure={point?.detail ? '' : undefined} tabIndex={point?.detail ? -1 : undefined}
      aria-live={point?.detail ? undefined : 'polite'} aria-atomic="true">
      {point && <>
        <strong>{point.href && point.href !== '#' ? <a href={point.href}>{point.title} ↗</a> : point.title}</strong>
        {point.text && <p>{point.text}</p>}
        {point.detail && <button type="button" className="bri-dismiss" onClick={dismiss}
          aria-label={fa ? 'بستن توضیحات' : 'Close details'}>×</button>}
      </>}
    </figcaption>
  </figure>
}
