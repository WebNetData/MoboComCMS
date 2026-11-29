'use client'

import { useState } from 'react'
import type { PayCheckout } from '@/modules/billing/domain/pay'
import { date } from '../client'
import ReceiptCode from './receipt-code'
import s from '../Pay.module.css'

export default function CheckoutTracking({ data }: { data: PayCheckout }) {
  const [feedback, setFeedback] = useState('')
  const tracking = data.tracking
  if (!tracking) return null
  const identifier = tracking.reference || tracking.invoice || data.externalId
  return <section className={`${s.card} ${s.stack}`} aria-label="پیگیری پرداخت">
    <h2>پیگیری پرداخت</h2>
    <dl className={s.priceSummary}>
      {!tracking.invoice && !tracking.reference && <div><dt>شناسهٔ سفارش</dt><dd><bdi>{data.externalId}</bdi></dd></div>}
      {tracking.invoice && <div><dt>فاکتور</dt><dd><bdi>{tracking.invoice}</bdi></dd></div>}
      {tracking.reference && <div><dt>شمارهٔ پیگیری</dt><dd><bdi>{tracking.reference}</bdi></dd></div>}
      {tracking.paidAt && <div><dt>زمان تأیید پرداخت</dt><dd>{date(tracking.paidAt)}</dd></div>}
    </dl>
    <div className={s.actions}>
      <button type="button" className={s.secondary} onClick={() => {
        void navigator.clipboard.writeText(identifier).then(() => setFeedback('شناسه کپی شد')).catch(() => setFeedback('کپی خودکار در دسترس نیست'))
      }}>کپی شناسه برای پیگیری</button>
    </div>
    <p role="status">{feedback}</p>
    {data.status === 'PAID' && <ReceiptCode id={data.id} />}
  </section>
}
