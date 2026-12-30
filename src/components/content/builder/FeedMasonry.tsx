'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

const unit = 2

/** Keep the server grid and its link order. Pack only after intrinsic card sizes are available. */
export default function FeedMasonry({ kind, children }: { kind: 'posts' | 'products' | 'media-grid'; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const grid = root.current
    if (!grid?.childElementCount || typeof ResizeObserver === 'undefined') return
    const cards = Array.from(grid.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
    const observer = new ResizeObserver(entries => {
      if (!grid.clientWidth) return
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0
      // align-items:start keeps the measured border box independent of its row span.
      for (const entry of entries) {
        const card = entry.target
        if (!(card instanceof HTMLElement)) continue
        const height = entry.borderBoxSize?.[0]?.blockSize ?? Math.ceil(card.offsetHeight + 0.5)
        const end = 'span ' + Math.max(1, Math.ceil((height + gap) / unit))
        if (card.style.gridRowEnd !== end) card.style.gridRowEnd = end
      }
      grid.style.gridAutoRows = unit + 'px'
      grid.style.rowGap = '0px'
    })
    for (const card of cards) observer.observe(card, { box: 'border-box' })
    return () => {
      observer.disconnect()
      grid.style.gridAutoRows = ''
      grid.style.rowGap = ''
      for (const card of cards) card.style.gridRowEnd = ''
    }
  }, [children])
  return <div ref={root} className={'br-' + kind + ' br-masonry'}>{children}</div>
}
