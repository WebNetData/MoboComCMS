'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import BuilderDeck from './BuilderDeck'
import { deckOptions, type DeckOptions, type SlideEffect } from '@/modules/site/domain/builder-deck'

// Client-side controls for grouped content, counters and countdowns.
const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Panel = { title: string; effect?: SlideEffect } & ({ html: string; content?: never } | { content: ReactNode; html?: never })

type PanelProps = { deck?: DeckOptions; tabs: Panel[]; initial: number; label: string; presentation: string; fa: boolean }

function panelBody(tab: Panel) {
  return tab.content ? tab.content : <div className="br-rich" dangerouslySetInnerHTML={{ __html: tab.html ?? '' }} />
}

function direction(button: HTMLButtonElement, key: string) {
  const rtl = getComputedStyle(button).direction === 'rtl'
  return (key === 'ArrowLeft') === rtl ? 1 : -1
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
  if (presentation === 'slides') return <BuilderDeck {...{ initial, label, fa }} options={props.deck ?? deckOptions({})}
    entries={tabs.map(tab => ({ title: tab.title, effect: tab.effect, className: panelClass(tab), body: panelBody(tab) }))} />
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
    if (!el || still() || !('IntersectionObserver' in window) || !Number.isFinite(value) || value === 0) {
      setShown(value)
      return
    }
    let frame = 0
    setShown(0)
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      watch.disconnect()
      const started = performance.now(), length = 1400
      const tick = (now: number) => {
        const t = Math.min(1, (now - started) / length), eased = 1 - Math.pow(1 - t, 3)
        setShown(t === 1 ? value : Math.round(value * eased))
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

// One timer per document, even when a deck keeps every panel mounted.
const clocks = new Map<(time: number) => void, number>()
let interval: number | undefined

function stopIdleClock() {
  if (clocks.size || interval === undefined) return
  window.clearInterval(interval)
  interval = undefined
}

function tickClocks() {
  const time = Date.now()
  for (const [update, deadline] of clocks) {
    update(time)
    if (time >= deadline) clocks.delete(update)
  }
  stopIdleClock()
}

export function BuilderCountdown({ until, done, locale, hide, title, children }: {
  until: string; done: string; locale: string; hide?: boolean; title?: string; children?: ReactNode
}) {
  const target = Date.parse(until)
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const time = Date.now()
    setNow(time)
    if (!(target > time)) return
    clocks.set(setNow, target)
    interval ??= window.setInterval(tickClocks, 1000)
    return () => {
      clocks.delete(setNow)
      stopIdleClock()
    }
  }, [target])
  // Use the stored text until hydration. The viewer may be in a different zone.
  const language = locale === 'fa' ? 'fa-IR' : 'en-US'
  const mounted = now !== null
  const label = useMemo(() => mounted ? new Date(target).toLocaleString(language) : until, [mounted, target, language, until])
  if (!Number.isFinite(target)) return null
  const left = now === null ? null : Math.max(0, Math.ceil((target - now) / 1000) * 1000)
  if (left === 0 && hide) return <span hidden data-countdown-expired />
  const heading = title && <h3>{title}</h3>
  if (left === 0) return <div className="br-countdown-wrap">
    {heading}
    {done && <p className="br-countdown-done" role="status">{done}</p>}
    {children}
  </div>
  return <div className="br-countdown-wrap">
    {heading}
    <RemainingTime left={left} label={label} language={language} />
  </div>
}

function RemainingTime({ left, label, language }: { left: number | null; label: string; language: string }) {
  let rest = left ?? 0
  return <div className="br-countdown" role="timer" aria-live="off" aria-label={label}>
    {PARTS.map(([size, fa, en]) => {
      const count = Math.floor(rest / size)
      rest -= count * size
      return <div key={en} className="br-countdown-part">
        <strong className="num">{left === null ? '–' : count.toLocaleString(language, { minimumIntegerDigits: 2 })}</strong>
        <span>{language === 'fa-IR' ? fa : en}</span>
      </div>
    })}
  </div>
}
