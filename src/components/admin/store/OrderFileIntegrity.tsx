'use client'

import { useState } from 'react'
import { send, useJson } from '@/app/admin/store/shared'
import FileIntegrity, { type IntegrityFields } from './FileIntegrity'
import FileRecallAction from './FileRecallAction'
import { FILE_RECALL_REASONS, type FileRecallReason } from '@/modules/store/domain/file-recall'

type OrderFile = IntegrityFields & { id: number; label: string; filename: string; recalledAt?: string | null; recallReason?: FileRecallReason | null }

export default function OrderFileIntegrity({ orderId, manager }: { orderId: number; manager?: boolean }) {
  const [open, setOpen] = useState(false)
  const [recallError, setRecallError] = useState('')
  const [busy, setBusy] = useState(false)
  const url = `/api/admin/store/orders/${orderId}/files`
  const { data, error, reload } = useJson<{ files: OrderFile[] }>(open ? url : null)
  async function recall(fileId: number, reason: FileRecallReason) {
    if (busy) return
    setBusy(true)
    setRecallError('')
    try {
      const result = await send(url, 'POST', { action: 'recall', fileId, reason })
      if (!result.ok) { setRecallError(result.error); return }
      await reload()
    } finally { setBusy(false) }
  }
  return <details className="sa-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>سلامت فایل‌های سفارش</summary>
    {recallError && <p role="alert">{recallError}</p>}
    {open && (error ? <div><p role="alert">{error}</p><button className="btn btn-ghost" type="button" onClick={() => void reload()}>تلاش دوباره</button></div>
      : !data ? <p role="status">در حال دریافت وضعیت فایل‌ها…</p>
        : data.files.length === 0 ? <p>فایلی برای این سفارش ثبت نشده است.</p>
          : <ul>{data.files.map(file => <li key={file.id}><bdi>{file.label || file.filename}</bdi>{' · '}<FileIntegrity {...file} />
            {file.recalledAt && <p>فراخوان‌شده{file.recallReason ? ` · ${FILE_RECALL_REASONS[file.recallReason]}` : ''}</p>}
            {manager && !file.recalledAt && <FileRecallAction filename={file.filename} disabled={busy} onRecall={reason => void recall(file.id, reason)} />}
          </li>)}</ul>)}
  </details>
}
