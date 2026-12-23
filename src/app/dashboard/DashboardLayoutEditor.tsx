'use client'

import { useRef, useState } from 'react'
import {
  dashboardZones, normalizeDashboardOrder, type DashboardLayout, type DashboardOrder,
  type DashboardVariant, type DashboardWidget, type DashboardZone,
} from '@/modules/account/domain/dashboard-layout'
import styles from './dashboard-layout.module.css'

const endpoint = '/api/my/dashboard-layout'
const titles: Record<DashboardWidget, string> = {
  activity: 'فعالیت اخیر', community: 'تازه‌های دنبال‌شده‌ها', favorites: 'علاقه‌مندی‌ها',
  games: 'کتابخانهٔ بازی', inbox: 'اعلان‌ها', metrics: 'شاخص‌های حساب', orders: 'سفارش‌های اخیر',
  panels: 'کارت‌های فعالیت و اعلان', prompts: 'پرامپت مستر', shortcuts: 'میانبرها',
}
const zoneTitles: Record<DashboardZone, string> = { main: 'بخش‌های داشبورد', cards: 'ترتیب کارت‌ها' }

type Draft = { order: DashboardOrder; revision: DashboardLayout['revision'] }

export default function DashboardLayoutEditor({ layout, variant, visible, onLayout }: {
  layout: DashboardLayout
  variant: DashboardVariant
  visible: Record<DashboardZone, readonly DashboardWidget[]>
  onLayout: (layout: DashboardLayout) => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const saving = useRef(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function close() {
    setDraft(null)
    setConflict(false)
    setError('')
    trigger.current?.focus()
  }

  function open() {
    setMessage('')
    setDraft({ order: layout.orders[variant], revision: layout.revision })
  }

  function move(zone: DashboardZone, id: DashboardWidget, distance: number) {
    if (busy) return
    setDraft(current => {
      if (!current) return current
      const all = [...current.order[zone]]
      const available = new Set(visible[zone])
      const shown = all.filter(widget => available.has(widget))
      const target = shown[shown.indexOf(id) + distance]
      if (!target) return current
      const from = all.indexOf(id)
      const to = all.indexOf(target)
      all[from] = target
      all[to] = id
      return { ...current, order: { ...current.order, [zone]: all } }
    })
  }

  async function submit(reload: boolean) {
    if (saving.current || !draft) return
    saving.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch(endpoint, reload ? { cache: 'no-store' } : {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: layout.memberId, variant, revision: draft.revision, order: draft.order }),
      })
      if (response.status === 409) {
        const data = await response.json()
        setConflict(data.code === 'LAYOUT_CHANGED')
        setError(data.code === 'LAYOUT_CHANGED'
          ? 'چیدمان حساب تغییر کرده است. چیدمان فعلی را بارگیری کنید.'
          : 'حساب تغییر کرده است. صفحه را دوباره باز کنید.')
        return
      }
      if (response.status === 429) {
        setError('کمی صبر کنید و دوباره تلاش کنید.')
        return
      }
      if (!response.ok) throw new Error('Dashboard layout unavailable')
      const next: DashboardLayout = await response.json()
      if (next.memberId !== layout.memberId) {
        setError('حساب تغییر کرده است. صفحه را دوباره باز کنید.')
        return
      }
      onLayout(next)
      if (reload) {
        setDraft({ order: next.orders[variant], revision: next.revision })
        setConflict(false)
        setMessage('چیدمان فعلی بارگیری شد.')
      } else {
        close()
        setMessage('چیدمان ذخیره شد.')
      }
    } catch {
      setError(reload ? 'بارگیری چیدمان ممکن نشد.' : 'چیدمان ذخیره نشد. دوباره تلاش کنید.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return <div className={styles.editor}>
    <div className={styles.toolbar}>
      <button ref={trigger} type="button" className="btn btn-ghost btn-sm" aria-expanded={draft !== null}
        aria-disabled={busy} onClick={() => { if (!busy) (draft ? close : open)() }}>چیدمان داشبورد</button>
      <span role="status">{busy ? 'در حال ارتباط…' : message}</span>
    </div>
    {draft && <section className={styles.panel} aria-label="ویرایش چیدمان داشبورد">
      {dashboardZones.map(zone => {
        const shown = draft.order[zone].filter(widget => visible[zone].includes(widget))
        if (shown.length < 2) return null
        return <div key={zone}>
          <h2 className={styles.heading}>{zoneTitles[zone]}</h2>
          <ol className={styles.items}>{shown.map((id, index) => <li className={styles.item} key={id}>
            <span>{titles[id]}</span>
            <div className={styles.actions}>
              <button type="button" className="btn btn-ghost btn-sm" aria-disabled={busy || index === 0}
                aria-label={`انتقال ${titles[id]} به بالا`} onClick={() => move(zone, id, -1)}>بالا</button>
              <button type="button" className="btn btn-ghost btn-sm" aria-disabled={busy || index === shown.length - 1}
                aria-label={`انتقال ${titles[id]} به پایین`} onClick={() => move(zone, id, 1)}>پایین</button>
            </div>
          </li>)}</ol>
        </div>
      })}
      {error && <p role="alert" className="error-text">{error}</p>}
      <div className={styles.actions}>
        <button type="button" className="btn btn-primary btn-sm" aria-disabled={busy}
          onClick={() => void submit(conflict)}>{conflict ? 'بارگیری چیدمان فعلی' : 'ذخیرهٔ چیدمان'}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => {
          setDraft({ ...draft, order: normalizeDashboardOrder(variant, null)! })
          setMessage('ترتیب پیش‌فرض برای ذخیره آماده است.')
        }}>ترتیب پیش‌فرض</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={close}>انصراف</button>
      </div>
    </section>}
  </div>
}
