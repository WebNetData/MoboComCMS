'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import './preview-compare.css'

type L = (en: string, fa: string) => string
type Side = 'saved' | 'draft' | 'history'
type FrameState = 'loading' | 'ready' | 'error'
type Size = { width: number; height: number }

const LOAD_TIMEOUT = 45_000
function allowedSource(value: string, side: Side) {
  if (!value.startsWith('/builder-preview/')) return 'about:blank'
  const url = new URL(value, 'https://preview.invalid')
  return url.origin === 'https://preview.invalid' && url.pathname.startsWith('/builder-preview/')
    && url.searchParams.get('compare') === side ? url.pathname + url.search : 'about:blank'
}

function useStageSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 1, height: 1 })
  useEffect(() => {
    const viewport = ref.current
    if (!viewport) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setSize({ width: Math.max(1, width), height: Math.max(1, height) })
    })
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}

function comparisonWindow(frame: HTMLIFrameElement | null, side: 'saved' | 'draft'): Window | null {
  if (!frame) return null
  try {
    const win = frame.contentWindow
    if (!win || win.location.origin !== window.location.origin) return null
    return win.document.querySelector(`[data-builder-comparison="${side}"]`) ? win : null
  } catch {
    return null
  }
}

/** Pointer shortcut to the named range above the viewport. Its hit area stays
 * inside the canvas even when one version covers the whole page. */
function Divider({ reveal, change }: { reveal: number; change: (value: number) => void }) {
  return <>
    <span className="bld-compare-divider" aria-hidden="true" style={{ left: `${reveal}%` }} />
    <span className="bld-compare-handle" aria-hidden="true" data-preview-compare-handle=""
      style={{ left: `clamp(22px, ${reveal}%, 100% - 22px)` }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        const bounds = event.currentTarget.parentElement?.getBoundingClientRect()
        if (bounds?.width) change(Math.round(Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * 100))
      }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round"><path d="M8 8l-4 4 4 4m8-8 4 4-4 4M12 5v14" /></svg>
    </span>
  </>
}

type StageProps = {
  savedSrc: string; draftSrc: string; historySrc?: string; draftLabel?: string; historyLabel?: string; width: number; L: L
  children?: ReactNode
}

function CompareAttempt({ savedSrc, draftSrc, historySrc, draftLabel, historyLabel, width, L, retry, children }: StageProps & { retry: () => void }) {
  const [reveal, setReveal] = useState(50)
  const [side, setSide] = useState<'draft' | 'history'>(historySrc ? 'history' : 'draft')
  const [frameStates, setFrameStates] = useState<Record<Side, FrameState>>({ saved: 'loading', draft: 'loading', history: historySrc ? 'loading' : 'ready' })
  const [expired, setExpired] = useState(false)
  const [travel, setTravel] = useState(0)
  const scroll = useRef<HTMLDivElement>(null)
  const saved = useRef<HTMLIFrameElement>(null)
  const draft = useRef<HTMLIFrameElement>(null)
  const history = useRef<HTMLIFrameElement>(null)
  const { ref: viewport, size } = useStageSize()
  const scale = Math.min(1, size.width / width)
  const height = Math.ceil(size.height / scale)
  const phase = expired || frameStates.saved === 'error' || frameStates.draft === 'error' || frameStates.history === 'error' ? 'error'
    : frameStates.saved === 'ready' && frameStates.draft === 'ready' && frameStates.history === 'ready' ? 'ready' : 'loading'
  const percent = (value: number) => value.toLocaleString(L('en-US', 'fa-IR'), { style: 'percent' })

  useEffect(() => {
    if (phase !== 'loading') return
    const timer = window.setTimeout(() => setExpired(true), LOAD_TIMEOUT)
    return () => window.clearTimeout(timer)
  }, [phase])

  const complete = (key: Side, frame: HTMLIFrameElement) => {
    try {
      if (frame.contentWindow?.location.href === 'about:blank') return
    } catch {
      // A redirect to another origin fails the same-origin check below.
    }
    const querySide = key === 'saved' ? 'saved' : 'draft'
    setFrameStates(current => ({ ...current, [key]: comparisonWindow(frame, querySide) ? 'ready' : 'error' }))
  }

  function sync(top: number) {
    if (phase !== 'ready') return
    const position = top / scale
    for (const win of [comparisonWindow(saved.current, 'saved'), comparisonWindow(draft.current, 'draft'), comparisonWindow(history.current, 'draft')]) {
      win?.scrollTo({ top: position, left: 0, behavior: 'instant' })
    }
  }

  useEffect(() => {
    if (phase !== 'ready') return
    const frames = [{ frame: saved.current, side: 'saved' }, { frame: draft.current, side: 'draft' }, { frame: history.current, side: 'draft' }] as const
    const update = () => {
      // Both previews use the same physical distance. The shorter page stops at its end.
      const max = Math.max(0, ...frames.map(({ frame, side }) => {
        const win = comparisonWindow(frame, side)
        return win ? (win.document.scrollingElement?.scrollHeight ?? win.innerHeight) - win.innerHeight : 0
      }))
      setTravel(Math.ceil(max * scale))
      const top = (scroll.current?.scrollTop ?? 0) / scale
      for (const { frame, side } of frames) {
        comparisonWindow(frame, side)?.scrollTo({ top, left: 0, behavior: 'instant' })
      }
    }
    const observer = new ResizeObserver(update)
    for (const { frame, side } of frames) {
      const win = comparisonWindow(frame, side)
      if (!win) continue
      observer.observe(win.document.documentElement)
      if (win.document.body) observer.observe(win.document.body)
    }
    update()
    return () => observer.disconnect()
  }, [height, phase, scale, width])

  const frameStyle: CSSProperties = {
    width, height, transform: `scale(${scale})`,
  }
  return <section className="bld-compare-stage" data-preview-compare-stage="" data-preview-compare-state={phase}
    data-preview-compare-width={width} aria-label={L('Compare page versions', 'مقایسهٔ نسخه‌های صفحه')}>
    <div className="bld-compare-tools" style={{ maxWidth: width }}>
      <div className="bld-compare-labels" dir="ltr">
        <button type="button" disabled={phase !== 'ready'} onClick={() => setReveal(100)} aria-pressed={reveal === 100}>
          {L('Saved', 'ذخیره‌شده')}
        </button>
        <button type="button" disabled={phase !== 'ready'} onClick={() => setReveal(50)} aria-pressed={reveal === 50}>
          {L('Split', 'مقایسه')}
        </button>
        <button type="button" disabled={phase !== 'ready'} onClick={() => { setSide('draft'); setReveal(0) }} aria-pressed={reveal === 0 && side === 'draft'}>
          {draftLabel ?? L('Draft', 'پیش‌نویس')}
        </button>
        {historySrc && <button type="button" disabled={phase !== 'ready'} onClick={() => { setSide('history'); setReveal(0) }} aria-pressed={reveal === 0 && side === 'history'}>
          {historyLabel ?? L('Earlier version', 'نسخهٔ قبلی')}
        </button>}
      </div>
      <label className="bld-compare-reveal">
        <span className="bld-compare-sr">{L('Amount of saved version shown', 'میزان نمایش نسخهٔ ذخیره‌شده')}</span>
        <input type="range" min={0} max={100} step={1} value={reveal} dir="ltr"
          data-preview-compare-reveal="" disabled={phase !== 'ready'} aria-valuetext={percent(reveal / 100)}
          onChange={event => setReveal(event.currentTarget.valueAsNumber)} />
      </label>
    </div>
    {phase === 'ready' && children}
    <div className="bld-compare-viewport" ref={viewport}>
      <div className="bld-compare-canvas" dir="ltr" style={{ width: width * scale }}>
        <div className="bld-compare-frame-layer" aria-hidden="true" inert>
          <iframe ref={saved} src={allowedSource(savedSrc, 'saved')} style={frameStyle} tabIndex={-1}
            title={L('Saved preview', 'پیش‌نمایش نسخهٔ ذخیره‌شده')} data-preview-compare-frame="saved"
            onLoad={event => complete('saved', event.currentTarget)} />
        </div>
        <div className="bld-compare-frame-layer" aria-hidden="true" inert style={{ clipPath: `inset(0 0 0 ${reveal}%)`, display: side === 'draft' ? undefined : 'none' }}>
          <iframe ref={draft} src={allowedSource(draftSrc, 'draft')} style={frameStyle} tabIndex={-1}
            title={draftLabel ? L(`Preview of ${draftLabel}`, `پیش‌نمایش ${draftLabel}`) : L('Draft preview', 'پیش‌نمایش پیش‌نویس')}
            data-preview-compare-frame="draft"
            onLoad={event => complete('draft', event.currentTarget)} />
        </div>
        {historySrc && <div className="bld-compare-frame-layer" aria-hidden="true" inert style={{ clipPath: `inset(0 0 0 ${reveal}%)`, display: side === 'history' ? undefined : 'none' }}>
          <iframe ref={history} src={allowedSource(historySrc, 'draft')} style={frameStyle} tabIndex={-1}
            title={historyLabel ? L(`Preview of ${historyLabel}`, `پیش‌نمایش ${historyLabel}`) : L('Earlier preview', 'پیش‌نمایش نسخهٔ قبلی')}
            data-preview-compare-frame="history" onLoad={event => complete('history', event.currentTarget)} />
        </div>}
        {phase === 'ready' && <>
          <Divider reveal={reveal} change={setReveal} />
          <div ref={scroll} className="bld-compare-scroll" tabIndex={0} role="region"
            aria-label={L('Scroll both previews', 'پیمایش هم‌زمان دو پیش‌نمایش')} data-preview-compare-scroll=""
            onScroll={event => sync(event.currentTarget.scrollTop)}>
            <div aria-hidden="true" style={{ height: size.height + travel }} />
          </div>
        </>}
      </div>
      {phase === 'loading' && <div className="bld-compare-message" role="status" data-preview-compare-status="">
        {L('Loading both previews…', 'در حال بارگیری دو پیش‌نمایش…')}
      </div>}
      {phase === 'error' && <div className="bld-compare-message" data-preview-compare-status="">
        <p role="alert">{L('The preview is unavailable or a version changed. Retry or reopen the editor.', 'پیش‌نمایش در دسترس نیست یا نسخه تغییر کرده است. دوباره تلاش کنید یا ویرایشگر را باز کنید.')}</p>
        <button type="button" className="btn btn-ghost" data-preview-compare-retry="" onClick={retry}>{L('Retry', 'تلاش دوباره')}</button>
      </div>}
      {phase === 'ready' && <span className="bld-compare-sr" role="status" data-preview-compare-status="">
        {L('Both previews are ready.', 'هر دو پیش‌نمایش آماده‌اند.')}
      </span>}
    </div>
  </section>
}

export default function PreviewCompareStage(props: StageProps) {
  const [attempt, setAttempt] = useState(0)
  return <CompareAttempt key={attempt} {...props} retry={() => setAttempt(value => value + 1)} />
}
