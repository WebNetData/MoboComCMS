'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useRef, useState, type FormEvent } from 'react'
import { ATTEMPT_REASONS } from '@/modules/shipping/domain/redelivery'
import { tehranDay } from '@/shared/time/day'
import styles from './ShipmentPackages.module.css'

export type RedeliveryPatch = (
  { action: 'failure'; reason: string } |
  { action: 'reschedule'; retryDay: string }
) & { requestKey: string }

export default function ParcelRedelivery({ canFail, canPlan, disabled, save }: {
  canFail: boolean
  canPlan: boolean
  disabled: boolean
  save: (patch: RedeliveryPatch) => Promise<boolean>
}) {
  const [reason, setReason] = useState('')
  const [day, setDay] = useState('')
  const pending = useRef<{ data: string; key: string } | null>(null)

  async function submit(event: FormEvent, action: RedeliveryPatch['action']) {
    event.preventDefault()
    if (disabled) return
    const data = action === 'failure' ? { action, reason } : { action, retryDay: day }
    const signature = JSON.stringify(data)
    if (pending.current?.data !== signature) pending.current = { data: signature, key: crypto.randomUUID() }
    if (await save({ ...data, requestKey: pending.current.key })) {
      pending.current = null
      setReason('')
      setDay('')
    }
  }

  return <details>
    <summary>تلاش تحویل و مراجعهٔ دوباره</summary>
    {canFail && <form className={styles.editor} onSubmit={event => void submit(event, 'failure')}>
      <label><span>علت تحویل ناموفق</span><select className="select" value={reason} onChange={event => setReason(event.target.value)} required disabled={disabled}>
        <option value="">انتخاب کنید</option>{Object.entries(ATTEMPT_REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <button type="submit" disabled={disabled || !reason}>ثبت تلاش ناموفق</button>
    </form>}
    {canPlan && <form className={styles.editor} onSubmit={event => void submit(event, 'reschedule')}>
      <label><span>تاریخ برآورد مراجعهٔ دوباره</span><JalaliDateInput aria-label="تاریخ برآورد مراجعهٔ دوباره" min={tehranDay()} value={day} onChange={setDay} required disabled={disabled} /></label>
      <button type="submit" disabled={disabled || !day}>ثبت زمان مراجعه</button>
    </form>}
  </details>
}
