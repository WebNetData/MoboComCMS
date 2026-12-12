'use client'

import { useEffect, useRef } from 'react'

export function SpatialLight() {
  const glow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const layer = glow.current
    const stage = layer?.parentElement
    if (!layer || !stage) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    function move(event: PointerEvent) {
      if (reducedMotion.matches || event.pointerType !== 'mouse') return
      cancelAnimationFrame(frame)
      const { clientX, clientY } = event
      frame = requestAnimationFrame(() => {
        const box = stage!.getBoundingClientRect()
        layer!.style.transform = `translate3d(${clientX - box.left}px, ${clientY - box.top}px, 0)`
        layer!.dataset.active = ''
      })
    }
    function reset() {
      cancelAnimationFrame(frame)
      delete layer!.dataset.active
    }
    stage.addEventListener('pointerenter', move, { passive: true })
    stage.addEventListener('pointermove', move, { passive: true })
    stage.addEventListener('pointerleave', reset)
    reducedMotion.addEventListener('change', reset)
    return () => {
      reset()
      stage.removeEventListener('pointerenter', move)
      stage.removeEventListener('pointermove', move)
      stage.removeEventListener('pointerleave', reset)
      reducedMotion.removeEventListener('change', reset)
    }
  }, [])
  return <div className="nova-space-light" ref={glow} aria-hidden="true" />
}
