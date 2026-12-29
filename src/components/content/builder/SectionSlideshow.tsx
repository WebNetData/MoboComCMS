'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLowData } from '@/components/site/LowDataProvider'
import type { SlideshowLayer } from '@/modules/site/domain/builder-backgrounds'

type Props = {
  layer: SlideshowLayer
  className: string
  style: CSSProperties
  locale: 'fa' | 'en'
}

function sequence(count: number, shuffle: boolean) {
  const order = Array.from({ length: count }, (_, i) => i)
  // Keep the chosen first image as the static poster and shuffle only the rest.
  if (shuffle) for (let i = count - 1; i > 1; i--) {
    const j = 1 + Math.floor(Math.random() * i)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

function useShowVisibility() {
  const root = useRef<HTMLDivElement>(null)
  const { enabled, ready } = useLowData()
  const [visible, setVisible] = useState(false)
  const [calm, setCalm] = useState(true)
  useEffect(() => {
    const host = root.current
    if (!host) return
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection
    const html = document.documentElement
    let intersecting = false
    function update() {
      setVisible(intersecting && !document.hidden)
      setCalm(query.matches || html.hasAttribute('data-br-reduce') || !!connection?.saveData)
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1]
      intersecting = !!entry?.isIntersecting && entry.intersectionRatio > 0
      update()
    }, { threshold: [0, 0.001] })
    observer?.observe(host)
    const motion = new MutationObserver(update)
    motion.observe(html, { attributes: true, attributeFilter: ['data-br-reduce'] })
    document.addEventListener('visibilitychange', update)
    query.addEventListener('change', update)
    connection?.addEventListener('change', update)
    return () => {
      observer?.disconnect()
      motion.disconnect()
      document.removeEventListener('visibilitychange', update)
      query.removeEventListener('change', update)
      connection?.removeEventListener('change', update)
    }
  }, [])
  return { root, visible, calm: calm || enabled || !ready }
}

export default function SectionSlideshow({ layer, className, style, locale }: Props) {
  const { slides, autoplay, shuffle, loop, seconds, duration, transition, zoom, device } = layer
  const count = slides.length
  const { root, visible, calm } = useShowVisibility()
  const [order] = useState(() => sequence(count, shuffle))
  const [current, setCurrent] = useState(0)
  const [previous, setPrevious] = useState<number | null>(null)
  const [pending, setPending] = useState<number | null>(null)
  const [paused, setPaused] = useState(!autoplay)
  const [broken, setBroken] = useState<Set<number>>(() => new Set())
  const manual = useRef(false)
  const fa = locale === 'fa'
  const valid = order.filter(i => !broken.has(i))
  const index = valid.indexOf(current)
  const last = !loop && index === valid.length - 1
  const canPlay = visible && !calm && (valid.length > 1 || (index < 0 && valid.length === 1))
  const playing = canPlay && !paused && !last
  const next = valid[(index + 1) % valid.length]
  const effect = calm || transition === 'cut' ? 0 : duration

  useEffect(() => {
    if (!playing || pending !== null) return
    const timer = window.setTimeout(() => {
      manual.current = false
      setPending(next)
    }, index < 0 ? 0 : seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [playing, seconds, index, next, pending])

  useEffect(() => {
    if (previous === null) return
    const timer = window.setTimeout(() => setPrevious(null), effect)
    return () => window.clearTimeout(timer)
  }, [previous, effect])

  function select(target: number) {
    if (target === previous) {
      setCurrent(target)
      setPrevious(null)
      setPending(null)
    } else setPending(target)
  }
  function move(step: number) {
    setPaused(true)
    manual.current = true
    select(valid[(index + step + valid.length) % valid.length])
  }
  function toggle() {
    if (last) {
      manual.current = true
      select(valid[0])
      setPaused(false)
    } else {
      setPending(null)
      setPaused(!paused)
    }
  }
  function loaded(i: number) {
    if (pending !== i) return
    if (manual.current || playing) {
      setPrevious(effect && !broken.has(current) ? current : null)
      setCurrent(i)
    }
    setPending(null)
  }
  function failed(i: number) {
    setBroken(list => new Set(list).add(i))
    if (pending === i) setPending(null)
    if (current === i) setPrevious(null)
  }
  const frames = [previous, current, pending].filter((i): i is number => i !== null && !broken.has(i))
  const label = playing ? (fa ? 'توقف اسلایدشوی پس‌زمینه' : 'Pause background slideshow')
    : (fa ? 'پخش اسلایدشوی پس‌زمینه' : 'Play background slideshow')
  return <>
    <div ref={root} className={className + ' br-show'} aria-hidden="true"
      data-effect={transition} data-zoom={calm ? 'none' : zoom} data-running={playing}
      style={{ ...style, '--br-show-time': effect + 'ms', '--br-show-zoom': seconds + 's' } as CSSProperties}>
      {[...new Set(frames)].map(i => {
        const item = slides[i]
        const point = item.x + '% ' + item.y + '%'
        return <div key={item.id} data-photo={i === current ? 'current' : i === pending ? 'pending' : 'previous'}
          data-changing={previous !== null && i === current}>
          <img alt="" draggable={false} src={item.src} loading="lazy" decoding="async"
            style={{ objectPosition: point, transformOrigin: point, objectFit: layer.fit ?? 'cover' }}
            onLoad={() => loaded(i)} onError={() => failed(i)} />
        </div>
      })}
    </div>
    {(valid.length > 1 || (index < 0 && valid.length > 0)) && <div className={'br-show-nav br-film-' + device} role="group"
      aria-label={fa ? 'اسلایدشوی پس‌زمینه' : 'Background slideshow'}>
      <button type="button" data-show-prev="" onClick={() => move(-1)} aria-label={fa ? 'عکس قبلی' : 'Previous photo'}>{fa ? '→' : '←'}</button>
      <span dir="ltr">{Math.max(0, index + 1)} / {valid.length}</span>
      <button type="button" data-show-next="" onClick={() => move(1)} aria-label={fa ? 'عکس بعدی' : 'Next photo'}>{fa ? '←' : '→'}</button>
      {!calm && <button type="button" data-show-toggle="" onClick={toggle} aria-label={label} title={label}>{playing ? 'Ⅱ' : '▶'}</button>}
    </div>}
  </>
}
