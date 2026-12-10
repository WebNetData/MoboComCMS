'use client'

import Link from '@/components/AppLink'
import { useRouter, useSearchParams } from '@/platform/routing/navigation'
import { Suspense, useEffect, useState } from 'react'
import { Money, Notice, Pager, StoreShell, fa, faDate, useJson } from '../shared'

type Tracking = { trackingCode: string; trackingUrl: string }
type Row = Tracking & { id: number; orderId: number; waybill: string; carrierName: string; status: string; statusLabel: string; weightGrams: number; fee: number; cost: number; currency: string; receiver: Record<string, string>; createdAt: string; packages: (Tracking & { position: number })[] }
type List = { page: number; pages: number; total: number; counts: Record<string, number>; carriers: { id: string; name: string }[]; rows: Row[] }

const TABS: [string, string][] = [['open', 'در جریان'], ['READY', 'آمادهٔ تحویل به مرسوله‌رسان'], ['IN_TRANSIT', 'در مسیر'], ['DELIVERED', 'تحویل‌شده'], ['RETURNED', 'برگشتی'], ['', 'همه']]
const TONE: Record<string, string> = { READY: 'is-warn', PICKED_UP: 'is-info', IN_TRANSIT: 'is-info', OUT_FOR_DELIVERY: 'is-info', DELIVERED: 'is-ok', RETURNED: 'is-bad', CANCELLED: '' }

function tabCount(counts: List['counts'], key: string) {
  const inMotion = (counts.PICKED_UP || 0) + (counts.IN_TRANSIT || 0) + (counts.OUT_FOR_DELIVERY || 0)
  if (key === 'open') return inMotion + (counts.READY || 0)
  if (key === 'IN_TRANSIT') return inMotion
  if (key) return counts[key] || 0
  return Object.values(counts).reduce((sum, value) => sum + value, 0)
}

function TrackingCode({ trackingCode, trackingUrl }: Tracking) {
  if (!trackingCode) return <span>ثبت نشده</span>
  if (!trackingUrl) return <bdi>{trackingCode}</bdi>
  return <a className="sa-link" href={trackingUrl} dir="ltr" target="_blank" rel="noreferrer">{trackingCode}</a>
}

function Shipments() {
  const router = useRouter()
  const params = useSearchParams()
  const status = params.get('status') ?? 'open'
  const carrier = params.get('carrier') || ''
  const q = params.get('q') || ''
  const tracking = params.get('tracking') || ''
  const days = params.get('days') || ''
  const sort = params.get('sort') || ''
  const page = Number(params.get('page')) || 1
  const [search, setSearch] = useState(q)
  const [selection, setSelection] = useState<{ key: string; ids: number[] }>({ key: '', ids: [] })
  useEffect(() => setSearch(q), [q])
  const filters = { status, carrier, q, tracking, days, sort }
  const { data, error, loading } = useJson<List>(`/api/admin/shipping/shipments?${new URLSearchParams({ ...filters, desk: '1', page: String(page) })}`)
  const selectionKey = params.toString()
  const all = data?.rows.map(row => row.id) || []
  const available = new Set(all)
  const selected = new Set(loading || error || selection.key !== selectionKey ? [] : selection.ids.filter(id => available.has(id)))
  const selectRows = (ids: number[]) => setSelection({ key: selectionKey, ids })
  const go = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams(filters)
    for (const [key, value] of Object.entries(patch)) next.set(key, String(value))
    if (!('page' in patch)) next.delete('page')
    selectRows([])
    router.push(`/admin/store/shipments?${next}`)
  }

  return <StoreShell title="مرسوله‌ها و بارنامه‌ها" actions={<>
    <Link href="/admin/shipping-carriers" className="btn btn-ghost">شرکت‌های حمل و تعرفه‌ها</Link>
    <a href={selected.size ? `/admin/store/shipments/labels?ids=${[...selected].join(',')}` : undefined} target="_blank" rel="noreferrer" className={`btn btn-primary${selected.size ? '' : ' is-disabled'}`} aria-disabled={!selected.size}>چاپ برچسب ({fa(selected.size)})</a>
  </>}>
    <nav className="sa-subtabs" aria-label="وضعیت مرسوله">{TABS.map(([key, label]) => {
      const count = tabCount(data?.counts ?? {}, key)
      return <button key={key || 'all'} type="button" className={key === status ? 'is-active' : ''} aria-pressed={key === status} onClick={() => go({ status: key })}>{label}{count ? <span className="num">{fa(count)}</span> : null}</button>
    })}</nav>
    <form className="sa-toolbar" role="search" aria-label="فیلترهای مرسوله" onSubmit={(event) => { event.preventDefault(); go({ q: search.trim() }) }}>
      <input className="input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="شمارهٔ بارنامه، کد رهگیری یا شمارهٔ سفارش" aria-label="جست‌وجوی مرسوله" />
      <select className="select" value={carrier} onChange={(event) => go({ carrier: event.target.value })} aria-label="شرکت حمل"><option value="">همهٔ شرکت‌ها</option>{data?.carriers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <button className="btn btn-primary" type="submit">جست‌وجو</button>
      <label className="sa-field"><span>کد رهگیری</span><select className="select" value={tracking} onChange={(event) => go({ tracking: event.target.value })}><option value="">همه</option><option value="missing">ثبت نشده</option><option value="recorded">ثبت شده</option></select></label>
      <label className="sa-field"><span>زمان ثبت مرسوله</span><select className="select" value={days} onChange={(event) => go({ days: event.target.value })}><option value="">همهٔ زمان‌ها</option><option value="1">۲۴ ساعت اخیر</option><option value="7">۷ روز اخیر</option><option value="30">۳۰ روز اخیر</option></select></label>
      <label className="sa-field"><span>ترتیب مرسوله‌ها</span><select className="select" value={sort} onChange={(event) => go({ sort: event.target.value })}><option value="">جدیدترین</option><option value="oldest">قدیمی‌ترین</option></select></label>
    </form>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="sa-card sa-table-wrap" aria-busy={loading}>
      <table className="data sa-table">
        <thead><tr><th><input type="checkbox" aria-label="انتخاب همه" disabled={loading || !!error} checked={!!all.length && selected.size === all.length} onChange={(event) => selectRows(event.target.checked ? all : [])} /></th><th>بارنامه</th><th>گیرنده</th><th>شرکت حمل</th><th>کد رهگیری</th><th>وضعیت</th><th>هزینه</th></tr></thead>
        <tbody>
          {data?.rows.map((row) => <tr key={row.id}>
            <td><input type="checkbox" aria-label={`انتخاب ${row.waybill}`} disabled={loading || !!error} checked={selected.has(row.id)} onChange={(event) => {
              if (event.target.checked) selected.add(row.id)
              else selected.delete(row.id)
              selectRows([...selected])
            }} /></td>
            <td><Link href={`/admin/store/orders/${row.orderId}`} className="sa-link num" dir="ltr">{row.waybill}</Link><small className="sa-sub">سفارش {fa(row.orderId)} · {faDate(row.createdAt, true)}</small></td>
            <td><b>{row.receiver.name || '—'}</b><small className="sa-sub">{[row.receiver.province, row.receiver.city].filter(Boolean).join('، ')}</small></td>
            <td>{row.carrierName}<small className="sa-sub num">{fa(row.weightGrams)} گرم</small></td>
            <td>{row.packages.length > 1
              ? row.packages.map(parcel => <div key={parcel.position}>بستهٔ {fa(parcel.position)} · <TrackingCode {...parcel} /></div>)
              : <TrackingCode {...(row.packages[0] ?? row)} />}</td>
            <td><span className={`sa-state ${TONE[row.status] || ''}`}>{row.statusLabel}</span></td>
            <td><Money value={row.fee} currency={row.currency} />{row.cost > 0 && <small className="sa-sub">هزینهٔ واقعی: <Money value={row.cost} currency={row.currency} /></small>}</td>
          </tr>)}
          {data && !data.rows.length && <tr><td colSpan={7} className="sa-empty">مرسوله‌ای در این بخش نیست. بارنامه از صفحهٔ هر سفارش صادر می‌شود.</td></tr>}
        </tbody>
      </table>
    </div>
    {data && <Pager page={data.page} pages={data.pages} onPage={(next) => go({ page: next })} />}
  </StoreShell>
}

export default function ShipmentsPage() {
  return <Suspense fallback={null}><Shipments /></Suspense>
}
