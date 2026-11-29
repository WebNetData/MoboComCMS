'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { api, json } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'

export default function CustomerAccount({ id }: { id: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'linked'>('idle')
  const [error, setError] = useState('')
  async function save() {
    setError('')
    setState('busy')
    try {
      await api('/api/pay/checkout/' + id + '/account', json('POST', {}))
      setState('linked')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'اتصال به حساب انجام نشد')
      setState('idle')
    }
  }
  return <section className={`${s.card} ${s.stack}`} aria-label="فاکتورهای من">
    <h2>فاکتورهای من</h2>
    {state === 'linked' ? <><p role="status">این پرداخت به حساب شما اضافه شد.</p><Link href="/dashboard/invoices" className={s.secondary}>دیدن فاکتورهای من</Link></> :
      <><p className={s.muted}>برای دیدن این سفارش در فاکتورهای من، آن را به حسابی با همین شمارهٔ تأییدشده اضافه کنید.</p>
      <div className={s.actions}>
        <button type="button" className={s.secondary} disabled={state === 'busy'} onClick={() => void save()}>{state === 'busy' ? 'در حال اتصال…' : 'افزودن به فاکتورهای من'}</button>
        <Link className={s.secondary} href={'/login?next=' + encodeURIComponent('/pay/' + id)}>ورود یا ساخت حساب با موبایل</Link>
      </div><ErrorNotice error={error} /></>}
  </section>
}
