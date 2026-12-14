'use client'

import { useState } from 'react'
import { send, faDate } from '../../store/shared'
import s from '@/components/Growth.module.css'

const labels: Record<string, string> = {
  status: 'وضعیت',
  cpu: 'هسته',
  memoryMB: 'حافظه به مگابایت',
  plan: 'طرح فعلی',
  diskUsed: 'فضای مصرفی',
  diskLimit: 'سقف فضا',
  uptimeSeconds: 'زمان روشن بودن به ثانیه',
  snapshots: 'تصویرهای بازیابی',
  automaticBackup: 'پشتیبان خودکار',
  reverseDns: 'DNS معکوس',
  nameservers: 'نام‌سرورهای عمومی',
  dnsMatch: 'تطابق با تنظیم زمان ثبت',
  expiresAt: 'انقضا',
}
type Result = { observedAt: string; reading: Record<string, string | number | boolean> }
export default function Observation({ id, version }: { id: string; version: number }) {
  const [busy, setBusy] = useState(false)
  const [data, show] = useState<Result | null>(null)
  const [error, report] = useState('')
  async function check() {
    setBusy(true)
    report('')
    show(null)
    const r = await send<Result>('/api/admin/hosting/operations', 'POST', { op: 'observe', id, version })
    if (r.ok) show(r.data)
    else report(r.error)
    setBusy(false)
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void check()} className="btn btn-ghost">
        {busy ? 'در حال بررسی…' : 'استعلام وضعیت از ارائه‌دهنده'}
      </button>
      <div role="status">
        {error}
        {data && (
          <div className={s.desk}>
            <small>{faDate(data.observedAt, true)}</small>
            {Object.entries(data.reading).map(([key, value]) => (
              <div className={s.row} key={key}>
                <span>{labels[key]}</span>
                <bdi>
                  {typeof value === 'boolean'
                    ? value
                      ? 'بله'
                      : 'خیر'
                    : typeof value === 'number'
                      ? value.toLocaleString('fa-IR')
                      : value}
                </bdi>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
