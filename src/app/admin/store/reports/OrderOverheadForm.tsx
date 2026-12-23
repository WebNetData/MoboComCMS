'use client'

import { useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { minorToDecimal } from '@/shared/money'
import type { orderContributionReport } from '@/modules/store/server/order-contribution'

type Order = Awaited<ReturnType<typeof orderContributionReport>>['rows'][number]
const fields = [
  { name: 'packaging', label: 'بسته‌بندی' },
  { name: 'handling', label: 'آماده‌سازی' },
  { name: 'other', label: 'سایر هزینه‌ها' },
] as const

export default function OrderOverheadForm({ order, close, onSaved }: { order: Order; close: () => void; onSaved: () => void }) {
  const { data } = useSession()
  const actorId = Number((data?.user as { id?: string } | undefined)?.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !actorId) return
    setBusy(true)
    setError('')
    const values = new FormData(event.currentTarget)
    const input = {
      packaging: values.get('packaging'), handling: values.get('handling'), other: values.get('other'),
      note: values.get('note'), expectedVersion: order.overheadVersion, currency: order.currency, actorId,
    }
    try {
      const response = await fetch(`/api/admin/store/orders/${order.orderId}/overhead`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      })
      if (!response.ok) {
        setError((await response.json().catch(() => null))?.error || 'هزینه‌ها ذخیره نشدند')
        return
      }
      onSaved()
    } catch {
      setError('ارتباط برای ثبت هزینه‌ها برقرار نشد')
    } finally {
      setBusy(false)
    }
  }
  return <form className="sa-card" onSubmit={save} aria-label="ثبت هزینه‌های جانبی سفارش">
    <header className="sa-card-head"><h3>هزینه‌های جانبی سفارش {order.orderId.toLocaleString('fa-IR')}</h3><span dir="ltr">{order.currency}</span></header>
    <p className="sa-hint">برای مورد بدون هزینه، صفر وارد کنید. کرایه، کارمزد، بهای کالا و مالیات را دوباره وارد نکنید.</p>
    <div className="sa-cols">{fields.map(({ name, label }) => <label key={name} className="sa-field">{label}
      <input className="input" name={name} inputMode="decimal" dir="ltr" required maxLength={20}
        defaultValue={order[name] === null ? '' : minorToDecimal(order[name], order.currency)} />
    </label>)}</div>
    <label className="sa-field">مبنای ثبت یا علت اصلاح
      <input className="input" name="note" required maxLength={240} />
    </label>
    {error && <p role="alert">{error}</p>}
    <button className="btn btn-primary" type="submit" disabled={busy || !actorId}>ذخیرهٔ هزینه‌ها</button>
    <button className="btn btn-ghost" type="button" disabled={busy} onClick={close}>انصراف</button>
  </form>
}
