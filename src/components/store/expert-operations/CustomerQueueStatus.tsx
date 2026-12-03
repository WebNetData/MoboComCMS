'use client'

import { useEffect, useState } from 'react'
import type { CustomerQueueSummary, CustomerQueueState } from '@/modules/store/domain/customer-queue'
import styles from './CustomerQueueStatus.module.css'

const labels: Record<CustomerQueueState, string> = { QUEUED: 'در صف بررسی کارشناس', WAITING_CUSTOMER: 'منتظر اقدام شما', WAITING_REVIEW: 'منتظر بررسی اصلاح مشخصات', ON_HOLD: 'در انتظار پیگیری کارشناس', IN_PROGRESS: 'کار روی سفارش شروع شده است', COMPLETED: 'خدمت تکمیل شده است', UNAVAILABLE: 'این خدمت در صف شروع نیست' }
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const unknown: Record<string, string> = { NO_CURRENT_EXPERT: 'زمان شروع فعلاً مشخص نیست؛ حضور کارشناس متناسب با این خدمت تأیید نشده است.', INSUFFICIENT_HISTORY: 'برای برآورد زمان شروع، سابقهٔ کافی از خدمت مشابه نداریم.', HISTORICAL_WINDOW_PASSED: 'انتظار فعلی از بازهٔ معمول اخیر بیشتر شده است؛ زمان تازه‌ای برای شروع قابل برآورد نیست.' }

export default function CustomerQueueStatus({ orderId }: { orderId: number }) {
  const [data, setData] = useState<CustomerQueueSummary | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setBusy(true); setError('')
    fetch(`/api/store/orders/${orderId}/operations?view=queue`, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json().catch(() => null)
      if (response.status === 404) { if (!controller.signal.aborted) setData(null); return }
      if (!response.ok || body && body.version !== 1) throw Error(body?.error || 'وضعیت نوبت دریافت نشد')
      if (!controller.signal.aborted) setData(body)
    }).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد') }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [orderId, attempt])
  if (!data && !error) return busy ? <p className={styles.loading} role="status">در حال دریافت وضعیت نوبت خدمت…</p> : null
  return <section className={styles.panel} aria-label="نوبت و زمان تقریبی شروع خدمت" aria-busy={busy}>
    <header><div><h2>{data ? labels[data.state] : 'نوبت خدمت'}</h2>{data && <small>آخرین بررسی: <time dateTime={data.asOf}>{date.format(new Date(data.asOf))}</time></small>}</div><button type="button" disabled={busy} onClick={() => setAttempt(value => value + 1)}>تازه‌سازی نوبت</button></header>
    {error && <p role="alert">{error}</p>}
    {data?.state === 'WAITING_CUSTOMER' && <p>تا پاسخ به پرسش، درخواست امن یا تعیین تکلیف هزینهٔ تکمیلی، زمان شروع دوباره برآورد نمی‌شود. اقدام لازم را در همین سفارش ببینید.</p>}
    {data?.state === 'WAITING_REVIEW' && <p>اصلاح مشخصات شما باید بررسی شود؛ این انتظار به معنی نیاز به پاسخ دوبارهٔ شما نیست.</p>}
    {data?.state === 'ON_HOLD' && <p>کارشناس برای پیگیری بعدی توقف ثبت کرده است؛ جزئیات روند را در همین سفارش ببینید.</p>}
    {data?.state === 'QUEUED' && <><ul>{data.services.filter(service => service.rank).map(service => <li key={service.lineId}><h3>{service.name}</h3>{service.rank && <b>جایگاه تقریبی: {service.rank.from.toLocaleString('fa-IR')} تا {service.rank.to.toLocaleString('fa-IR')}</b>}{'from' in service.estimate ? <div className={styles.window}><span>بازهٔ برآوردی شروع:</span><time dateTime={service.estimate.from}>{date.format(new Date(service.estimate.from))}</time><span>تا</span><time dateTime={service.estimate.to}>{date.format(new Date(service.estimate.to))}</time><small>بر اساس فاصلهٔ پرداخت تا شروع سفارش‌های مشابه در ۳۰ روز اخیر؛ دادهٔ گروه {service.estimate.sampleBand} سفارش</small></div> : <p className={styles.hint}>{unknown[service.estimate.reason] || 'زمان شروع فعلاً قابل برآورد نیست.'}</p>}</li>)}</ul><p className={styles.hint}>نوبت و زمان، تقریبی و قابل تغییرند. تخصص، ظرفیت، حضور کارشناس و پاسخ مشتری بر روند اثر دارند؛ این بازه وعدهٔ قطعی شروع یا تحویل نیست.</p></>}
    {data?.truncated && <p className={styles.hint}>جزئیات تا ۲۰ خدمت با اولویت خدمت‌های در انتظار نمایش داده شده است؛ برای بقیه از گفت‌وگوی سفارش پیگیری کنید.</p>}
  </section>
}
