'use client'

import { useEffect, useState } from 'react'
import type { TerminalGatewayView } from '@/modules/billing/domain/pay-gateway-access'
import { api } from '../client'
import s from '../Pay.module.css'

const unavailable: Record<Exclude<TerminalGatewayView['availability'], 'READY'>, string> = {
  INCOMING_DISABLED: 'دریافت پرداخت تازه در موبوکام‌پی متوقف است.',
  TERMINAL_INACTIVE: 'این پایانه غیرفعال است و پرداخت تازه نمی‌پذیرد.',
  POLICY_DISABLED: 'پذیرش پرداخت تازه برای این پذیرنده یا پایانه در تنظیمات درگاه متوقف شده است.',
  NO_AVAILABLE_METHOD: 'در حال حاضر روش آماده‌ای برای این پایانه وجود ندارد. وضعیت را با پشتیبانی موبوکام بررسی کنید.',
}

export default function TerminalGateways({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [view, setView] = useState<TerminalGatewayView | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    api<TerminalGatewayView>(`/api/pay/terminals/${encodeURIComponent(id)}/gateways`, { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setView(data) })
      .catch(() => { if (!controller.signal.aborted) setError('وضعیت روش‌های پرداخت دریافت نشد.') })
    return () => controller.abort()
  }, [id, open, refresh])

  return <details onToggle={event => {
    const next = event.currentTarget.open
    setOpen(next)
    if (next) { setView(null); setError(''); setRefresh(value => value + 1) }
  }}>
    <summary>روش‌های پرداخت این پایانه</summary>
    <div className={s.stack}>
      {error && <div>
        <p role="alert">{error}</p>
        <button type="button" className={s.secondary} onClick={() => { setError(''); setRefresh(value => value + 1) }}>تلاش دوباره</button>
      </div>}
      {!view && !error && <p role="status">در حال بررسی روش‌های پرداخت…</p>}
      {view?.availability === 'READY' && <>
        <ol className={s.stack}>
          {view.items.map(method => <li key={method.ref}>
            <strong>{method.name}</strong>
            <small>{method.automatic ? ' · تأیید خودکار' : method.manual ? ' · بررسی رسید' : ''}{method.isDefault ? ' · اولویت اول' : ''}</small>
          </li>)}
        </ol>
        <p className={s.muted}>روش‌های قابل انتخاب هنگام پرداخت با توجه به مبلغ و شرایط سفارش تعیین می‌شوند.</p>
      </>}
      {view && view.availability !== 'READY' && <p role="status">{unavailable[view.availability]}</p>}
    </div>
  </details>
}
