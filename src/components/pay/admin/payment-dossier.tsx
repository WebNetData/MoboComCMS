'use client'

import { useState } from 'react'
import { json } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'

export default function PaymentDossier({ id }: { id: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function download() {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/mobocom-pay/payment-dossier', json('POST', { id }))
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || 'بستهٔ مستندات دریافت نشد')
      const url = URL.createObjectURL(await response.blob())
      try {
        const link = document.createElement('a')
        link.href = url
        link.download = 'mobocom-pay-' + id + '.json'
        link.click()
      } finally { window.setTimeout(() => URL.revokeObjectURL(url), 1000) }
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'بستهٔ مستندات دریافت نشد') }
    finally { setBusy(false) }
  }

  return <div className={s.stack}>
    <div><button className={s.secondary} type="button" disabled={busy} onClick={() => void download()}>
      {busy ? 'در حال آماده‌سازی…' : 'دریافت بستهٔ مستندات (JSON)'}
    </button></div>
    <ErrorNotice error={error} />
  </div>
}
