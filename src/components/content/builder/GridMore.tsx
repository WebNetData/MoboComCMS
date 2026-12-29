'use client'

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

type Props = {
  label: string
  fa: boolean
  page: number
  count: number
  more: boolean
  automatic?: boolean
  pending?: boolean
  first?: number
  offset?: number
  boundary?: boolean
  go: (page: number) => void
}

// A single scroll must not navigate two sibling lists to competing URLs.
const handled = new WeakSet<Event>()

function useScrollLoading(ref: RefObject<HTMLDivElement | null>, enabled: boolean, advance: () => void) {
  useEffect(() => {
    const bar = ref.current
    if (!enabled || !bar || typeof IntersectionObserver === 'undefined') return
    let previous = window.scrollY
    let movement: Event | undefined
    let near = false
    let sent = false
    function attempt() {
      if (!near || !movement || sent || handled.has(movement) || document.hidden) return
      const active = document.activeElement
      if (active?.matches(':focus-visible') && (bar?.contains(active) || bar?.previousElementSibling?.contains(active))) return
      handled.add(movement)
      sent = true
      advance()
    }
    const observer = new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting
      attempt()
    }, { rootMargin: '0px 0px 120px' })
    const scroll = (event: Event) => {
      movement = window.scrollY > previous ? event : undefined
      previous = window.scrollY
      attempt()
    }
    observer.observe(bar)
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      sent = true
      observer.disconnect()
      window.removeEventListener('scroll', scroll)
    }
  }, [ref, enabled, advance])
}

function MoreStatus({ offset, count, pending, fa }: Pick<Props, 'count' | 'pending' | 'fa'> & { offset: number }) {
  const number = (value: number) => value.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const range = number(offset + 1) + '–' + number(offset + count)
  return <span role="status" aria-atomic="true">{pending ? (fa ? 'در حال دریافت…' : 'Loading…')
    : <>{fa ? 'نمایش موارد ' : 'Showing items '}<bdi dir="ltr">{range}</bdi></>}</span>
}

export default function GridMore({ label, fa, page, more, count, pending, automatic,
  first = 1, offset = 0, boundary = false, go }: Props) {
  const [paused, setPaused] = useState(false)
  const bar = useRef<HTMLDivElement>(null)
  const manual = useRef<{ page: number; index: number } | null>(null)
  const auto = !!automatic && more && !boundary
  useScrollLoading(bar, auto && !pending && !paused, () => go(page + 1))

  // Keyboard users can continue at the new cards. Never move focus on automatic loads.
  useLayoutEffect(() => {
    const action = manual.current
    if (!action || pending) return
    manual.current = null
    const grid = bar.current?.previousElementSibling
    if (!grid || action.page !== page || !bar.current?.contains(document.activeElement)) return
    const link = grid.hasAttribute('data-feed-carousel')
      ? grid.querySelector<HTMLAnchorElement>('.br-feed-slide > a')
      : grid.querySelectorAll<HTMLAnchorElement>(':scope > a')[action.index]
    link?.focus()
  }, [page, pending])

  function change(next: number) {
    if (pending) return
    manual.current = { page: next, index: !boundary && next > page ? count : 0 }
    go(next)
  }

  const action = boundary ? (fa ? 'مجموعهٔ بعدی' : 'Next set') : (fa ? 'بارگیری بیشتر' : 'Load more')
  return <div ref={bar} className="bri-caption br-grid-more" role="group" aria-label={label}>
    <MoreStatus {...{ offset, count, pending, fa }} />
    {first > 1 && <button type="button" className="btn btn-ghost" aria-disabled={pending}
      onClick={() => change(first - 1)}>{fa ? 'مجموعهٔ قبلی' : 'Previous set'}</button>}
    {(more || page > first) && <button type="button" className="btn btn-primary" data-grid-more={more ? 'next' : 'less'}
      aria-disabled={pending} onClick={() => change(more ? page + 1 : first)}>
      {more ? action : (fa ? 'نمایش کمتر' : 'Show fewer')}
    </button>}
    {auto && <button type="button" className="btn btn-ghost" data-grid-pause="" aria-pressed={paused}
      onClick={() => setPaused(value => !value)}>
      {paused ? (fa ? 'ازسرگیری بارگیری خودکار' : 'Resume automatic loading') : (fa ? 'توقف بارگیری خودکار' : 'Pause automatic loading')}
    </button>}
    {first > 1 && <button type="button" className="btn btn-ghost" aria-disabled={pending}
      onClick={() => change(1)}>{fa ? 'ابتدای فهرست' : 'First results'}</button>}
  </div>
}
