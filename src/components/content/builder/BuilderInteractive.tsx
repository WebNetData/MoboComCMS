'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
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
