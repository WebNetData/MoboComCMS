'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import type { OrderField } from '@/modules/store/domain/order-inputs'
import { destinationAnswers, destinationMappingAllowed, type ServiceDestination } from '@/modules/store/domain/service-destinations'
import styles from './ServiceDestinationPicker.module.css'

export default function ServiceDestinationPicker({ fields, onApply }: { fields: OrderField[]; onApply: (merge: (current: Record<string, string>) => Record<string, string>) => void }) {
  const mapped = fields.some((field) => destinationMappingAllowed(field.kind, field.profileField))
  const [destinations, setDestinations] = useState<ServiceDestination[] | null>(null)
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!mapped) return
    let active = true
    fetch('/api/me/store-destinations', { cache: 'no-store' }).then(async (response) => {
      const body = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(body?.destinations)) throw Error(body?.error || 'دریافت مقصدها انجام نشد')
      if (active) { setDestinations(body.destinations); setError('') }
    }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') })
    return () => { active = false }
  }, [mapped])
  if (!mapped) return null
  const destination = destinations?.find((item) => String(item.id) === selected)
  return <div className={styles.picker}>
    {destinations && destinations.length > 0 && !error ? <label htmlFor="service-destination-pick">مقصد ذخیره‌شده</label> : <span>مقصد ذخیره‌شده</span>}
    {error ? <p role="alert">{error}</p> : destinations === null ? <p role="status">در حال دریافت مقصدها…</p> : destinations.length === 0 ? <p>مقصدی ذخیره نشده است</p> : <>
      <select id="service-destination-pick" value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">انتخاب مقصد</option>{destinations.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
      {destination && <><dl className={styles.preview}><div><dt>نام</dt><dd>{destination.label}</dd></div>{destination.email && <div><dt>ایمیل</dt><dd><bdi>{destination.email}</bdi></dd></div>}{destination.account && <div><dt>شناسهٔ حساب</dt><dd><bdi>{destination.account}</bdi></dd></div>}{destination.region && <div><dt>منطقه</dt><dd>{destination.region}</dd></div>}</dl><button type="button" onClick={() => onApply((current) => destinationAnswers(destination, fields, current))}>استفاده از این مقصد</button></>}
    </>}
    <Link href="/dashboard/service-destinations">مدیریت مقصدها</Link>
  </div>
}
