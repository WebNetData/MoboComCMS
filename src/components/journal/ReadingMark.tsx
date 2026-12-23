'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import Icon from '@/components/site/Icon'

export type ReadingMarkIdentity = { postId: number; edition: 'fa' | 'en'; revision: string }

export default function ReadingMark({ fa, postId, edition, revision }: ReadingMarkIdentity & { fa: boolean }) {
  const { data, status } = useSession()
  if (status !== 'authenticated') return null
  const member = data?.user && 'id' in data.user ? String(data.user.id) : ''
  return <ReaderControl key={`${member}:${postId}:${edition}:${revision}`} fa={fa} revision={revision}
    endpoint={`/api/journal/posts/${postId}/reading-mark?edition=${edition}`} />
}

function readingMetrics() {
  const article = document.getElementById('article-body')
  const controls = document.getElementById('journal-reading-mark')
  if (!article || !controls) return null
  const offset = (Number.parseFloat(getComputedStyle(controls).insetBlockStart) || 0) + (controls.querySelector('summary')?.offsetHeight ?? 0)
  const bounds = article.getBoundingClientRect()
  return { top: bounds.top - offset, span: bounds.height - (window.innerHeight - offset) * 0.6 }
}

function ReaderControl({ fa, endpoint, revision }: { fa: boolean; endpoint: string; revision: string }) {
  const [position, setPosition] = useState<{ percent: number | null } | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const controls = useRef<HTMLDetailsElement>(null)
  const ready = position !== null
  const label = fa ? 'جای مطالعه' : 'Reading position'
  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (!controller.signal.aborted) setPosition({ percent: typeof data.percent === 'number' ? data.percent : null })
    }).catch(() => {})
    return () => controller.abort()
  }, [endpoint])

  useEffect(() => {
    if (!ready || window.location.hash !== '#journal-reading-mark' || !controls.current) return
    controls.current.open = true
    controls.current.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [ready])

  async function update(remove: boolean) {
    if (pending.current) return
    const metrics = readingMetrics()
    const progress = metrics && metrics.span > 0 ? Math.min(99, Math.round(-metrics.top * 100 / metrics.span)) : 0
    if (!remove && progress < 1) {
      setMessage(fa ? 'کمی از متن را بخوانید و سپس جای مطالعه را ذخیره کنید.' : 'Scroll into the article to save your place.')
      return
    }
    pending.current = true
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(endpoint, remove ? { method: 'DELETE' } : {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ percent: progress, revision }),
      })
      if (response.status === 409) {
        setMessage(fa ? 'مقاله تغییر کرده است. صفحه را تازه کنید.' : 'The article changed. Reload to save your place.')
        return
      }
      if (!response.ok) throw new Error('Reading mark unavailable')
      const data = await response.json()
      setPosition({ percent: data.percent })
      setMessage(remove ? (fa ? 'جای مطالعه پاک شد.' : 'Reading position cleared.') : (fa ? 'جای مطالعه برای حساب شما ذخیره شد.' : 'Reading position saved to your account.'))
    } catch {
      setMessage(fa ? 'ذخیرهٔ تغییر ممکن نشد. دوباره تلاش کنید.' : 'Could not save the change. Try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function jump() {
    const metrics = readingMetrics()
    if (position?.percent == null || !metrics) return
    window.scrollTo({ top: window.scrollY + metrics.top + metrics.span * position.percent / 100, behavior: 'instant' })
  }

  if (!position) return null
  return <details ref={controls} id="journal-reading-mark" className="jp-reading-mark no-print">
    <summary className="jp-rail-btn" aria-label={label} title={label}><Icon name="bookmark" size={18} /></summary>
    <div className="jp-reading-mark-panel">
      {position.percent !== null && <button type="button" className="btn btn-primary btn-sm" onClick={jump}>{fa ? 'ادامهٔ مطالعه' : 'Resume reading'}</button>}
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void update(false)}>
        {fa ? 'ذخیره همین جا' : 'Save my place'}
      </button>
      {position.percent !== null && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void update(true)}>
        {fa ? 'پاک کردن جای ذخیره‌شده' : 'Clear saved position'}
      </button>}
      <span role="status">{message}</span>
    </div>
  </details>
}
