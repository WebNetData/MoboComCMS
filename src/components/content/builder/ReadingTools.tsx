'use client'

import { useEffect, useRef, useState } from 'react'
import './interactive-design.css'

export function PageContents({ title, depth, fa }: { title: string; depth: number; fa: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const [headings, setHeadings] = useState<{ node: HTMLElement; text: string }[]>([])
  useEffect(() => {
    const nav = ref.current
    if (!nav) return
    const scope = nav.closest('main,article') || nav.closest('.br-doc') || document.body
    const collect = () => {
      const next = Array.from(scope.querySelectorAll<HTMLElement>('h2,h3,h4'))
        .filter(node => Number(node.tagName[1]) <= depth && !node.closest('nav,aside,dialog,[hidden],[aria-hidden=true]') && !!node.getClientRects().length)
        .map(node => ({ node, text: node.textContent?.trim() || '' })).filter(row => row.text).slice(0,100)
      setHeadings(old => old.length === next.length && old.every((row,i) => row.node === next[i].node && row.text === next[i].text) ? old : next)
    }
    let frame = 0
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(collect) }
    const observer = new MutationObserver(records => { if (records.some(record => !nav.contains(record.target))) schedule() })
    observer.observe(scope, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden'] })
    window.addEventListener('resize', schedule)
    schedule()
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('resize', schedule) }
  }, [depth])
  function jump(node: HTMLElement) {
    if (!node.hasAttribute('tabindex')) {
      node.tabIndex = -1
      node.addEventListener('blur', () => node.removeAttribute('tabindex'), { once: true })
    }
    node.focus({ preventScroll: true })
    node.scrollIntoView({ block: 'center' })
  }
  return <nav className="bri-toc" ref={ref} aria-label={title} dir={fa ? 'rtl' : 'ltr'}>
    <strong>{title}</strong>
    {headings.length > 0 && <ol>{headings.map(({ node, text }, i) => <li key={i} data-level={node.tagName}><button type="button" onClick={() => jump(node)}>{text}</button></li>)}</ol>}
  </nav>
}

export function ReadingProgress({ edge, fa }: { edge: string; fa: boolean }) {
  const bar = useRef<HTMLProgressElement>(null)
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const end = document.documentElement.scrollHeight - window.innerHeight
      if (bar.current) bar.current.value = end > 0 ? Math.max(0, Math.min(1, window.scrollY / end)) : 1
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    update()
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
    }
  }, [])
  return <progress className="bri-progress" data-edge={edge} aria-label={fa ? 'پیشرفت مطالعه' : 'Reading progress'} max={1} ref={bar} />
}

export function ReaderButton({ label, fa, share, preview }: { label: string; fa: boolean; share: boolean; preview: boolean }) {
  const [message, setMessage] = useState('')
  async function activate() {
    if (!share) {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
      return
    }
    if (preview) { setMessage(fa ? 'اشتراک‌گذاری پس از انتشار فعال است.' : 'Sharing is available after publishing.'); return }
    const url = new URL(location.pathname, location.origin).href
    try {
      if (navigator.share) await navigator.share({ title: document.title, url })
      else {
        await navigator.clipboard.writeText(url)
        setMessage(fa ? 'پیوند کپی شد.' : 'Link copied.')
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage(url)
    }
  }
  return <div className="bri-reader"><button type="button" className="btn btn-ghost" onClick={() => void activate()}>{label}</button>
    <span role="status" dir="auto">{message}</span></div>
}
