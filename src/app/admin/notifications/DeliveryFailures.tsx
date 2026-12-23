import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Notice, Pager, fa, faDate, useJson } from '../store/shared'

export const DELIVERY_CHANNEL_LABELS: Record<string, string> = { sms: 'پیامک', email: 'ایمیل', push: 'اعلان مرورگر' }
type List = {
  page: number; pages: number; total: number
  failures: { id: number; channel: string; retrying: boolean; attempts: number; error: string; createdAt: string }[]
}

export default function DeliveryFailures() {
  const params = useSearchParams()
  const days = params.get('days')
  const state = params.get('state')
  const initialDays = days === '1' || days === '3' ? days : '7'
  const initialState = state === 'FAILED' || state === 'RETRY' ? state : ''
  return <DeliveryFailureReport key={initialDays + initialState} initialDays={initialDays} initialState={initialState} />
}

function DeliveryFailureReport({ initialDays, initialState }: { initialDays: string; initialState: string }) {
  const [filters, setFilters] = useState({ days: initialDays, channel: '', state: initialState, page: '1' })
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (window.location.hash === '#notification-failures') heading.current?.focus()
  }, [])
  const { data, error, loading, reload } = useJson<List>(`/api/admin/notifications?${new URLSearchParams({ view: 'failures', ...filters })}`)
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  return <section id="notification-failures" className="sa-card" aria-labelledby="delivery-failures-title">
    <header className="sa-card-head"><h2 id="delivery-failures-title" ref={heading} tabIndex={-1}>خطاهای تحویل اعلان</h2></header>
    <div className="sa-toolbar" role="group" aria-label="فیلترهای خطای تحویل">
      <label className="sa-field"><span>بازهٔ گزارش</span><select className="select" value={filters.days} onChange={(event) => filter({ days: event.target.value })}><option value="1">۲۴ ساعت اخیر</option><option value="3">۳ روز اخیر</option><option value="7">۷ روز اخیر</option></select></label>
      <label className="sa-field"><span>کانال اعلان</span><select className="select" value={filters.channel} onChange={(event) => filter({ channel: event.target.value })}><option value="">همه</option>{Object.entries(DELIVERY_CHANNEL_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="sa-field"><span>وضعیت تحویل</span><select className="select" value={filters.state} onChange={(event) => filter({ state: event.target.value })}><option value="">همه</option><option value="RETRY">در صف تلاش مجدد</option><option value="FAILED">ناموفق نهایی</option></select></label>
      <button type="button" className="btn btn-primary" onClick={() => void reload()} disabled={loading}>تازه‌سازی گزارش</button>
      {data && !error && <small className="sa-sub" role="status">{fa(data.total)} مورد</small>}
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {loading && !data && <p className="sa-sub" role="status">در حال دریافت خطاها…</p>}
    {data && !error && <div aria-busy={loading}>
      {data.failures.length ? <ul className="sa-rows">{data.failures.map((row) =>
        <li key={row.id}><span className="sa-grow"><b>{DELIVERY_CHANNEL_LABELS[row.channel] || 'کانال نامشخص'}</b><small dir="auto">{row.error || '—'}</small></span><small className="sa-sub">{row.retrying ? `تلاش ${fa(row.attempts)}؛ دوباره امتحان می‌شود` : 'ناموفق نهایی'} · {faDate(row.createdAt, true)}</small></li>
      )}</ul> : <p className="sa-sub">خطایی با این فیلترها پیدا نشد.</p>}
      <Pager page={data.page} pages={data.pages} onPage={(page) => filter({ page: String(page) })} />
    </div>}
  </section>
}
