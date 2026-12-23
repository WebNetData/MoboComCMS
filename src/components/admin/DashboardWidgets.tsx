'use client'

import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { adminWidgetMemberId, adminWidgetOrder, adminWidgetTitles as titles, defaultAdminWidgetOrder as defaultOrder, type AdminWidgetId, type AdminWidgetLayout } from '@/modules/account/domain/admin-widget-layout'

type WidgetId = AdminWidgetId
type Widgets = Partial<Record<WidgetId, ReactNode>>
type Props = { fa: boolean; widgets: Widgets }
const endpoint = '/api/admin/dashboard-layout'

function readLocalOrder(storageKey: string) {
  try { return adminWidgetOrder(JSON.parse(localStorage.getItem(storageKey) ?? 'null')) }
  catch { return null }
}

async function fetchLayout(memberId: number, signal: AbortSignal): Promise<AdminWidgetLayout> {
  const response = await fetch(endpoint, { cache: 'no-store', signal })
  if (!response.ok) throw Error('layout unavailable')
  const data = await response.json()
  if (data.memberId !== memberId) throw Error('account changed')
  return { order: data.order, revision: data.revision }
}

export default function DashboardWidgets(props: Props) {
  const { data } = useSession()
  const memberId = adminWidgetMemberId(data?.user)
  return <WidgetLayout key={memberId ?? 'guest'} memberId={memberId} {...props} />
}

function WidgetLayout({ fa, widgets, memberId }: Props & { memberId: number | null }) {
  const storageKey = `mobocom.admin.widgets.v1:${memberId}`
  const [order, setOrder] = useState(defaultOrder)
  const [saved, setSaved] = useState<AdminWidgetLayout | null>(null)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [status, setStatus] = useState('')
  const L = (persian: string, english: string) => fa ? persian : english
  const visible = order.filter(id => widgets[id] != null)
  const dirty = saved && order.some((id, index) => id !== saved.order[index])

  useEffect(() => {
    if (!memberId) return
    const controller = new AbortController()
    void fetchLayout(memberId, controller.signal).then(data => {
      if (controller.signal.aborted) return
      setSaved(data)
      const local = data.revision === null ? readLocalOrder(storageKey) : null
      setOrder(local ?? data.order)
      setStatus(local
        ? (fa ? 'چیدمان قبلی این مرورگر آمادهٔ ذخیره در حساب است.' : 'This browser’s previous layout is ready to save to your account.')
        : '')
    }).catch(() => {
      if (!controller.signal.aborted) {
        setOrder(readLocalOrder(storageKey) ?? defaultOrder)
        setStatus(fa ? 'چیدمان حساب بارگذاری نشد.' : 'Could not load the account layout.')
      }
    })
    return () => controller.abort()
  }, [memberId, storageKey, reload, fa])

  async function save() {
    if (!saved || !dirty || busy) return
    setBusy(true)
    try {
      const response = await fetch(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, order, revision: saved.revision }),
      })
      if (response.status === 409) {
        setSaved(null)
        setStatus(L('چیدمان یا حساب تغییر کرده است. چیدمان حساب را دوباره بخوانید.', 'The layout or account changed. Reload the account layout.'))
        return
      }
      if (!response.ok) throw Error('save failed')
      const data = await response.json()
      if (data.memberId !== memberId) throw Error('account changed')
      setSaved({ order: data.order, revision: data.revision })
      setOrder(data.order)
      try { localStorage.removeItem(storageKey) } catch { /* The account layout already took precedence. */ }
      setStatus(L('چیدمان در حساب ذخیره شد.', 'Layout saved to your account.'))
    } catch {
      setStatus(L('چیدمان ذخیره نشد. دوباره تلاش کنید.', 'Could not save the layout. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  function move(id: WidgetId, offset: number) {
    if (busy || !saved) return
    const neighbor = visible[visible.indexOf(id) + offset]
    if (!neighbor) return

    const next = [...order]
    const from = order.indexOf(id)
    const to = order.indexOf(neighbor)
    next[from] = neighbor
    next[to] = id
    setOrder(next)
    setStatus(fa ? `جای «${titles[id].fa}» تغییر کرد.` : `${titles[id].en} moved.`)
  }

  return <>
    {memberId && visible.length > 1 && <details className="ao-widget-layout">
      <summary>{fa ? 'چیدمان داشبورد' : 'Dashboard layout'}</summary>
      <ol>
        {visible.map((id, index) => {
          const title = fa ? titles[id].fa : titles[id].en
          return <li key={id}>
            <span>{title}</span>
            <div className="ao-widget-actions">
              <button type="button" className="btn btn-ghost btn-sm" aria-disabled={busy || !saved || index === 0} aria-label={fa ? `بالا بردن ${title}` : `Move ${title} up`} onClick={() => move(id, -1)}>{fa ? 'بالا' : 'Up'}</button>
              <button type="button" className="btn btn-ghost btn-sm" aria-disabled={busy || !saved || index === visible.length - 1} aria-label={fa ? `پایین بردن ${title}` : `Move ${title} down`} onClick={() => move(id, 1)}>{fa ? 'پایین' : 'Down'}</button>
            </div>
          </li>
        })}
      </ol>
      <div className="ao-widget-actions">
        {saved ? <>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || !dirty} onClick={() => void save()}>{L('ذخیره در حساب', 'Save to account')}</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setOrder(defaultOrder); setStatus(L('ترتیب پیش‌فرض آمادهٔ ذخیره است.', 'Default layout is ready to save.')) }}>{L('چیدمان پیش‌فرض', 'Restore default layout')}</button>
        </> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReload(value => value + 1)}>{L('بازخوانی چیدمان حساب', 'Reload account layout')}</button>}
      </div>
      <span className="muted" role="status">{status}</span>
    </details>}
    {visible.map(id => <Fragment key={id}>{widgets[id]}</Fragment>)}
  </>
}
