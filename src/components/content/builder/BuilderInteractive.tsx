'use client'

import { useEffect, useId, useRef, useState, type ReactNode, type TouchEvent } from 'react'

// Client-side controls for grouped content, counters and countdowns.
const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Panel = { title: string } & ({ html: string; content?: never } | { content: ReactNode; html?: never })

type DeckOptions = { desktop: number; tablet: number; mobile: number; swipe: boolean }
const defaultDeck = { desktop: 1, tablet: 1, mobile: 1, swipe: true }
type PanelProps = { deck?: DeckOptions; tabs: Panel[]; initial: number; label: string; presentation: string; fa: boolean }

function panelBody(tab: Panel) {
  return tab.content ? tab.content : <div className="br-rich" dangerouslySetInnerHTML={{ __html: tab.html ?? '' }} />
}

function direction(button: HTMLButtonElement, key: string) {
  const rtl = getComputedStyle(button).direction === 'rtl'
  return (key === 'ArrowLeft') === rtl ? 1 : -1
}

function canSwipe(target: EventTarget, track: HTMLDivElement) {
  if (!(target instanceof Element) || target.closest('.br-deck-track') !== track) return false
  if (target.closest('a, button, input, textarea, select, form, label, video, audio, summary, [contenteditable], [role="button"], [role="slider"], .br-carousel, .br-slides, .br-tabs-list')) return false
  for (let node: Element | null = target; node && node !== track; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && /auto|scroll/.test(getComputedStyle(node).overflowX)) return false
  }
  return true
}

function useDeckSwipe(enabled: boolean, move: (step: number) => void) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  function cancel() { start.current = null }
  function begin(event: TouchEvent<HTMLDivElement>) {
    cancel()
    if (!enabled || event.touches.length !== 1 || !canSwipe(event.target, event.currentTarget)) return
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
    move((dx > 0) === rtl ? 1 : -1)
  }
  return { onTouchStart: begin, onTouchCancel: cancel, onTouchEnd: finish }
}

function Slides({ tabs, initial, label, fa, deck = defaultDeck }: PanelProps) {
  const [active, setActive] = useState(initial)
  const id = useId()
  const move = (step: number) => setActive(current => (current + step + tabs.length) % tabs.length)
  const number = (value: number) => fa ? String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]) : value
  const swipe = useDeckSwipe(deck.swipe && tabs.length > 1, move)
  const slide = tabs[active]
  return <div className="br-tabs br-deck" role="region" aria-roledescription={fa ? 'اسلایدر' : 'Carousel'}
    aria-label={label || (fa ? 'اسلایدهای محتوا' : 'Content slides')}>
    <div className="br-deck-nav" onKeyDown={event => {
      if (!(event.target instanceof HTMLButtonElement)) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(direction(event.target, event.key)) }
      if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); setActive(event.key === 'Home' ? 0 : tabs.length - 1) }
    }}>
      {tabs.length > 1 && <button type="button" aria-controls={id} aria-label={fa ? 'اسلاید قبلی' : 'Previous slide'} onClick={() => move(-1)}><span aria-hidden="true">←</span></button>}
      <div aria-live="polite" aria-atomic="true">
        <bdi dir="ltr">{number(active + 1)} / {number(tabs.length)}</bdi>
        <strong dir="auto">{slide.title}</strong>
      </div>
      {tabs.length > 1 && <button type="button" aria-controls={id} aria-label={fa ? 'اسلاید بعدی' : 'Next slide'} onClick={() => move(1)}><span aria-hidden="true">→</span></button>}
    </div>
    <div id={id} className="br-deck-track" {...swipe}>
      {tabs.map((_, offset) => {
        // Keep stable panel identities and align the tab order with the visible order after wrapping.
        const index = (active + offset) % tabs.length
        const tab = tabs[index]
        return <div key={index} className={panelClass(tab)} role="group" aria-label={tab.title}
          aria-roledescription={fa ? 'اسلاید' : 'Slide'}
          data-hide-desktop={offset >= deck.desktop || undefined}
          data-hide-tablet={offset >= deck.tablet || undefined}
          data-hide-mobile={offset >= deck.mobile || undefined}>
          {panelBody(tab)}
        </div>
      })}
    </div>
  </div>
}

function panelClass(tab: Panel) {
  return tab.content ? 'br-tabs-panel br-tabs-design' : 'br-tabs-panel'
}

export function BuilderTabs(props: PanelProps) {
  const { tabs, initial, label, presentation, fa } = props
  const id = useId()
  const [selected, setActive] = useState(initial)
  const active = selected < tabs.length ? selected : 0
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  if (!tabs.length) return null
  if (presentation === 'slides') return <Slides {...props} />
  const accordion = presentation === 'accordion'
  const control = (tab: Panel, index: number) => <button key={index} ref={node => { buttons.current[index] = node }}
    type="button" id={`${id}-t${index}`} aria-controls={`${id}-p${index}`} className={active === index ? 'is-on' : ''}
    {...(accordion ? { 'aria-expanded': active === index } : { role: 'tab', 'aria-selected': active === index, tabIndex: active === index ? 0 : -1 })}
    onClick={() => setActive(accordion && active === index ? -1 : index)}
    onKeyDown={event => {
      const key = event.key
      let next = index
      if (key === 'Home') next = 0
      else if (key === 'End') next = tabs.length - 1
      else if (accordion && (key === 'ArrowUp' || key === 'ArrowDown')) next += key === 'ArrowUp' ? -1 : 1
      else if (!accordion && (key === 'ArrowLeft' || key === 'ArrowRight')) next += direction(event.currentTarget, key)
      else return
      event.preventDefault()
      next = (next + tabs.length) % tabs.length
      if (!accordion) setActive(next)
      buttons.current[next]?.focus()
    }}>{tab.title}{accordion && <span aria-hidden="true">{active === index ? '−' : '+'}</span>}</button>
  const panelProps = (tab: Panel, index: number) => ({
    id: `${id}-p${index}`, 'aria-labelledby': `${id}-t${index}`, hidden: active !== index, tabIndex: 0, className: panelClass(tab),
  })
  if (accordion) return <div className="br-tabs br-fold" role="group" aria-label={label || (fa ? 'آکاردئون محتوا' : 'Content accordion')}>
    {tabs.map((tab, index) => <div className="br-fold-item" key={index}>
      {control(tab, index)}
      <div role="group" {...panelProps(tab, index)}>{panelBody(tab)}</div>
    </div>)}
  </div>
  return <div className="br-tabs">
    <div className="br-tabs-list" role="tablist" aria-label={label || (fa ? 'زبانه‌های محتوا' : 'Content tabs')}>{tabs.map(control)}</div>
    {tabs.map((tab, index) => <div key={index} role="tabpanel" {...panelProps(tab, index)}>{panelBody(tab)}</div>)}
  </div>
}

export function BuilderCounter({ value, suffix, locale }: { value: number; suffix: string; locale: string }) {
  const node = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(value)
  useEffect(() => {
    const el = node.current
    if (!el || still() || !('IntersectionObserver' in window) || !Number.isFinite(value) || value === 0) return
    let frame = 0
    setShown(0)
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      watch.disconnect()
      const started = performance.now(), length = 1400
      const tick = (now: number) => {
        const t = Math.min(1, (now - started) / length), eased = 1 - Math.pow(1 - t, 3)
        setShown(Math.round(value * eased))
        if (t < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    watch.observe(el)
    return () => { watch.disconnect(); cancelAnimationFrame(frame) }
  }, [value])
  return <span ref={node} className="num">{shown.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')}{suffix}</span>
}

const PARTS: [number, string, string][] = [[86_400_000, 'روز', 'days'], [3_600_000, 'ساعت', 'hours'], [60_000, 'دقیقه', 'minutes'], [1000, 'ثانیه', 'seconds']]

export function BuilderCountdown({ until, done, locale }: { until: string; done: string; locale: string }) {
  const target = Date.parse(until)
  // The first paint is the same on the server and in the browser (no clock yet); the clock starts after mounting.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  if (!Number.isFinite(target)) return null
  const left = now === null ? null : Math.max(0, target - now)
  if (left === 0) return <p className="br-countdown-done" role="status">{done}</p>
  let rest = left ?? 0
  return <div className="br-countdown" role="timer" aria-live="off" aria-label={new Date(target).toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')}>
    {PARTS.map(([size, fa, en]) => { const count = Math.floor(rest / size); rest -= count * size; return <div key={en} className="br-countdown-part"><strong className="num">{left === null ? '–' : count.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US', { minimumIntegerDigits: 2 })}</strong><span>{locale === 'fa' ? fa : en}</span></div> })}
  </div>
}
