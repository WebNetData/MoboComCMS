'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import PlatformPurchase from './PlatformPurchase'
import PlatformHistory from './PlatformHistory'
import { PLATFORM_PRODUCT_SLUG } from '@/modules/repository/domain/platform-plan'
import { isHostedDeliveryView, type HostedDeliveryView } from '@/modules/repository/domain/hosted-delivery'

type License = {
  id: number
  key: string
  product: string
  slug: string
  status: 'ACTIVE' | 'REVOKED'
  siteLimit: number
  updatesUntil: string
  createdAt: string
  hostedDelivery?: HostedDeliveryView | null
  sites: { site: string; active: boolean }[]
}

const date = (iso: string) => new Date(iso).toLocaleDateString('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' })
const MAX_INT32 = 2147483647
const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isCanonicalISO = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
const isLicense = (value: unknown): value is License => {
  if (!value || typeof value !== 'object') return false
  const license = value as Record<string, unknown>
  if (!Number.isInteger(license.id) || (license.id as number) < 1 || (license.id as number) > MAX_INT32) return false
  if (!isNonEmptyString(license.key) || !isNonEmptyString(license.product) || !isNonEmptyString(license.slug)) return false
  if (license.status !== 'ACTIVE' && license.status !== 'REVOKED') return false
  if (!Number.isInteger(license.siteLimit) || (license.siteLimit as number) < 0 || (license.siteLimit as number) > MAX_INT32) return false
  if (!isCanonicalISO(license.createdAt) || (license.updatesUntil !== '' && !isCanonicalISO(license.updatesUntil))) return false
  if (license.hostedDelivery != null && !isHostedDeliveryView(license.hostedDelivery)) return false
  return Array.isArray(license.sites) && license.sites.every((site) => {
    if (!site || typeof site !== 'object') return false
    const item = site as Record<string, unknown>
    return isNonEmptyString(item.site) && typeof item.active === 'boolean'
  })
}

function AccountLicenses() {
  const [rows, setRows] = useState<License[] | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [copied, setCopied] = useState('')
  const [historyRevision, setHistoryRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [releasing, setReleasing] = useState(false)
  const mounted = useRef(false)
  const generation = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const releaseLock = useRef(false)

  const load = useCallback(async () => {
    if (!mounted.current) return
    const currentGeneration = ++generation.current
    controller.current?.abort()
    const nextController = new AbortController()
    controller.current = nextController
    setRows(null)
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/repo/mine', { cache: 'no-store', signal: nextController.signal })
      if (!response.ok) throw new Error('license-read-failed')
      const payload: unknown = await response.json().catch(() => null)
      if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { licenses?: unknown }).licenses) || !(payload as { licenses: unknown[] }).licenses.every(isLicense)) throw new Error('invalid-license-response')
      if (nextController.signal.aborted || !mounted.current || generation.current !== currentGeneration) return
      setRows((payload as { licenses: License[] }).licenses)
    } catch (caught) {
      if (nextController.signal.aborted || !mounted.current || generation.current !== currentGeneration) return
      setRows(null)
      setError(caught instanceof Error && caught.message === 'invalid-license-response' ? 'پاسخ لایسنس‌ها معتبر نیست؛ دوباره تلاش کنید.' : 'دریافت لایسنس‌ها ناموفق بود؛ دوباره تلاش کنید.')
    } finally {
      if (mounted.current && generation.current === currentGeneration) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
      generation.current += 1
      controller.current?.abort()
      controller.current = null
    }
  }, [load])

  async function release(l: License, site: string) {
    if (!mounted.current || releaseLock.current) return
    releaseLock.current = true
    try {
      if (!window.confirm(`لایسنس از «${site}» برداشته شود؟`)) return
      setReleasing(true)
      setActionError('')
      try {
        const response = await fetch('/api/repo/mine', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'release-site', licenseId: l.id, site }) })
        const result: unknown = await response.json().catch(() => null)
        if (!mounted.current) return
        if (!response.ok) setActionError('درخواست برداشتن لایسنس پذیرفته نشد؛ وضعیت فعلی را بررسی کنید.')
        else if (!result || typeof result !== 'object' || !('ok' in result) || result.ok !== true) setActionError('نتیجهٔ برداشتن لایسنس مشخص نیست؛ پیش از تصمیم جدید وضعیت فعلی لایسنس‌ها را بررسی کنید.')
      } catch {
        if (!mounted.current) return
        setActionError('نتیجهٔ برداشتن لایسنس مشخص نیست؛ پیش از تصمیم جدید وضعیت فعلی لایسنس‌ها را بررسی کنید.')
      }
      if (mounted.current) await load()
    } finally {
      releaseLock.current = false
      if (mounted.current) setReleasing(false)
    }
  }

  async function copy(key: string) { try { await navigator.clipboard.writeText(key); setCopied(key); setTimeout(() => setCopied(''), 2000) } catch { /* the key is visible to copy by hand */ } }
  return <div className="pr-portal" dir="rtl">
    <header className="pr-head"><div><h1>لایسنس‌های من</h1><p>اشتراک پایه، افزونه‌ها و قالب‌های خریداری‌شده</p></div><Link href="/repository" className="btn btn-ghost">فروشگاه افزونه‌ها</Link></header>
    <PlatformPurchase onPurchased={() => { void load(); setHistoryRevision(value => value + 1) }} />
    <PlatformHistory revision={historyRevision} />
    <div className="pr-actions"><button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading || releasing} aria-busy={loading}>دریافت دوبارهٔ لایسنس‌ها</button></div>
    {error && <div className="dash-card" role="alert">{error}</div>}
    {actionError && <div className="dash-card" role="alert">{actionError}</div>}
    {!rows && !error && <div className="dt-skeleton" role="status" aria-label="در حال بارگذاری" aria-busy="true"><i /><i /></div>}
    {rows && !rows.length && <div className="dt-empty"><b>هنوز لایسنسی ندارید</b><span>کلید افزونه‌ها و قالب‌هایی که از مخزن می‌خرید، با سایت‌هایی که رویشان فعال است، این‌جا می‌آید.</span><Link href="/repository" className="btn btn-primary">دیدن مخزن افزونه و قالب</Link></div>}
    {(rows ?? []).map((l) => <section key={l.id} className="dash-card">
      <div className="dash-card-head"><div><h2>{l.product}</h2><p>خرید {date(l.createdAt)} · به‌روزرسانی تا {l.updatesUntil ? date(l.updatesUntil) : 'همیشه'} {l.status !== 'ACTIVE' && <b className="error-text"> · باطل‌شده</b>}</p></div></div>
      <div className="pr-actions"><code dir="ltr" style={{ overflowWrap: 'anywhere' }}>{l.key}</code><button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy(l.key)}>{copied === l.key ? 'کپی شد ✓' : 'کپی'}</button>
        {l.status === 'ACTIVE' && l.slug !== PLATFORM_PRODUCT_SLUG && <a className="btn btn-ghost btn-sm" href={`/api/repo/mine/download?license=${l.id}`}>دانلود آخرین نسخه (zip)</a>}</div>
      <p className="sa-hint">{l.slug === PLATFORM_PRODUCT_SLUG ? 'این اشتراک مجوز استفادهٔ یک سایت است؛ فایل نصب هسته از فروشگاه افزونه‌ها ارائه نمی‌شود.' : 'در پنل مدیریت سایتتان: «مخزن افزونه و قالب» ← وارد کردن کلید ← نصب.'}</p>
      {l.hostedDelivery && <div>
        <h3>تحویل سایت میزبانی‌شده</h3>
        {l.hostedDelivery.delivered ? <p>آخرین تحویل <bdi>{l.hostedDelivery.delivered.site}</bdi> · {date(l.hostedDelivery.delivered.at)}</p> : <p>در انتظار ثبت تحویل توسط موبوکام</p>}
        {l.hostedDelivery.delivered && l.hostedDelivery.activeSite !== l.hostedDelivery.delivered.site && <p>دامنهٔ فعال با آخرین تحویل مطابقت ندارد. برای پیگیری با پشتیبانی تماس بگیرید.</p>}
        <Link href="/dashboard/tickets" className="btn btn-ghost btn-sm">پیگیری تحویل در پشتیبانی</Link>
      </div>}
      <ul className="pr-campaigns">{l.sites.filter((s) => s.active).map((s) => <li key={s.site} className="pr-campaign"><span dir="ltr">{s.site}</span><button type="button" className="btn btn-ghost btn-sm" disabled={releasing} onClick={() => void release(l, s.site)}>برداشتن از این سایت</button></li>)}
        {!l.sites.some((s) => s.active) && <li className="pr-empty">روی هیچ سایتی فعال نیست ({l.siteLimit ? `${l.siteLimit.toLocaleString('fa-IR')} سایت مجاز` : 'نامحدود'}).</li>}</ul>
    </section>)}
  </div>
}

export default function LicensesDashboard() {
  const { data: session, status } = useSession()
  const user = session?.user
  const id = user && 'id' in user ? user.id : null
  const account = typeof id === 'string' || typeof id === 'number' ? String(id) : ''
  if (status === 'loading') return <div className="pr-portal"><p role="status">در حال دریافت حساب…</p></div>
  if (status !== 'authenticated' || !/^[1-9]\d{0,9}$/.test(account) || Number(account) > 2147483647) return <div className="pr-portal"><p role="status">برای دیدن لایسنس‌ها و رسیدها وارد حساب شوید.</p></div>
  return <AccountLicenses key={account} />
}
