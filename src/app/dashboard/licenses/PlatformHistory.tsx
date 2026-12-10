'use client'

import { useSession } from 'next-auth/react'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { parsePlatformHistoryResponse, type PlatformHistory as PlatformHistoryResponse } from '@/modules/repository/domain/platform-history'
import { toman, termDate } from './platform-purchase-client'
import styles from './platform-history.module.css'

type ViewState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'success'; data: PlatformHistoryResponse }
  | { key: string; status: 'error'; kind: 'error' | 'denied' | 'module' | 'invalid' }

type InnerProps = { ownerKey: string; revision: number }

function ownerKeyFromSession(session: ReturnType<typeof useSession>['data']): string | null {
  const user = session?.user
  if (!user) return null
  const id = 'id' in user ? user.id : null
  if (typeof id !== 'number' && typeof id !== 'string') return null
  const key = String(id)
  return /^[1-9]\d{0,9}$/.test(key) && Number(key) <= 2147483647 ? key : null
}

function InnerHistory({ ownerKey, revision }: InnerProps) {
  const [page, setPage] = useState(1)
  const [explicitRefresh, setExplicitRefresh] = useState(0)
  const [state, setState] = useState<ViewState | null>(null)
  const requestKey = `${ownerKey}:${page}:${revision}:${explicitRefresh}`

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setState({ key: requestKey, status: 'loading' })
    fetch(`/api/repo/platform/purchases?page=${page}`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) throw new Error('denied')
        if (response.status === 404) throw new Error('module')
        if (!response.ok) throw new Error('error')
        let raw: unknown
        try {
          raw = await response.json() as unknown
        } catch {
          throw new Error('invalid')
        }
        try {
          return parsePlatformHistoryResponse(raw, page)
        } catch {
          throw new Error('invalid')
        }
      })
      .then((data) => {
        if (active) setState({ key: requestKey, status: 'success', data })
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof DOMException && error.name === 'AbortError')) return
        const kind = error instanceof Error && (error.message === 'denied' || error.message === 'module' || error.message === 'invalid') ? error.message : 'error'
        setState({ key: requestKey, status: 'error', kind })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [ownerKey, page, revision, explicitRefresh, requestKey])

  const current = state?.key === requestKey ? state : null
  const data = current?.status === 'success' ? current.data : null
  const totalPages = data ? Math.max(1, Math.min(10000, Math.ceil(data.total / data.pageSize))) : 1
  const loading = !current || current.status === 'loading'

  return <section className="dash-card" aria-labelledby="platform-history-heading">
    <div className="dash-card-head">
      <div>
        <h2 id="platform-history-heading">تاریخچهٔ خرید و تمدید اشتراک</h2>
        <p>رسیدهای موفق قبلی، بدون تغییر در وضعیت فعلی اشتراک</p>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" disabled={loading} onClick={() => setExplicitRefresh((value) => value + 1)}>دریافت دوبارهٔ رسیدها</button>
    </div>

    {loading && <div className={styles.status} role="status" aria-busy="true">در حال دریافت رسیدهای ثبت‌شده…</div>}
    {current?.status === 'error' && <div className={styles.status} role="alert">
      {current.kind === 'denied' && 'دسترسی به رسیدهای اشتراک ممکن نیست.'}
      {current.kind === 'module' && 'تاریخچهٔ رسیدها در دسترس نیست.'}
      {current.kind === 'invalid' && 'پاسخ تاریخچهٔ رسیدها معتبر نیست.'}
      {current.kind === 'error' && 'دریافت رسیدهای ثبت‌شده انجام نشد.'}
    </div>}
    {data && data.rows.length === 0 && <div className={styles.status}>هنوز رسید موفقی برای نمایش ثبت نشده است.</div>}
    {data && data.rows.length > 0 && <>
      <p className="sa-hint">برای بررسی لغو اشتراک، شمارهٔ رسید را در <Link href="/dashboard/tickets">درخواست پشتیبانی</Link> بنویسید.</p>
      <ol className={styles.list} aria-label="رسیدهای خرید و تمدید">
        {data.rows.map((receipt) => <li key={receipt.id} className={styles.receipt}>
          <h3>رسید {receipt.id.toLocaleString('fa-IR')}</h3>
          <dl className={styles.details}>
            <div><dt>مبلغ</dt><dd>{toman(receipt.priceMinor)}</dd></div>
            <div><dt>نوع عملیات</dt><dd>{receipt.operation === 'BUY' ? 'خرید اشتراک' : 'تمدید اشتراک'}</dd></div>
            <div><dt>دوره</dt><dd>{receipt.months === 1 ? 'ماهانه' : 'سالانه'}</dd></div>
            <div><dt>تاریخ ثبت</dt><dd>{termDate(receipt.createdAt)}</dd></div>
            <div><dt>پایان دورهٔ ثبت‌شده</dt><dd>{termDate(receipt.entitlementUntil)}</dd></div>
          </dl>
          <details className={styles.tracking}>
            <summary className="btn btn-ghost btn-sm">شناسهٔ پیگیری</summary>
            <code dir="ltr">{receipt.requestId}</code>
          </details>
        </li>)}
      </ol>
      <nav className={styles.pager} aria-label="صفحه‌های تاریخچهٔ رسیدها">
        <button type="button" className="btn btn-ghost btn-sm" disabled={loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>قبلی</button>
        <span>صفحهٔ {page.toLocaleString('fa-IR')} از {totalPages.toLocaleString('fa-IR')}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={loading || page >= totalPages} onClick={() => setPage((value) => Math.min(10000, value + 1))}>بعدی</button>
      </nav>
    </>}
  </section>
}

export default function PlatformHistory({ revision }: { revision: number }) {
  const { data: session, status } = useSession()
  const ownerKey = ownerKeyFromSession(session)

  if (status === 'loading') return <section className="dash-card" aria-labelledby="platform-history-heading"><div className="dash-card-head"><h2 id="platform-history-heading">تاریخچهٔ خرید و تمدید اشتراک</h2></div><div className={styles.status} role="status">در حال بررسی حساب…</div></section>
  if (status !== 'authenticated' || !ownerKey) return <section className="dash-card" aria-labelledby="platform-history-heading"><div className="dash-card-head"><h2 id="platform-history-heading">تاریخچهٔ خرید و تمدید اشتراک</h2></div><div className={styles.status}>برای دیدن تاریخچهٔ رسیدها، وارد حساب شوید.</div></section>
  return <InnerHistory key={`${ownerKey}:${status}`} ownerKey={ownerKey} revision={revision} />
}
