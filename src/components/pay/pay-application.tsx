"use client"
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import s from './pay-public.module.css'

const subscribe = () => () => undefined
const browserReady = () => true
const serverReady = () => false

export default function PayApplication() {
  const [pending, setPending] = useState(false), [message, setMessage] = useState(''), [done, setDone] = useState(false)
  const ready = useSyncExternalStore(subscribe, browserReady, serverReady)
  const blocked = !ready || pending
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (blocked) return
    setPending(true); setMessage('')
    const data = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/pay/merchant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.get('name'), website: data.get('website'), note: data.get('note') }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'ثبت درخواست انجام نشد')
      setDone(true); setMessage(result.data?.status === 'PENDING' ? 'درخواست شما در انتظار بررسی است.' : 'وضعیت پذیرندگی شما ثبت شده است. برای مشاهده به پنل پذیرندگان بروید.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'ثبت درخواست انجام نشد') } finally { setPending(false) }
  }
  if (done) return <div role="status"><p>{message}</p><Link className={s.primary} href="/pay/merchant">مشاهده وضعیت</Link></div>

  return <form className={s.form} method="post" onSubmit={submit} aria-busy={pending}>
    <label>نام کسب‌وکار<input disabled={blocked} name="name" maxLength={100} required /></label>
    <label>نشانی وب‌سایت یا صفحه کسب‌وکار <small>اختیاری، با HTTPS</small><input disabled={blocked} name="website" type="url" dir="ltr" maxLength={1000} placeholder="https://" /></label>
    <label>توضیح درباره کسب‌وکار <small>اختیاری</small><textarea disabled={blocked} name="note" maxLength={300} rows={4} /></label>
    {message && <p role="alert">{message}</p>}
    <noscript><p>برای ثبت درخواست، جاوااسکریپت مرورگر را فعال کنید.</p></noscript>
    <button type="submit" className={s.primary} disabled={blocked}>{pending ? 'در حال ثبت…' : 'ثبت درخواست'}</button>
  </form>
}
