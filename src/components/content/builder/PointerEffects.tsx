'use client'

import { useEffect } from 'react'
import { motionWidths } from '@/modules/site/domain/builder-motion'

let mounted = 0

/**
 * Pointer effects of the builder's advanced style: one listener for the page sets --mx/--my (0…1) and --ptr-on on
 * the `.br-ptr` element under a fine pointer; CSS draws tilt, magnet and spotlight from them. Nothing runs for
 * touch screens or reduced motion.
 */
function install() {
  const media = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
  const ranges = (limits?: { mobile: number; tablet: number }) => {
    const queries = motionWidths(limits)
    return { desktop: matchMedia(queries.desktop), tablet: matchMedia(queries.tablet) }
  }
  const defaults = ranges()
  // Cache just the last customized pair, including while the pointer is over a disabled layer.
  let custom: { key: string; media: ReturnType<typeof ranges> } | undefined
  const layerRanges = (el: HTMLElement) => {
    const match = /(?:^|\s)br-ptr-limits-(\d{3,4})-(\d{3,4})(?=\s|$)/.exec(el.className)
    if (!match) return defaults
    if (custom?.key !== match[0]) {
      custom = { key: match[0], media: ranges({ mobile: Number(match[1]), tablet: Number(match[2]) }) }
    }
    return custom.media
  }

  let frame = 0, active: HTMLElement | null = null, x = 0, y = 0
  const reset = (el: HTMLElement) => { el.style.setProperty('--mx', '.5'); el.style.setProperty('--my', '.5'); el.style.setProperty('--ptr-on', '0') }
  const paint = () => {
    frame = 0
    if (!active) return
    const { desktop, tablet } = layerRanges(active)
    const device = desktop.matches ? 'desktop' : tablet.matches ? 'tablet' : 'mobile'
    if (document.documentElement.hasAttribute('data-br-reduce') || active.classList.contains('br-ptr-off-' + device)) {
      leave()
      return
    }
    const box = active.getBoundingClientRect()
    if (!box.width || !box.height) return
    active.style.setProperty('--mx', String(Math.min(1, Math.max(0, (x - box.left) / box.width))))
    active.style.setProperty('--my', String(Math.min(1, Math.max(0, (y - box.top) / box.height))))
    active.style.setProperty('--ptr-on', '1')
  }
  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    const el = (event.target as Element | null)?.closest?.('.br-ptr') as HTMLElement | null
    if (active && active !== el) reset(active)
    active = el; x = event.clientX; y = event.clientY
    if (el && !frame) frame = requestAnimationFrame(paint)
  }
  const leave = () => {
    cancelAnimationFrame(frame)
    frame = 0
    if (active) reset(active)
    active = null
  }
  const detach = () => {
    document.removeEventListener('pointermove', move)
    document.documentElement.removeEventListener('pointerleave', leave)
    window.removeEventListener('resize', leave)
    leave()
  }
  const sync = () => {
    if (!media.matches) return detach()
    document.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('resize', leave)
  }
  media.addEventListener('change', sync)
  sync()
  return () => {
    media.removeEventListener('change', sync)
    detach()
  }
}

let stop: (() => void) | undefined
export default function PointerEffects() {
  useEffect(() => {
    if (mounted++ === 0) stop = install()
    return () => {
      if (--mounted === 0) {
        stop?.()
        stop = undefined
      }
    }
  }, [])
  return null
}
