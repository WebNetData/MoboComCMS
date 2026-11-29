'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { PayReceivingUsage } from '@/modules/billing/domain/pay-receiving-limit'
import { api, json, money } from './client'
import { ErrorNotice, Field } from './shared'
import s from './Pay.module.css'
import layout from './WorkspaceContent.module.css'

type ReceivingView = PayReceivingUsage & { version?: number }

export default function ReceivingUsage({ merchantId }: { merchantId?: string }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<ReceivingView>()
  const [limit, setLimit] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const pending = useRef<AbortController | null>(null)
  const endpoint = merchantId ? '/api/admin/mobocom-pay/receiving-usage?id=' + encodeURIComponent(merchantId) : '/api/pay/receiving-usage'
  useEffect(() => {
    if (!open || busy) return
    const controller = new AbortController()
    pending.current = controller
    api<ReceivingView>(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(value => {
        if (!controller.signal.aborted) { setData(value); setLimit(value.limitRial ?? '') }
      })
      .catch(failure => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'گزارش مصرف دریافت نشد')
      })
    return () => controller.abort()
  }, [endpoint, open, reload, busy])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!merchantId || data?.version === undefined || busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    pending.current?.abort()
    setBusy(true); setError(''); setNotice('')
    try {
      const saved = await api<ReceivingView>(endpoint, json('PATCH', {
        id: merchantId, version: data.version, limitRial: limit.trim() || null,
        note: fields.get('note'), confirmed: fields.get('confirmed') === 'on',
      }))
      setData(saved); setLimit(saved.limitRial ?? ''); form.reset(); setNotice('سقف دریافت ذخیره شد.')
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'ذخیرهٔ سقف انجام نشد') }
    finally { setBusy(false) }
  }
  const csv = endpoint + (merchantId ? '&' : '?') + 'format=csv'
  return <details className={layout.panel} onToggle={event => { setOpen(event.currentTarget.open); setError('') }}>
    <summary>سقف دریافت روزانه و مصرف</summary>
    {open && <div className={s.stack}>
      <p className={s.muted}>پرداخت‌های تأییدشدهٔ امروز و مبلغ لینک‌های باز از سقف مشترک همهٔ پایانه‌ها کم می‌شوند. مبنا مبلغ فاکتور به ریال و روز تقویمی تهران است.</p>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">در حال دریافت مصرف…</p>}
      {data && <>
        <dl className={s.priceSummary}>
          <div><dt>تاریخ گزارش</dt><dd><bdi>{data.day}</bdi></dd></div>
          <div><dt>سقف دریافت</dt><dd>{data.limitRial === null ? 'بدون سقف' : money(data.limitRial)}</dd></div>
          <div><dt>وصول تأییدشدهٔ امروز</dt><dd>{money(data.paidRial)}</dd></div>
          <div><dt>ظرفیت نگه‌داشته‌شده برای پرداخت‌های باز</dt><dd>{money(data.reservedRial)}</dd></div>
          <div><dt>ظرفیت باقی‌مانده</dt><dd>{data.remainingRial === null ? 'بدون سقف' : money(data.remainingRial)}</dd></div>
          {data.exceededRial !== '0' && <div><dt>مازاد بر سقف فعلی</dt><dd>{money(data.exceededRial)}</dd></div>}
        </dl>
        <div className={s.actions}><a className={s.secondary} href={csv} download>CSV مصرف امروز</a></div>
      </>}
      <div><button type="button" className={s.secondary} disabled={busy} onClick={() => { setError(''); setReload(value => value + 1) }}>بازخوانی مصرف</button></div>
      {merchantId && data?.version !== undefined && <form className={s.stack} onSubmit={save}>
        <Field label="سقف دریافت روزانه (ریال)"><input inputMode="numeric" maxLength={19} dir="ltr" disabled={busy} value={limit} onChange={event => setLimit(event.target.value)} /></Field>
        <p className={s.muted}>خالی نگه دارید تا سقف برداشته شود. کاهش سقف فقط صدور لینک‌های تازه را محدود می‌کند.</p>
        <Field label="دلیل تغییر سقف"><textarea rows={2} name="note" required minLength={3} maxLength={300} disabled={busy} /></Field>
        <label className={s.check}><input type="checkbox" name="confirmed" required disabled={busy} /> تغییر سقف دریافت را تأیید می‌کنم.</label>
        <div><button type="submit" className={s.button} disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیرهٔ سقف دریافت'}</button></div>
      </form>}
    </div>}
  </details>
}
