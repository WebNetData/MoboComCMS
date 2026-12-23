'use client'

import { useRef, useState } from 'react'
import type { DnsRecordObservation } from '@/modules/hosting/domain/dns-records'
import { send } from '../../store/shared'

const observationText: Record<DnsRecordObservation['status'], string> = {
  matches: 'پیکربندی خوانده‌شده از Joker با درخواست مطابقت دارد.',
  differs: 'پیکربندی خوانده‌شده از Joker با درخواست مطابقت ندارد.',
  unavailable: 'وضعیت رکورد در Joker قابل تأیید نیست.',
}

export default function DnsRecordReadback({ requestId }: { requestId: number }) {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  async function check() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setStatus('در حال استعلام رکورد…')
    try {
      const result = await send<DnsRecordObservation>('/api/admin/hosting/domains', 'POST', { op: 'observe-dns-record', id: requestId })
      const verdict = result.ok ? result.data?.status : undefined
      setStatus(verdict && Object.hasOwn(observationText, verdict) ? observationText[verdict] : observationText.unavailable)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <>
    <button type="button" className="btn btn-ghost btn-sm" aria-disabled={busy} onClick={() => void check()}>
      استعلام رکورد از Joker
    </button>
    <span className="hx-spec" role="status">{status}</span>
  </>
}
