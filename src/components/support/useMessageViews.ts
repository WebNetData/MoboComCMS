'use client'

import { useEffect, useRef, type RefObject } from 'react'

/** A fetched thread or an Inbox read is not a view. Observe actual opposite-party bubbles. */
export function useMessageViews(root: RefObject<HTMLElement | null>, endpoint: string | null, messageIds: number[]) {
  const acknowledged = useRef(new Map<string, Set<number>>())
  const key = messageIds.join(',')
  useEffect(() => {
    if (!endpoint || !root.current || !key || typeof IntersectionObserver === 'undefined') return
    const accepted = acknowledged.current.get(endpoint) || new Set<number>()
    acknowledged.current.set(endpoint, accepted)
    const ids = new Set(key.split(',').map(Number)), visible = new Set<number>(), ready = new Set<number>()
    const targets = new Map<number, Element>(), intersections = new Map<number, DOMRectReadOnly>()
    const unobscured = (id: number) => {
      const area = intersections.get(id), target = targets.get(id)
      if (!area || !target || area.width <= 0 || area.height <= 0) return false
      const hit = document.elementFromPoint(area.x + area.width / 2, area.y + area.height / 2)
      return !!hit && target.contains(hit)
    }
    const timers = new Map<number, ReturnType<typeof setTimeout>>(), controller = new AbortController()
    let flushTimer: ReturnType<typeof setTimeout> | undefined, sending = false
    const focused = () => document.visibilityState === 'visible' && document.hasFocus()
    const flush = async () => {
      flushTimer = undefined
      if (!focused() || sending || controller.signal.aborted) return
      const batch = [...ready].filter(id => !accepted.has(id)).slice(0, 100)
      if (!batch.length) return
      sending = true
      try {
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messageIds: batch }), signal: controller.signal, cache: 'no-store' })
        if (response.ok && !controller.signal.aborted) for (const id of batch) { accepted.add(id); ready.delete(id) }
      } catch { /* Best effort; a receipt never blocks conversation or fulfillment. */ }
      finally {
        sending = false
        if (!controller.signal.aborted && ready.size) flushTimer = setTimeout(() => { void flush() }, 30_000)
      }
    }
    const schedule = (id: number) => {
      if (!focused() || !visible.has(id) || !unobscured(id) || timers.has(id) || accepted.has(id) || ready.has(id)) return
      timers.set(id, setTimeout(() => {
        timers.delete(id)
        if (!focused() || !visible.has(id) || !unobscured(id) || controller.signal.aborted) return
        ready.add(id)
        if (!flushTimer) flushTimer = setTimeout(() => { void flush() }, 100)
      }, 750))
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = Number((entry.target as HTMLElement).dataset.messageId)
        targets.set(id, entry.target); intersections.set(id, entry.intersectionRect)
        const shown = entry.isIntersecting && entry.intersectionRect.height >= Math.min(120, entry.boundingClientRect.height * .6)
        if (shown) { visible.add(id); schedule(id) }
        else { visible.delete(id); clearTimeout(timers.get(id)); timers.delete(id) }
      }
    }, { threshold: [0, .25, .5, .6, .75, 1] })
    for (const element of root.current.querySelectorAll<HTMLElement>('[data-message-id]')) if (ids.has(Number(element.dataset.messageId))) observer.observe(element)
    const focusChanged = () => {
      if (!focused()) { for (const timer of timers.values()) clearTimeout(timer); timers.clear() }
      else { for (const id of visible) schedule(id); if (ready.size && !sending && !flushTimer) void flush() }
    }
    // Occlusion can disappear without a scroll/intersection event (for example a dialog closes).
    const recheck = setInterval(() => { if (focused()) for (const id of visible) schedule(id) }, 1000)
    document.addEventListener('visibilitychange', focusChanged)
    window.addEventListener('focus', focusChanged); window.addEventListener('blur', focusChanged)
    return () => {
      controller.abort(); observer.disconnect(); clearTimeout(flushTimer); clearInterval(recheck)
      for (const timer of timers.values()) clearTimeout(timer)
      document.removeEventListener('visibilitychange', focusChanged)
      window.removeEventListener('focus', focusChanged); window.removeEventListener('blur', focusChanged)
    }
  }, [root, endpoint, key])
}
