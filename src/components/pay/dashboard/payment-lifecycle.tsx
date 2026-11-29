'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { PayPaymentView } from '@/modules/billing/domain/pay'
import { api, json } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'

export default function PaymentLifecycle({ row, onChanged }: { row: PayPaymentView; onChanged: () => void }) {
  const [confirmation, setConfirmation] = useState<'cancel' | 'replace'>()
  const [replacement, setReplacement] = useState<PayPaymentView>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  if (!row.canCancel && !row.canReplace && !replacement && !message) return null

  async function apply() {
    if (!confirmation) return
    setBusy(true); setError('')
    try {
      const next = await api<PayPaymentView>('/api/pay/payments/' + row.id, json('PATCH', { action: confirmation }))
      if (confirmation === 'replace') setReplacement(next)
      else setMessage('پرداخت لغو شد.')
      setConfirmation(undefined)
      onChanged()
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'درخواست انجام نشد') }
    finally { setBusy(false) }
  }

  return <section className={s.stack} aria-label="مدیریت لینک پرداخت">
    <h4>لغو یا جایگزینی لینک</h4>
    {!confirmation && !replacement && <div className={s.actions}>
      {row.canCancel && <button type="button" className={s.secondary} onClick={() => setConfirmation('cancel')}>لغو لینک</button>}
      {row.canReplace && <button type="button" className={s.secondary} onClick={() => setConfirmation('replace')}>ساخت لینک جایگزین</button>}
    </div>}
    {confirmation && <div className={s.notice}>
      <p>{confirmation === 'replace' ? 'لینک قبلی بسته می‌شود و برای همین شرح و مبلغ، لینک تازه با مهلت و تعرفهٔ فعلی صادر می‌شود.' : 'لینک قبلی بسته می‌شود و مشتری دیگر نمی‌تواند آن را بپردازد.'}</p>
      <div className={s.actions}>
        <button type="button" className={s.button} disabled={busy} onClick={() => void apply()}>تأیید {confirmation === 'replace' ? 'جایگزینی' : 'لغو'}</button>
        <button type="button" className={s.secondary} disabled={busy} onClick={() => { setConfirmation(undefined); setError('') }}>انصراف</button>
      </div>
    </div>}
    <ErrorNotice error={error} />
    {message && <p role="status">{message}</p>}
    {replacement && <Link className={s.secondary} href={replacement.checkoutUrl}>مشاهدهٔ لینک جایگزین</Link>}
  </section>
}
