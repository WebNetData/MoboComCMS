'use client'

import { useState } from 'react'
import CopyText from '@/components/software/CopyText'
import { jalaliDayLabel } from '@/shared/time/jalali'
import ParcelRedelivery, { type RedeliveryPatch } from './ParcelRedelivery'
import styles from './ShipmentPackages.module.css'

export type ShipmentPackageView = {
  id: number
  position: number
  version: number
  carrier: string
  carrierName: string
  trackingCode: string
  trackingUrl: string
  status: string
  statusLabel: string
  next: string[]
  shippedAt: Date | string | null
  deliveredAt: Date | string | null
  attempt?: { reason: string | null; retryDay: string | null; canFail: boolean }
  dispatch?: { estimatedReadyOn: string | null; items: { name: string; quantity: number }[] }
}
export type ShipmentPackagePatch = { trackingCode?: string; status?: string } | RedeliveryPatch

const STATUS_LABEL: Record<string, string> = {
  PICKED_UP: 'تحویل به حمل‌کننده', IN_TRANSIT: 'در مسیر', OUT_FOR_DELIVERY: 'در حال توزیع',
  DELIVERED: 'تحویل شد', RETURNED: 'مرجوع شد', CANCELLED: 'لغو شد',
}
const fa = (value: number) => value.toLocaleString('fa-IR')

export default function ShipmentPackages({ packages, onUpdate }: {
  packages: ShipmentPackageView[]
  onUpdate?: (parcelId: number, version: number, patch: ShipmentPackagePatch) => Promise<void>
}) {
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  if (!packages.length) return null
  async function save(item: ShipmentPackageView, patch: ShipmentPackagePatch) {
    if (!onUpdate || busy !== null) return false
    setBusy(item.id); setError('')
    try {
      await onUpdate(item.id, item.version, patch)
      if ('trackingCode' in patch) setDrafts((value) => { const next = { ...value }; delete next[item.id]; return next })
      return true
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'به‌روزرسانی بسته انجام نشد.'); return false }
    finally { setBusy(null) }
  }
  return <section className={styles.packages} aria-label="بسته‌های مرسوله">
    <h3>پیگیری بسته‌ها</h3>
    <ol className={styles.list}>
      {packages.slice().sort((a, b) => a.position - b.position).map((item) => <li className={styles.item} key={item.id}>
        <div className={styles.heading}><b>{item.dispatch ? item.dispatch.estimatedReadyOn ? 'بستهٔ پیش‌سفارش' : 'بستهٔ کالاهای آماده' : `بستهٔ ${fa(item.position)}`}</b><span className={styles.status}>{item.statusLabel || STATUS_LABEL[item.status] || item.status}</span></div>
        <dl className={styles.facts}>
          {!!item.dispatch?.items.length && <div><dt>کالاهای این بسته</dt><dd>{item.dispatch.items.map(line => `${line.name} × ${fa(line.quantity)}`).join('، ')}</dd></div>}
          {item.dispatch?.estimatedReadyOn && !item.shippedAt && <div><dt>برآورد آماده‌شدن</dt><dd>{jalaliDayLabel(item.dispatch.estimatedReadyOn)}</dd></div>}
          <div><dt>شرکت حمل</dt><dd>{item.carrierName}</dd></div>
          <div><dt>کد رهگیری</dt><dd dir="ltr">{item.trackingCode ? <><CopyText value={item.trackingCode} label="کد رهگیری" />{item.trackingUrl && <a href={item.trackingUrl} target="_blank" rel="noopener noreferrer">پیگیری در سایت حمل‌کننده ↗</a>}</> : 'هنوز ثبت نشده'}</dd></div>
          {item.attempt?.reason && <div><dt>آخرین تلاش ناموفق</dt><dd>{item.attempt.reason}</dd></div>}
          {item.attempt?.reason && item.status === 'OUT_FOR_DELIVERY' && <div><dt>مراجعهٔ دوباره</dt><dd>{item.attempt.retryDay ? jalaliDayLabel(item.attempt.retryDay) : 'زمان هنوز اعلام نشده'}</dd></div>}
        </dl>
        {onUpdate && <div className={styles.editor}>
          <label><span>کد رهگیری این بسته</span><input dir="ltr" value={drafts[item.id] ?? item.trackingCode} onChange={(event) => setDrafts((value) => ({ ...value, [item.id]: event.target.value }))} /></label>
          <button type="button" disabled={busy !== null || (drafts[item.id] ?? item.trackingCode).trim() === item.trackingCode} onClick={() => void save(item, { trackingCode: (drafts[item.id] ?? item.trackingCode).trim() })}>{busy === item.id ? 'در حال ثبت…' : 'ثبت کد'}</button>
          {item.next.length > 0 && <div className={styles.actions} aria-label={`تغییر وضعیت بستهٔ ${fa(item.position)}`}>
            {item.next.map((status) => <button type="button" key={status} disabled={busy !== null} onClick={() => void save(item, { status })}>{STATUS_LABEL[status] || status}</button>)}
          </div>}
          {item.status === 'OUT_FOR_DELIVERY' && item.attempt && <ParcelRedelivery
            canFail={item.attempt.canFail} canPlan={!!item.attempt.reason} disabled={busy !== null} save={patch => save(item, patch)} />}
        </div>}
      </li>)}
    </ol>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>
}
