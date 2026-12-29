'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLowData } from '@/components/site/LowDataProvider'
import type { VideoLayer } from '@/modules/site/domain/builder-backgrounds'

type Props = {
  layer: VideoLayer
  className: string
  style: CSSProperties
  locale: 'fa' | 'en'
}

/** No media URL on the server-rendered video. A still remains available even
 * when the browser declines autoplay or cannot decode the selected file. */
export default function SectionVideo({ layer, className, style, locale }: Props) {
  const { enabled, ready } = useLowData()
  const element = useRef<HTMLVideoElement>(null)
  const toggle = useRef<(() => void) | null>(null)
  const intent = useRef<'auto' | 'play' | 'pause'>('auto')
  const [state, setState] = useState<'still' | 'starting' | 'playing' | 'paused' | 'failed'>('still')
  const { src, poster, autoplay, device, loop, start = 0, end } = layer
  const posterOnPhone = device === 'all' && !!layer.stillOnPhone

  useEffect(() => {
    const video = element.current
    if (!video || !ready) return
    if (enabled && intent.current === 'play') intent.current = 'auto'
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const phone = matchMedia('(max-width: 767px)')
    const root = document.documentElement
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection
    let visible = false
    let generation = 0
    let requested = false
    let hasFrame = false
    function release() {
      if (!video?.hasAttribute('src')) return
      requested = false
      hasFrame = false
      generation++
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    function failed() {
      if (!video?.hasAttribute('src')) return
      intent.current = 'pause'
      release()
      setState('failed')
    }
    function sync() {
      if (!video) return
      const inRange = device === 'all' || (phone.matches ? device === 'phone' : device === 'wide')
      const reduce = motion.matches || enabled || connection?.saveData || root.hasAttribute('data-br-reduce')
      const manual = intent.current === 'play'
      if (!inRange || (posterOnPhone && phone.matches) || (reduce && !manual)) {
        release()
        setState('still')
        return
      }
      if (!visible || document.hidden || (!manual && (!autoplay || intent.current === 'pause'))) {
        if (!hasFrame && requested) {
          release()
          setState('still')
          return
        }
        generation++
        requested = false
        video.pause()
        return
      }
      if (requested || !video.paused) return
      requested = true
      if (!hasFrame) setState('starting')
      const attempt = ++generation
      video.muted = true
      if (!video.hasAttribute('src')) {
        video.src = src
        if (start) video.currentTime = start
      }
      void video.play().catch(error => {
        if (generation !== attempt) return
        if (error.name !== 'NotAllowedError') return failed()
        intent.current = 'pause'
        release()
        setState('still')
      })
    }
    function preference() {
      if (intent.current === 'play') intent.current = 'auto'
      sync()
    }
    function playing() {
      if (!video || video.paused) return
      hasFrame = true
      setState('playing')
    }
    function paused() {
      if (!video?.hasAttribute('src') || !video.paused) return
      requested = false
      setState(hasFrame ? 'paused' : 'still')
    }
    function metadata() {
      if (video && start >= video.duration) failed()
    }
    function ended() {
      if (!video?.hasAttribute('src')) return
      if (loop) {
        video.currentTime = start
        requested = false
        sync()
        return
      }
      intent.current = 'pause'
      release()
      setState('still')
    }
    function progress() {
      if (video && end !== undefined && video.currentTime >= end && !video.seeking && !video.paused) ended()
    }
    toggle.current = () => {
      if (video.paused && !requested) {
        intent.current = 'play'
        visible = true
      } else intent.current = 'pause'
      sync()
    }
    video.addEventListener('playing', playing)
    video.addEventListener('pause', paused)
    video.addEventListener('loadedmetadata', metadata)
    if (end !== undefined) video.addEventListener('timeupdate', progress)
    video.addEventListener('ended', ended)
    video.addEventListener('error', failed)
    document.addEventListener('visibilitychange', sync)
    motion.addEventListener('change', preference)
    connection?.addEventListener('change', preference)
    phone.addEventListener('change', sync)
    const reduced = new MutationObserver(preference)
    reduced.observe(root, { attributes: true, attributeFilter: ['data-br-reduce'] })
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1]
      if (!entry) return
      visible = entry.isIntersecting && entry.intersectionRatio > 0
      sync()
    }, { threshold: [0, 0.001] })
    observer?.observe(video)
    if (!observer) sync()
    return () => {
      toggle.current = null
      observer?.disconnect()
      reduced.disconnect()
      document.removeEventListener('visibilitychange', sync)
      motion.removeEventListener('change', preference)
      connection?.removeEventListener('change', preference)
      phone.removeEventListener('change', sync)
      video.removeEventListener('playing', playing)
      video.removeEventListener('pause', paused)
      video.removeEventListener('loadedmetadata', metadata)
      video.removeEventListener('timeupdate', progress)
      video.removeEventListener('ended', ended)
      video.removeEventListener('error', failed)
      release()
    }
  }, [autoplay, device, enabled, ready, src, loop, start, end, posterOnPhone])

  const playing = state === 'playing'
  const fa = locale === 'fa'
  const label = playing ? (fa ? 'توقف ویدیوی پس‌زمینه' : 'Pause background video')
    : state === 'starting' ? (fa ? 'لغو بارگذاری ویدیوی پس‌زمینه' : 'Cancel background video loading')
    : state === 'failed' ? (fa ? 'تلاش دوباره برای پخش ویدیوی پس‌زمینه' : 'Retry background video')
      : (fa ? 'پخش ویدیوی پس‌زمینه' : 'Play background video')
  return <>
    <div className={className + ' br-film'} style={style} aria-hidden="true">
      {poster && <img alt="" src={poster} loading="lazy" decoding="async" />}
      <video ref={element} muted playsInline loop={loop && !start && !end} preload="none" disablePictureInPicture
        disableRemotePlayback tabIndex={-1} data-frame={playing || state === 'paused' ? 'on' : 'off'} />
    </div>
    <button type="button" className={'br-film-toggle br-film-' + (posterOnPhone ? 'wide' : device)} disabled={!ready}
      onClick={() => toggle.current?.()} aria-label={label} title={label} data-playback={state}>
      <span aria-hidden="true">{playing ? 'Ⅱ' : state === 'starting' ? '×' : state === 'failed' ? '↻' : '▶'}</span>
    </button>
  </>
}
