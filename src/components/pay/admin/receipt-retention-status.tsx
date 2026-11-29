'use client'

import { useEffect, useState } from 'react'
import type { PayReceiptRetentionStatus } from '@/modules/billing/domain/pay'
import { api, date } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'
import o from './TransferOperations.module.css'

export default function ReceiptRetentionStatus({ revision }: { revision: string }) {
  const [result, setResult] = useState<{ data?: PayReceiptRetentionStatus; error?: string }>()
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api<PayReceiptRetentionStatus>('/api/admin/mobocom-pay/receipt-retention', { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setResult({ data }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ error: error instanceof Error ? error.message : 'گزارش پاکسازی دریافت نشد.' }) })
    return () => controller.abort()
  }, [revision, reload])

  const data = result?.data
  return <section className={s.stack} aria-label="پیش‌نمایش پاکسازی رسیدها" aria-busy={!result}>
    <div className={s.row}><h3>پیش‌نمایش و آخرین اجرا</h3><button className={s.secondary} type="button" onClick={() => { setResult(undefined); setReload(value => value + 1) }}>بازخوانی گزارش</button></div>
    <ErrorNotice error={result?.error ?? ''} />
    {!result && <p role="status">در حال محاسبهٔ پیش‌نمایش…</p>}
    {data && <dl className={o.facts}>
      <div><dt>تصاویر واجد شرایط زمانی</dt><dd>{data.eligible.toLocaleString('fa-IR')}</dd></div>
      <div><dt>زمان‌بندی داخلی</dt><dd>{!data.days ? 'پاکسازی در تنظیمات خاموش است' : data.schedulerEnabled ? 'فعال' : 'خاموش؛ اجرا از زمان‌بند بیرونی امکان‌پذیر است'}</dd></div>
      <div><dt>آخرین اجرا</dt><dd>{data.lastRun ? date(data.lastRun.at) : 'هنوز اجرا ثبت نشده'}</dd></div>
      <div><dt>نتیجهٔ آخرین اجرا</dt><dd>{data.lastRun ? `${data.lastRun.status === 'OK' ? 'موفق' : 'خطا'} · ${data.lastRun.deleted.toLocaleString('fa-IR')} تصویر پاک‌شده · ${data.lastRun.trigger === 'SCHEDULER' ? 'زمان‌بند داخلی' : 'اجرای بیرونی'}` : '—'}</dd></div>
    </dl>}
    {data && <p className={s.muted}>پیش‌نمایش با دورهٔ ذخیره‌شدهٔ {data.days.toLocaleString('fa-IR')} روز محاسبه می‌شود.</p>}
  </section>
}
