'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { PayFxReadiness } from '@/modules/billing/server/pay'
import { api, date } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'
import d from './AdminSettings.module.css'
import o from './TransferOperations.module.css'

const providerLabels = {
  manual: 'دستی',
  navasan: 'نوسان',
  brsapi: 'BrsApi',
  custom: 'API سفارشی',
} as const
const sourceLabels = {
  ...providerLabels,
  MANUAL: 'دستی',
  cross: 'برآورد از نرخ دلار',
  UNKNOWN: 'نامشخص',
} as const
const rateLabels = { CURRENT: 'به‌روز', STALE: 'قدیمی', UNAVAILABLE: 'موجود نیست' } as const
const automaticLabels = {
  CONFIGURED: 'تنظیمات منبع ثبت شده',
  MANUAL: 'منبع مستقیم دستی است',
  DISABLED: 'تتر در ارزهای فعال نیست',
  LOCKED: 'نرخ تتر قفل است',
  URL_MISSING: 'نشانی API سفارشی ثبت نشده',
  URL_UNSUPPORTED: 'نشانی API باید HTTPS باشد',
  USDT_PATH_MISSING: 'مسیر نرخ تتر در پاسخ API ثبت نشده',
  KEY_MISSING: 'کلید API ثبت نشده',
} as const

const formatNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 8 })

function SavedFxFacts({ data }: { data: PayFxReadiness }) {
  const { rate } = data
  return <>
    <dl className={o.facts}>
      <div><dt>نرخ ذخیره‌شده برای هر تتر</dt><dd>{rate.rial ? <><bdi>{formatNumber.format(Number(rate.rial))}</bdi> ریال · {rateLabels[rate.status]}</> : rateLabels[rate.status]}</dd></div>
      <div><dt>منبع نرخ ذخیره‌شده</dt><dd>{rate.rial ? sourceLabels[rate.source] : '—'}</dd></div>
      <div><dt>زمان نرخ تأییدشده</dt><dd>{rate.fetchedAt ? date(rate.fetchedAt) : '—'}</dd></div>
      <div><dt>حداکثر عمر نرخ در موبوکام‌پی</dt><dd>{formatNumber.format(data.maxAgeMinutes)} دقیقه</dd></div>
      <div><dt>منبع تنظیم‌شده برای دریافت نرخ</dt><dd>{providerLabels[data.provider]} · {automaticLabels[data.automaticSource]}</dd></div>
      <div><dt>دورهٔ به‌روزرسانی</dt><dd>{formatNumber.format(data.intervalMinutes)} دقیقه</dd></div>
      <div><dt>زمان‌بندی داخلی در این سرور</dt><dd>{data.schedulerEnabled ? 'مجاز طبق تنظیمات سرور' : 'غیرفعال در این سرور'}</dd></div>
      <div><dt>آخرین تلاش ثبت‌شده برای به‌روزرسانی نرخ‌ها</dt><dd>{data.lastRunAt ? date(data.lastRunAt) : 'هنوز ثبت نشده'}</dd></div>
    </dl>
    {data.held && <p className={d.saveBar} role="status">نرخ پیشنهادی {formatNumber.format(data.held.toman)} تومان از {date(data.held.at)} در انتظار تأیید است. تا آن زمان، نرخ تأییدشده ملاک است.</p>}
    {data.crossRates && <p className={s.muted}>اگر منبع نرخ تتر ندهد، تنظیم نرخ‌های متقاطع می‌تواند از نرخ دلار برآورد بسازد.</p>}
  </>
}

export default function FxReadiness() {
  const [result, setResult] = useState<{ data?: PayFxReadiness; error?: string }>()
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api<PayFxReadiness>('/api/admin/mobocom-pay/fx-readiness', { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setResult({ data }) })
      .catch(() => { if (!controller.signal.aborted) setResult({ error: 'گزارش نرخ تتر دریافت نشد. دوباره وضعیت را بخوانید.' }) })
    return () => controller.abort()
  }, [reload])

  return <section id="pay-fx-readiness" className={`${s.card} ${d.section}`} aria-labelledby="pay-fx-readiness-title" aria-busy={!result}>
    <div className={d.title}>
      <span className={d.icon}><Icon name="wallet" size={19} /></span>
      <div>
        <h2 id="pay-fx-readiness-title">نرخ تتر و منبع به‌روزرسانی</h2>
        <p>کلید API و منبع نرخ نمایش معادل تتر را در مدیریت فروشگاه، صفحهٔ «نرخ ارز»، تنظیم کنید.</p>
      </div>
    </div>
    <div className={s.row}>
      {result?.data?.canConfigure && <Link className={s.button} href="/admin/store/currency">تنظیم منبع نرخ ارز</Link>}
      <button className={s.secondary} type="button" disabled={!result}
        onClick={() => { setResult(undefined); setReload(value => value + 1) }}>بازخوانی وضعیت نرخ</button>
    </div>
    {!result && <p role="status">در حال دریافت وضعیت نرخ تتر…</p>}
    <ErrorNotice error={result?.error ?? ''} />
    {result?.data && <>
      <SavedFxFacts data={result.data} />
      {result.data.canConfigure ? <details className={d.test}>
        <summary>راه‌اندازی دریافت خودکار نرخ تتر</summary>
        <ol>
          <li>در «منبع نرخ ارز» نوسان، BrsApi یا API سفارشی را انتخاب کنید. کلید را در فیلد «کلید API» همان فرم وارد کنید.</li>
          <li>تتر را در «ارزهای فعال» انتخاب کنید. برای منبع سفارشی، نشانی HTTPS، مسیر مقدار <bdi>USDT</bdi> در JSON و واحد واقعی پاسخ را مشخص کنید. <bdi>IRT</bdi> تومان است و <bdi>IRR</bdi> ریال.</li>
          <li>«آزمایش منبع» را بزنید و نتیجهٔ تتر را بررسی کنید. سپس تنظیمات را ذخیره کنید و «دریافت نرخ روز» را بزنید. برای دریافت دوره‌ای، نرخ تتر را از قفل خارج کنید و از اجرای زمان‌بند سرور مطمئن شوید.</li>
        </ol>
      </details> : <p className={s.muted}>برای تنظیم منبع نرخ ارز، به مدیر دارای دسترسی به بخش «نرخ ارز» مراجعه کنید.</p>}
    </>}
  </section>
}
