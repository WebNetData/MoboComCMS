'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { ThemeManifest } from '@/modules/site/config/types'
import styles from './ThemePreviewTab.module.css'

const viewports = {
  desktop: { width: 1440, height: 820 },
  mobile: { width: 390, height: 740 },
} as const

export default function ThemePreviewTab({ themes, selected, onSelect }: {
  themes: readonly ThemeManifest[]
  selected: string
  onSelect: (id: string) => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const [device, setDevice] = useState<keyof typeof viewports>('desktop')
  const [fit, setFit] = useState(true)
  const theme = themes.find(item => item.id === selected) ?? themes[0]
  useEffect(() => { title.current?.focus() }, [])

  return <section className={`card ${styles.panel}`} aria-labelledby={titleId}>
    <div className={styles.intro}>
      <h2 id={titleId} ref={title} tabIndex={-1}>پیش‌نمایش قالب سایت</h2>
      <p>صفحهٔ اصلی، هدر و فوتر را با محتوای منتشرشده ببینید. انتخاب اینجا فقط برای پیش‌نمایش است.</p>
    </div>
    {theme ? <>
      <div className={styles.controls}>
        <label className={styles.field}>
          <span>قالب پیش‌نمایش</span>
          <select className="select" value={theme.id} onChange={event => onSelect(event.currentTarget.value)}>
            {themes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className={styles.devices} role="group" aria-label="اندازهٔ نمایشگر">
          <button type="button" className="btn btn-ghost" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>دسکتاپ</button>
          <button type="button" className="btn btn-ghost" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>موبایل</button>
        </div>
        <label className={styles.field}>
          <span>بزرگ‌نمایی</span>
          <select className="select" value={fit ? 'fit' : 'actual'} onChange={event => setFit(event.currentTarget.value === 'fit')}>
            <option value="fit">متناسب با بوم</option>
            <option value="actual">اندازهٔ واقعی</option>
          </select>
        </label>
      </div>
      <ThemeCanvas key={theme.id} theme={theme} viewport={viewports[device]} fit={fit} />
    </> : <p className="muted">قالبی برای پیش‌نمایش در دسترس نیست.</p>}
  </section>
}

function ThemeCanvas({ theme, viewport, fit }: {
  theme: ThemeManifest
  viewport: (typeof viewports)[keyof typeof viewports]
  fit: boolean
}) {
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [available, setAvailable] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const target = stage.current
    if (!target) return
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width))
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (status !== 'loading') return
    const timer = setTimeout(() => setStatus('error'), 45_000)
    return () => clearTimeout(timer)
  }, [attempt, status])

  const scale = fit ? Math.min(1, (available || viewport.width) / viewport.width) : 1
  const src = '/?' + new URLSearchParams({ preview: 'studio', theme: theme.id })
  return <>
    <p className={styles.status} role="status">
      <bdi>{viewport.width} px</bdi>
      {status === 'loading' && ' · در حال بارگذاری پیش‌نمایش…'}
    </p>
    {status === 'error' && <div className="sa-row">
      <p role="alert">پیش‌نمایش این قالب در دسترس نیست.</p>
      <button type="button" className="btn btn-ghost" onClick={() => { setStatus('loading'); setAttempt(value => value + 1) }}>تلاش دوباره</button>
    </div>}
    <div ref={stage} className={styles.stage} dir="ltr">
      <div className={styles.canvas} style={{ width: viewport.width * scale, height: status === 'error' ? 0 : viewport.height * scale }}>
        <iframe key={attempt} ref={frame} className={styles.frame} src={src} title={`پیش‌نمایش قالب ${theme.name}`}
          sandbox="allow-same-origin" referrerPolicy="same-origin" tabIndex={status === 'ready' ? 0 : -1}
          style={{ width: viewport.width, height: viewport.height, transform: `scale(${scale})`, visibility: status === 'error' ? 'hidden' : undefined }}
          onLoad={() => setStatus(frame.current?.contentDocument?.documentElement.dataset.studioTheme === theme.id ? 'ready' : 'error')} />
      </div>
    </div>
  </>
}
