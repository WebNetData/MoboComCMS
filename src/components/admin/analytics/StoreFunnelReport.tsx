'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import { STORE_FUNNEL_DEVICES, STORE_FUNNEL_RANKS, type StoreFunnelDevice, type StoreFunnelRank, type StoreFunnelReport as Report } from '@/modules/analytics/domain/store-funnel'
import styles from './StoreFunnelReport.module.css'

const DEVICE_LABELS: Record<StoreFunnelDevice, string> = {
  all: 'همهٔ دستگاه‌ها',
  desktop: 'رایانه',
  mobile: 'موبایل',
  tablet: 'تبلت',
  unknown: 'نامشخص',
}
const STAGES = [
  ['views', 'بازدید محصول'],
  ['variants', 'انتخاب طرح'],
  ['cartAdds', 'افزودن به سبد'],
  ['addresses', 'نشانی بررسی‌شده برای ارسال'],
  ['shippingChoices', 'روش ارسال تأییدشده در بازبینی'],
  ['reviews', 'بازبینی نهایی'],
  ['paidInvoices', 'فاکتور پرداخت‌شده'],
] as const
const formatNumber = new Intl.NumberFormat('fa-IR')
const formatRatio = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 2 })

export default function StoreFunnelReport({ days }: { days: number }) {
  const [device, setDevice] = useState<StoreFunnelDevice>('all')
  const [rank, setRank] = useState<StoreFunnelRank>('views')
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState({ days, page: 1 })
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ url: string; retry: number; data: Report | null }>()
  const page = cursor.days === days ? cursor.page : 1
  const filters = new URLSearchParams({ days: String(days), device, q: query, page: String(page), rank })
  const url = `/api/admin/analytics?funnel=1&${filters}`
  const current = result?.url === url && result.retry === retry ? result : null
  const data = current?.data

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) throw new Error('گزارش در دسترس نیست')
        const data = await response.json() as Report
        if (!controller.signal.aborted) setResult({ url, retry, data })
      } catch {
        if (!controller.signal.aborted) setResult({ url, retry, data: null })
      }
    }
    void load()
    return () => controller.abort()
  }, [url, retry])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('product-query') as HTMLInputElement
    const value = draft.trim()
    input.setCustomValidity(value.length === 1 ? 'حداقل دو نویسه از نام محصول را وارد کنید.' : '')
    if (!input.reportValidity()) return
    setQuery(value)
    setCursor({ days, page: 1 })
  }

  return <section className={`card ${styles.report}`} id="store-funnel-detail" aria-labelledby="store-funnel-detail-title">
    <header className={styles.heading}>
      <h2 id="store-funnel-detail-title">مراحل خرید به تفکیک محصول</h2>
      <span>{formatNumber.format(days)} روز اخیر</span>
    </header>
    <p className={styles.details}>مراحل خرید شمار رویدادهای ثبت‌شده‌اند. آمار نشانی و روش ارسال از سفارش‌های دارای نرخ‌گیری و انتخاب شرکت حمل می‌آید. فاکتور آنلاین برای هر محصول داخل آن یک‌بار شمرده می‌شود. برای خریدهای قدیمی یا بدون دستگاه ثبت‌شده، گزینهٔ «نامشخص» را انتخاب کنید.</p>
    <div className={styles.filters}>
      <form className={styles.search} onSubmit={search}>
        <label>
          <span>نام محصول</span>
          <input className="input" type="search" name="product-query" value={draft} maxLength={80}
            onChange={(event) => { event.currentTarget.setCustomValidity(''); setDraft(event.currentTarget.value) }} />
        </label>
        <button type="submit" className="btn btn-primary">جست‌وجو</button>
        {query && <button className="btn btn-secondary" type="button" onClick={() => { setDraft(''); setQuery(''); setCursor({ days, page: 1 }) }}>پاک کردن</button>}
      </form>
      <label>
        <span>دستگاه</span>
        <select className="select" value={device} onChange={(event) => { setDevice(event.target.value as StoreFunnelDevice); setCursor({ days, page: 1 }) }}>
          {STORE_FUNNEL_DEVICES.map(value => <option key={value} value={value}>{DEVICE_LABELS[value]}</option>)}
        </select>
      </label>
      <label><span>رتبه‌بندی مراحل خرید</span>
        <select className="select" value={rank} onChange={event => {
          const value = event.target.value
          if (Object.hasOwn(STORE_FUNNEL_RANKS, value)) { setRank(value as StoreFunnelRank); setCursor({ days, page: 1 }) }
        }}>{Object.entries(STORE_FUNNEL_RANKS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
      </label>
    </div>
    <div aria-busy={!current}>
      {!current && <p className={styles.details} role="status">در حال دریافت گزارش…</p>}
      {current && !data && <div className={styles.state}>
        <p role="alert">گزارش دریافت نشد.</p>
        <button className="btn btn-secondary" type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button>
      </div>}
      {data && <>
        <h3>جمع همهٔ کالاهای مطابق فیلتر</h3>
        <dl className={styles.stages}>
          <div><dt>کالا</dt><dd>{formatNumber.format(data.totals.products)}</dd></div>
          {STAGES.map(([key, label]) => <div key={key}><dt>{key === 'paidInvoices' ? 'جفت فاکتور و کالا' : label}</dt><dd>{formatNumber.format(data.totals[key])}</dd></div>)}
        </dl>
        <h3>نسبت رویدادهای مراحل خرید</h3>
        <dl className={styles.stages}>
          {([
            ['افزودن به سبد نسبت به بازدید', data.totals.cartAdds, data.totals.views],
            ['انتخاب روش حمل نسبت به بررسی نشانی', data.totals.shippingChoices, data.totals.addresses],
            ['بازبینی نسبت به افزودن به سبد', data.totals.reviews, data.totals.cartAdds],
            ['فاکتور پرداخت‌شده نسبت به بازبینی', data.totals.paidInvoices, data.totals.reviews],
          ] as const).map(([label, after, before]) => <div key={label}><dt>{label}</dt><dd>{before ? formatRatio.format(after / before) : 'دادهٔ کافی نیست'}</dd></div>)}
        </dl>
        <p className={styles.details}>این نسبت‌ها شمار رویدادهای مستقل را مقایسه می‌کنند. با تکرار یک مرحله یا خرید مستقیم، نسبت می‌تواند از ۱۰۰٪ بیشتر شود.</p>
        {data.products.length > 0 && <a className="sa-link" href={`/api/admin/analytics?funnel=csv&${filters}`}>دریافت CSV این صفحهٔ مراحل خرید</a>}
      </>}
      {data && (data.products.length === 0
        ? <p className={styles.details} role="status">برای این فیلترها داده‌ای ثبت نشده است.</p>
        : <ul className={styles.products} aria-label="محصولات و مراحل خرید">
          {data.products.map(product => <li className={styles.product} key={product.productId}>
            <h3 dir="auto">{data.publicLinks[product.productId] ? <Link className="sa-link" href={data.publicLinks[product.productId]}>{product.name}</Link> : product.name}</h3>
            <dl className={styles.stages}>
              {STAGES.map(([key, label]) => <div key={key} className={key === 'paidInvoices' ? styles.paid : ''}>
                <dt>{label}</dt>
                <dd>{formatNumber.format(product[key])}</dd>
              </div>)}
            </dl>
          </li>)}
        </ul>)}
    </div>
    {(page > 1 || data?.hasMore) && <nav className={styles.pager} aria-label="صفحه‌بندی گزارش">
      <button className="btn btn-secondary" type="button" disabled={page === 1} onClick={() => setCursor({ days, page: page - 1 })}>قبلی</button>
      <span aria-live="polite">صفحهٔ {formatNumber.format(page)}</span>
      <button className="btn btn-secondary" type="button" disabled={!data?.hasMore} onClick={() => setCursor({ days, page: page + 1 })}>بعدی</button>
    </nav>}
  </section>
}
