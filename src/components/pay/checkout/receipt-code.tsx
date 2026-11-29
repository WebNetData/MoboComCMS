'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { api, json } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'

export default function ReceiptCode({ id }: { id: string }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function issue() {
    setBusy(true); setError('')
    try { setCode((await api<{ code: string }>('/api/pay/checkout/' + id + '/receipt-verification', json('POST', {}))).code) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'دریافت کد انجام نشد') }
    finally { setBusy(false) }
  }
  return <div className={s.stack}>
    {code ? <><bdi dir="ltr">{code}</bdi><Link className={s.secondary} href={'/pay/receipt-verification?' + new URLSearchParams({ code })}>باز کردن رسید قابل استعلام</Link></> :
      <button type="button" className={s.secondary} disabled={busy} onClick={() => void issue()}>{busy ? 'در حال دریافت…' : 'دریافت کد استعلام رسید'}</button>}
    <ErrorNotice error={error} />
  </div>
}
