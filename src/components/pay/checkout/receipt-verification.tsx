'use client'

import { useEffect, useState } from 'react'
import { api, money, date } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import styles from './Checkout.module.css'

type Verification = { merchant: string; totalRial: string; paidAt: string; status: 'PAID' }

export default function ReceiptVerification({ code }: { code: string }) {
  const [result, setResult] = useState<{ data?: Verification; error?: string }>()
  useEffect(() => {
    if (!code) return
    const controller = new AbortController()
    api<Verification>('/api/pay/receipt-verification?' + new URLSearchParams({ code }), { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setResult({ data }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ error: error.message }) })
    return () => controller.abort()
  }, [code])
  return <main className={`${s.page} ${styles.checkout}`} dir="rtl">
    <header className={styles.header}><h1>استعلام رسید پرداخت</h1><span dir="ltr">MoboCom Pay</span></header>
    <form method="get" action="/pay/receipt-verification" className={`${s.card} ${s.stack}`}>
      <Field label="کد استعلام"><input name="code" defaultValue={code} dir="ltr" maxLength={32} minLength={32} required /></Field>
      <div><button type="submit" className={s.button}>بررسی اصالت رسید</button></div>
    </form>
    {code && !result && <p role="status">در حال بررسی…</p>}
    <ErrorNotice error={result?.error ?? ''} />
    {result?.data && <section className={styles.summary} aria-label="نتیجه استعلام">
      <h2>پرداخت تأییدشده</h2>
      <dl className={s.priceSummary}>
        <div><dt>پذیرنده</dt><dd>{result.data.merchant}</dd></div>
        <div><dt>مبلغ دریافتی</dt><dd>{money(result.data.totalRial)}</dd></div>
        <div><dt>تاریخ پرداخت</dt><dd>{date(result.data.paidAt)}</dd></div>
      </dl>
      <button type="button" className={s.secondary} onClick={() => window.print()}>چاپ رسید</button>
    </section>}
  </main>
}
