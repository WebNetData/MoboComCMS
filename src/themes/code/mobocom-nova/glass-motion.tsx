'use client'

import { useEffect } from 'react'

const surfaces = '.nova-masthead, .mm-bar-wrap[data-mega-section] > .mm-bar, .journal-post .journal-crumb-pill, .ss-dialog-floating, .nova-ref-footer'
const motion = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'

export default function GlassMotion() {
  useEffect(() => {
    const preference = window.matchMedia(motion)
    const opaque = window.matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)')
    let active: HTMLElement | null = null
    let x = 0
    let frame = 0

    const clear = () => {
      cancelAnimationFrame(frame)
      frame = 0
      active?.removeAttribute('data-nova-reflection')
      active?.style.removeProperty('--nova-reflection-x')
      active = null
    }

    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(surfaces) : null
      if (target !== active) clear()
      if (!target) return
      active = target
      x = event.clientX
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (!active?.isConnected) return clear()
        const { left, width } = active.getBoundingClientRect()
        active.style.setProperty('--nova-reflection-x', `${Math.min(width, Math.max(0, x - left)).toFixed(1)}px`)
        active.dataset.novaReflection = ''
      })
    }

    const configure = () => {
      document.removeEventListener('pointermove', move)
      clear()
      if (preference.matches && !opaque.matches && !document.hidden) document.addEventListener('pointermove', move, { passive: true })
    }

    configure()
    preference.addEventListener('change', configure)
    opaque.addEventListener('change', configure)
    document.addEventListener('visibilitychange', configure)
    document.addEventListener('pointerleave', clear)
    return () => {
      preference.removeEventListener('change', configure)
      opaque.removeEventListener('change', configure)
      document.removeEventListener('visibilitychange', configure)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', clear)
      clear()
    }
  }, [])

  return <svg className="nova-glass-filter" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id="nova-glass-edge" x="-4%" y="-25%" width="108%" height="150%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".009 .042" numOctaves="1" seed="12" result="edge" />
        <feDisplacementMap in="SourceGraphic" in2="edge" scale="7" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>
}
