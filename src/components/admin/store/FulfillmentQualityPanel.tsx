'use client'

import { fa, faDate, Notice, useJson } from '@/app/admin/store/shared'
import { RATING_LABELS } from '@/components/engage/RatingMeter'
import styles from '@/components/store/FulfillmentQuality.module.css'
import type { FulfillmentQualityLine } from '@/modules/store/domain/fulfillment-quality'

export default function FulfillmentQualityPanel({ orderId }: { orderId: number }) {
  const { data, error, loading, reload } = useJson<{ lines: FulfillmentQualityLine[] }>(`/api/admin/store/orders/${orderId}/fulfillment-quality`)
  const lines = data?.lines ?? []
  if (!lines.length && !error) return null

  return <section className="sa-card sa-noprint" aria-labelledby="fulfillment-quality-admin-title" aria-busy={loading}>
    <header className="sa-card-head"><h2 id="fulfillment-quality-admin-title">ارزیابی کیفیت انجام سفارش</h2></header>
    {error && <>
      <Notice tone="error">{error}</Notice>
      <button className="btn btn-ghost" type="button" disabled={loading} onClick={() => void reload()}>تلاش دوباره</button>
    </>}
    {lines.length > 0 && <ul className={styles.lines}>
      {lines.map(line => <li className={styles.line} key={line.lineId}>
        <div className={styles.identity}>
          <h3><bdi>{line.name}</bdi></h3>
          {line.variantName && <small><bdi>{line.variantName}</bdi></small>}
          {line.accountLabel && <small><bdi>{line.accountLabel}</bdi></small>}
        </div>
        <p className={styles.saved}>
          {line.rating !== null && <strong>{fa(line.rating)} از ۵ · {RATING_LABELS[line.rating]}</strong>}
          {line.recordedAt && <time dateTime={line.recordedAt}>{faDate(line.recordedAt, true)}</time>}
        </p>
      </li>)}
    </ul>}
  </section>
}
