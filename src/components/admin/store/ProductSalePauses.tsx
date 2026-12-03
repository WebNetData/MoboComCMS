'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SalePause } from '@/modules/catalog/domain/sale-pauses'

type Snapshot = { supported: false } | {
  supported: true
  revision: string
  rules: SalePause[]
  variants: { id: number; name: string; active: boolean }[]
}

function localMinute(iso?: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function ProductSalePauses({ productId }: { productId: number }) {
  const endpoint = `/api/admin/store/products/${productId}/sale-pauses`
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [target, setTarget] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [until, setUntil] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null)
  const writing = useRef(false)
  const rule = snapshot?.supported ? snapshot.rules.find(row => row.variantId === target) : undefined

  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error('وضعیت فروش دریافت نشد')
        const result = await response.json() as Snapshot
        if (controller.signal.aborted) return
        setSnapshot(result)
        const whole = result.supported ? result.rules.find(row => row.variantId === null) : undefined
        setTarget(null)
        setNotice(whole?.notice || '')
        setUntil(localMinute(whole?.until))
      } catch {
        if (!controller.signal.aborted) setFeedback({ error: true, message: 'وضعیت فروش دریافت نشد. دوباره تلاش کنید.' })
      }
    }
    void read()
    return () => controller.abort()
  }, [endpoint, refresh])

  function choose(value: number | null) {
    setTarget(value)
    const current = snapshot?.supported ? snapshot.rules.find(row => row.variantId === value) : undefined
    setNotice(current?.notice || '')
    setUntil(localMinute(current?.until))
    setFeedback(null)
  }

  async function save(action: 'pause' | 'resume') {
    if (!snapshot?.supported || writing.current) return
    const end = until ? new Date(until) : null
    if (action === 'pause' && end && (!Number.isFinite(end.getTime()) || end.getTime() <= Date.now())) {
      setFeedback({ error: true, message: 'زمان پایان را در آینده انتخاب کنید.' })
      return
    }
    writing.current = true
    setBusy(true)
    setFeedback(null)
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, variantId: target, expected: snapshot.revision, ...(action === 'pause' ? { notice, until: end?.toISOString() ?? null } : {}) }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.supported) throw new Error(body?.error || 'تنظیم فروش ثبت نشد.')
      setSnapshot(body as Snapshot)
      if (action === 'resume') { setNotice(''); setUntil('') }
      setFeedback({ error: false, message: action === 'pause' ? 'توقف فروش ثبت شد.' : 'توقف فروش این گزینه برداشته شد.' })
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : 'ارتباط قطع شد. وضعیت ثبت‌شده را تازه کنید.' })
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  if (snapshot?.supported === false) return null
  const submit = (event: FormEvent) => { event.preventDefault(); void save('pause') }
  return <section className="sa-card" aria-labelledby="sa-sale-pause-title" id="sa-sale-pauses">
    <header className="sa-card-head"><h2 id="sa-sale-pause-title">توقف موقت فروش</h2></header>
    {!snapshot && !feedback && <p role="status">در حال دریافت وضعیت فروش…</p>}
    {snapshot?.supported && <form className="sa-grid" onSubmit={submit}>
      <label className="sa-field"><span>محدودهٔ توقف</span>
        <select className="select" value={target ?? ''} disabled={busy} onChange={event => choose(event.target.value ? Number(event.target.value) : null)}>
          <option value="">کل محصول</option>
          {snapshot.variants.map(row => <option key={row.id} value={row.id}>{row.name}{!row.active ? ' · طرح غیرفعال' : ''}{snapshot.rules.some(pause => pause.variantId === row.id) ? ' · توقف ثبت‌شده' : ''}</option>)}
          {snapshot.rules.filter(row => row.variantId !== null && !snapshot.variants.some(variant => variant.id === row.variantId)).map(row => <option key={row.variantId} value={row.variantId!}>طرح قدیمی #{row.variantId}</option>)}
        </select>
      </label>
      <label className="sa-field"><span>پیام قابل مشاهده برای خریدار</span>
        <textarea className="input" rows={2} maxLength={240} value={notice} onChange={event => setNotice(event.target.value)} disabled={busy} required />
      </label>
      <label className="sa-field"><span>پایان توقف (اختیاری)</span>
        <JalaliDateInput aria-label="پایان توقف" withTime value={until} onChange={setUntil} disabled={busy} />
        <small className="sa-sub">با خالی گذاشتن زمان، فروش تا برداشتن توقف بسته می‌ماند.</small>
      </label>
      <div className="sa-row">
        <button className="btn btn-primary" type="submit" disabled={busy || !notice.trim()}>ثبت توقف فروش</button>
        {rule && <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void save('resume')}>برداشتن توقف</button>}
      </div>
    </form>}
    {feedback && <div>
      <p role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>
      {feedback.error && <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => { setFeedback(null); setRefresh(value => value + 1) }}>تازه‌سازی وضعیت</button>}
    </div>}
  </section>
}
