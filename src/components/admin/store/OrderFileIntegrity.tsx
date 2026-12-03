'use client'

import { useState } from 'react'
import { useJson } from '@/app/admin/store/shared'
import FileIntegrity, { type IntegrityFields } from './FileIntegrity'

type OrderFile = IntegrityFields & { id: number; label: string; filename: string }

export default function OrderFileIntegrity({ orderId }: { orderId: number }) {
  const [open, setOpen] = useState(false)
  const { data, error, reload } = useJson<{ files: OrderFile[] }>(open ? `/api/admin/store/orders/${orderId}/files` : null)
  return <details className="sa-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>سلامت فایل‌های سفارش</summary>
    {open && (error ? <div><p role="alert">{error}</p><button className="btn btn-ghost" type="button" onClick={() => void reload()}>تلاش دوباره</button></div>
      : !data ? <p role="status">در حال دریافت وضعیت فایل‌ها…</p>
        : data.files.length === 0 ? <p>فایلی برای این سفارش ثبت نشده است.</p>
          : <ul>{data.files.map(file => <li key={file.id}><bdi>{file.label || file.filename}</bdi>{' · '}<FileIntegrity {...file} /></li>)}</ul>)}
  </details>
}
