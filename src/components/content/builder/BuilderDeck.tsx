'use client'

import { useCallback, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode, type TouchEvent } from 'react'
import { deckWindow, type DeckOptions, type SlideEffect } from '@/modules/site/domain/builder-deck'

type Entry = { id?: number; title: string; effect?: SlideEffect; className: string; body: ReactNode }
type Props = { entries: Entry[]; initial: number; label: string; fa: boolean; options: DeckOptions; feed?: boolean }

const mobile = '(max-width: 767px)'
const desktop = '(min-width: 1025px)'
const device = () => matchMedia(mobile).matches ? 'mobile' : matchMedia(desktop).matches ? 'desktop' : 'tablet'
const serverDevice = () => 'desktop' as const
function subscribe(refresh: () => void) {
  const queries = [matchMedia(mobile), matchMedia(desktop)]
  for (const query of queries) query.addEventListener('change', refresh)
  return () => { for (const query of queries) query.removeEventListener('change', refresh) }
}

function canSwipe(target: EventTarget, track: HTMLDivElement, feed: boolean) {
  if (!(target instanceof Element) || target.closest('.br-deck-track') !== track) return false
  const link = target.closest('a')
  if (link && !(feed && link.matches('.br-feed-slide > a'))) return false
  if (target.closest('button, input, textarea, select, form, label, video, audio, summary, [contenteditable], [role="button"], [role="slider"], .br-carousel, .br-slides, .br-tabs-list')) return false
  for (let node: Element | null = target; node && node !== track; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && /auto|scroll/.test(getComputedStyle(node).overflowX)) return false
  }
  return true
}

function useDeckSwipe(enabled: boolean, move: (step: number) => void, feed: boolean) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressUntil = useRef(0)
  function cancel() { start.current = null }
  function begin(event: TouchEvent<HTMLDivElement>) {
    cancel()
    suppressUntil.current = 0
    if (!enabled || event.touches.length !== 1 || !canSwipe(event.target, event.currentTarget, feed)) return
    const finger = event.touches[0]
    start.current = { id: finger.identifier, x: finger.clientX, y: finger.clientY }
  }
  function finish(event: TouchEvent<HTMLDivElement>) {
    const from = start.current
    cancel()
    if (!from || !enabled || event.touches.length || event.changedTouches.length !== 1 || event.defaultPrevented) return
    const finger = event.changedTouches[0]
    const dx = finger.clientX - from.x
    const dy = finger.clientY - from.y
    if (finger.identifier !== from.id || Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
    if (window.getSelection()?.type === 'Range') return
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    if (feed) suppressUntil.current = performance.now() + 500
    move((dx > 0) === rtl ? 1 : -1)
  }
  function guardClick(event: MouseEvent<HTMLDivElement>) {
    // Leave a keyboard activation or a fresh tap alone.
    if (!event.detail || performance.now() >= suppressUntil.current) return
    suppressUntil.current = 0
    event.preventDefault()
    event.stopPropagation()
  }
  return { onTouchStart: begin, onTouchCancel: cancel, onTouchEnd: finish, onClickCapture: feed ? guardClick : undefined }
}

function enter(panel: HTMLElement, effect: SlideEffect, duration: number, step: number) {
  if (!panel.animate) return
  const root = panel.ownerDocument.documentElement
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  if (effect === 'none' || motion.matches || root.hasAttribute('data-br-reduce')) return
  const sign = getComputedStyle(panel).direction === 'rtl' ? -step : step
  const from = effect === 'slide' ? `translateX(${sign * 12}px)` : effect === 'zoom' ? 'scale(.97)' : 'none'
  const animation = panel.animate([{ opacity: 0.3, transform: from }, { opacity: 1, transform: 'none' }],
    { duration, easing: 'cubic-bezier(.2,.7,.3,1)', id: 'br-deck-entry' })
  const cancel = () => animation.cancel()
  const observer = new MutationObserver(() => { if (root.hasAttribute('data-br-reduce')) cancel() })
  observer.observe(root, { attributes: true, attributeFilter: ['data-br-reduce'] })
  motion.addEventListener('change', cancel)
  const release = () => { observer.disconnect(); motion.removeEventListener('change', cancel) }
  void animation.finished.then(release, release)
  return cancel
}

const localNumber = (n: number, fa: boolean) => fa ? String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]) : String(n)
function arrow(target: HTMLElement, key: string) {
  return (key === 'ArrowLeft') === (getComputedStyle(target).direction === 'rtl') ? 1 : -1
}

function Positions({ entries, fa, pager, active, last, id, go }: Pick<Props, 'entries' | 'fa'> & {
  pager: DeckOptions['pager']; active: number; last: number; id: string; go: (index: number) => void
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  if (!last || pager === 'none') return null
  return <div className="br-deck-pager" role="group" aria-label={fa ? 'انتخاب اسلاید' : 'Choose slide'}>
    {entries.slice(0, last + 1).map(({ title, id: entryId }, index) => {
      const n = localNumber(index + 1, fa)
      return <button type="button" key={entryId ?? index} data-deck-position={index + 1} aria-controls={id}
        ref={node => { buttons.current[index] = node }}
        aria-label={fa ? `اسلاید ${n}، ${title}` : `Slide ${n}, ${title}`}
        aria-current={index === active ? 'true' : undefined} tabIndex={active === index ? 0 : -1}
        onClick={() => go(index)} onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
          const key = event.key
          let target = index
          if (key === 'Home') target = 0
          else if (key === 'End') target = last
          else if (key === 'ArrowLeft' || key === 'ArrowRight') target = Math.max(0, Math.min(last, index + arrow(event.currentTarget, key)))
          else return
          event.preventDefault()
          go(target)
          buttons.current[target]?.focus()
        }}>
        {pager === 'numbers' ? n : <span aria-hidden="true" />}
      </button>
    })}
  </div>
}

export default function BuilderDeck({ entries, initial, label, fa, options, feed = false }: Props) {
  const [requested, setRequested] = useState(initial)
  const root = useRef<HTMLDivElement>(null)
  const focused = useRef<Element | null>(null)
  const listen = useCallback((refresh: () => void) => subscribe(() => {
    const current = document.activeElement
    focused.current = current && root.current?.contains(current) ? current : null
    refresh()
  }), [])
  const size = useSyncExternalStore(listen, device, serverDevice)
  const loop = options.loop && (!feed || entries.length > options[size])
  const { active, last, previous, next } = deckWindow(entries.length, requested, options[size], { step: options.step, loop })
  const id = useId()
  const track = useRef<HTMLDivElement>(null)
  const pending = useRef<{ index: number; direction: number } | null>(null)
  const effect = entries[active].effect ?? options.effect
  useLayoutEffect(() => {
    const prior = focused.current
    focused.current = null
    if (prior && (!prior.isConnected || !prior.getClientRects().length) &&
      (document.activeElement === document.body || document.activeElement === prior) && root.current) {
      const current = root.current.querySelector<HTMLButtonElement>(':scope > .br-deck-pager > [aria-current]')
      const target = current ?? root.current
      target.focus({ preventScroll: true })
    }
  }, [size])
  useLayoutEffect(() => {
    const action = pending.current
    pending.current = null
    const panel = track.current?.firstElementChild
    if (action?.index === active && panel instanceof HTMLElement) {
      return enter(panel, effect, options.duration, action.direction)
    }
  }, [active, effect, options.duration, size])
  function go(index: number, direction = Math.sign(index - active)) {
    if (index === active) return
    pending.current = { index, direction }
    setRequested(index)
  }
  const end = loop ? active + 1 : Math.min(entries.length, active + options[size])
  const range = localNumber(active + 1, fa) + (end > active + 1 ? '–' + localNumber(end, fa) : '')
  const move = (step: number) => go(step > 0 ? next : previous, step)
  const swipe = useDeckSwipe(options.swipe && last > 0, move, feed)
  return <div ref={root} tabIndex={-1} className="br-tabs br-deck" role="region" aria-roledescription={fa ? 'اسلایدر' : 'Carousel'}
    data-feed-carousel={feed ? '' : undefined}
    aria-label={label || (fa ? 'اسلایدهای محتوا' : 'Content slides')}>
    <div className="br-deck-nav" onKeyDown={event => {
      if (!(event.target instanceof HTMLButtonElement) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(arrow(event.target, event.key)) }
      if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); go(event.key === 'Home' ? 0 : last) }
    }}>
      {last > 0 && <button type="button" aria-controls={id} aria-disabled={previous === active} aria-label={fa ? 'اسلاید قبلی' : 'Previous slide'} onClick={() => move(-1)}><span aria-hidden="true">←</span></button>}
      <div aria-live="polite" aria-atomic="true">
        <bdi dir="ltr">{range} / {localNumber(entries.length, fa)}</bdi>
        <strong dir="auto">{entries[active].title}</strong>
      </div>
      {last > 0 && <button type="button" aria-controls={id} aria-disabled={next === active} aria-label={fa ? 'اسلاید بعدی' : 'Next slide'} onClick={() => move(1)}><span aria-hidden="true">→</span></button>}
    </div>
    <Positions {...{ entries, fa, active, last, id, go }} pager={options.pager} />
    <div id={id} className="br-deck-track" ref={track} style={{ gap: options.gap }} {...swipe}>
      {entries.map((_, offset) => {
        const index = (active + offset) % entries.length
        const entry = entries[index]
        return <div key={entry.id ?? index} className={entry.className} role="group" aria-label={entry.title}
          aria-roledescription={fa ? 'اسلاید' : 'Slide'}
          data-hide-desktop={offset >= options.desktop || undefined}
          data-hide-tablet={offset >= options.tablet || undefined}
          data-hide-mobile={offset >= options.mobile || undefined}>
          {entry.body}
        </div>
      })}
    </div>
  </div>
}
