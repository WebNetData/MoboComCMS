'use client'

import Link from '@/components/AppLink'
import { useEffect, useState } from 'react'
import type { PaySettingsImpact } from '@/modules/billing/domain/pay-admin-impact'
import { api } from '../client'
import s from '../Pay.module.css'
import styles from './Followup.module.css'

const purposes: Record<string, string> = { GENERAL: 'پرداخت دستی عمومی', MOBOCOM_PAY: 'اختصاصی درگاه موبوکام' }
const number = (value: number) => value.toLocaleString('fa-IR')

export default function SettingsImpact({ url, revision = '' }: { url: string; revision?: string | number }) {
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: PaySettingsImpact; error?: string }>()
  const key = url + '#' + revision + ':' + retry

  useEffect(() => {
    const controller = new AbortController()
    api<PaySettingsImpact>(url, { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setResult({ key, data }) })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : 'پیش‌نمایش در دسترس نیست.' })
      })
    return () => controller.abort()
  }, [key, url])

  const current = result?.key === key ? result : undefined
  return <section className={styles.panel} aria-label="پیش‌نمایش اثر تغییر">
    <h4 className={styles.heading}>پیش‌نمایش اثر تغییر</h4>
    {!current && <p role="status" className={styles.text}>در حال شمارش موارد مرتبط…</p>}
    {current?.error && <div><p role="status">{current.error}</p><button type="button" className={s.secondary} onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>}
    {current?.data && <ImpactSummary data={current.data} />}
  </section>
}

function ImpactSummary({ data }: { data: PaySettingsImpact }) {
  const label = (value: string | null | undefined) => value ? purposes[value] ?? value : 'تنظیمات پیش‌فرض درگاه'
  return <>
    <div className={styles.status}><strong>{data.subject}</strong>{data.accountLast4 && <small> · کارت با پایان <bdi>{data.accountLast4}</bdi></small>}
      {data.kind === 'sms'
        ? <p className={styles.text}>نسخهٔ فعلی منبع {number(data.version ?? 0)}</p>
        : <p className={styles.text}>از {label(data.current)} به {label(data.next)}</p>}
    </div>
    <dl className={styles.metrics}>
      <div><dt>پایانهٔ مرتبط</dt><dd>{number(data.terminalCount)}</dd></div>
      <div><dt>پرداخت در جریان</dt><dd>{number(data.openPayments)}</dd></div>
      <div><dt>درخواست کارت‌به‌کارت باز</dt><dd>{number(data.openQuotes)}</dd></div>
      <div><dt>رسید در انتظار</dt><dd>{number(data.openReceipts)}</dd></div>
      {data.activeSources !== undefined && <div><dt>منبع پیامک فعال</dt><dd>{number(data.activeSources)}</dd></div>}
      {data.inPool && <div><dt>فهرست کارت‌های درگاه</dt><dd>عضو فهرست است</dd></div>}
    </dl>
    {data.terminals.length > 0 && <ul className={styles.list} aria-label="پایانه‌های مرتبط">
      {data.terminals.map(terminal => <li key={terminal.id}>{terminal.name} · {terminal.merchant.name} · {terminal.active ? 'فعال' : 'غیرفعال'}</li>)}
      {data.terminalCount > data.terminals.length && <li>{number(data.terminalCount - data.terminals.length)} پایانهٔ دیگر</li>}
    </ul>}
    {data.payments.length > 0 && <details className={styles.impactDetails}>
      <summary>پرداخت‌های در جریان</summary>
      <ul className={styles.list}>{data.payments.map(payment => <li key={payment.id}>
        <Link href={'/admin/mobocom-pay/payments?payment=' + payment.id}>سفارش <bdi>{payment.externalId}</bdi></Link>
        {payment.invoice && <> · فاکتور <bdi>{payment.invoice.number}</bdi></>}
      </li>)}
      {data.openPayments > data.payments.length && <li>{number(data.openPayments - data.payments.length)} پرداخت دیگر</li>}
      </ul>
    </details>}
    <ImpactNextStep data={data} />
  </>
}

function ImpactNextStep({ data }: { data: PaySettingsImpact }) {
  return <>
    {data.blocked === 'OPEN_WORK' && <p><strong>تغییر کاربرد فعلاً ممکن نیست.</strong> ابتدا پرداخت، درخواست یا رسید باز مربوط به این حساب را تعیین تکلیف کنید.</p>}
    {data.blocked === 'ARCHIVED' && <p>برای تغییر کاربرد، ابتدا حساب را از بایگانی بازگردانید.</p>}
    {data.blocked === 'DESTINATION' && <p>{data.issue}</p>}
    {data.kind === 'bank' && !data.blocked && data.next === 'MOBOCOM_PAY' && <p className={styles.text}>برای پرداخت‌های دستی آینده، از حساب عمومی دیگری استفاده کنید. وضعیت پایانه و منبع پیامک مرتبط را قبل از ذخیره بررسی کنید.</p>}
    {data.kind === 'bank' && !data.blocked && data.next === 'GENERAL' && <p className={styles.text}>برای استفاده از این حساب در تطبیق پیامک، قالب واریز باید شمارهٔ حساب مقصد را تشخیص دهد.</p>}
    {data.kind === 'terminal' && !data.blocked && <p className={styles.text}>کارت مقصد جدید برای پرداخت‌های تازه اعمال می‌شود. پرداخت‌های در جریان با کارت ثبت‌شدهٔ خود ادامه پیدا می‌کنند.</p>}
    {data.kind === 'sms' && <p className={styles.text}>درخواست‌های مرتبط با نسخهٔ فعلی ثبت شده‌اند. برای ادامهٔ تطبیق خودکار، تغییر را پس از تعیین تکلیف آن‌ها ذخیره کنید. در غیر این صورت رسیدها را دستی بررسی کنید.</p>}
  </>
}
