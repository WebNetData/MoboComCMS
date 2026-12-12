'use client'

import { useRef, type PointerEvent, type ReactNode } from 'react'

export default function Nightscape({ children }: { children: ReactNode }) {
  const scenery = useRef<HTMLDivElement>(null)
  const ridge = useRef<HTMLImageElement>(null)
  const sky = useRef<HTMLImageElement>(null)

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!sky.current || !ridge.current || !scenery.current || event.pointerType !== 'mouse') return
    const reset = event.type === 'pointerleave' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rect = scenery.current.getBoundingClientRect()
    const dx = reset ? 0 : (event.clientX - rect.left) / rect.width - .5
    const dy = reset ? 0 : (event.clientY - rect.top) / rect.height - .5
    sky.current.style.transform = `translate3d(${dx * 10}px,${dy * 6}px,0)`
    ridge.current.style.transform = `translate3d(${-dx * 22}px,${-dy * 14}px,0)`
  }

  return <div className="nv-night" ref={scenery} onPointerMove={move} onPointerLeave={move}>
    <div className="nv-scene" aria-hidden="true">
      <img ref={sky} src="/images/nova/horizon.webp" alt="" width="2160" height="888" fetchPriority="high" />
      <i className="nv-comet" />
      <img ref={ridge} src="/images/nova/ridge.webp" alt="" width="2160" height="888" />
    </div>
    {children}
  </div>
}
