'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { AdminPayCustomerHistory } from '@/modules/billing/domain/pay'
import { api, date, json, labels, money } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'

export default function CustomerHistory({ id }: { id: string }) {
  const [data, setData] = useState<AdminPayCustomerHistory>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setBusy(true); setError('')
    try { setData(await api<AdminPayCustomerHistory>('/api/admin/mobocom-pay/payment-customer-history', json('POST', { id }))) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'تاریخچه دریافت نشد.') }
    finally { setBusy(false) }
  }

  return <section className={s.stack} aria-label="پرداخت‌های قبلی همین پذیرنده" aria-busy={busy}>
    <div><button type="button" className={s.secondary} disabled={busy} onClick={() => void load()}>
      {busy ? 'در حال دریافت…' : data ? 'بازخوانی تاریخچهٔ پرداخت‌کننده' : 'نمایش پرداخت‌های قبلی این پذیرنده'}
    </button></div>
    <ErrorNotice error={error} />
    {data && <>
      {!data.items.length && <p className={s.muted}>پرداخت قبلی با همین اطلاعات در این پذیرنده پیدا نشد.</p>}
      {data.limited && <p className={s.muted}>نتایج به آخرین پرداخت‌های قابل جست‌وجو محدود شده‌اند.</p>}
      <ul className={s.stack}>{data.items.map(item => <li key={item.id}>
        <Link href={'/admin/mobocom-pay/payments?payment=' + encodeURIComponent(item.id)}><bdi>{item.order}</bdi></Link>
        {' · '}{money(item.amountRial)} · {labels[item.status] || item.status} · {date(item.createdAt)}
        <p className={s.muted}>{[item.phoneMatch && 'موبایل تأییدشده', item.telegramMatch && 'شناسهٔ ربات'].filter(Boolean).join(' و ')}</p>
      </li>)}</ul>
    </>}
  </section>
}
