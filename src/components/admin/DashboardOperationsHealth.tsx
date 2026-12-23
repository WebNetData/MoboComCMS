'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import { adminWidgetMemberId } from '@/modules/account/domain/admin-widget-layout'
import type { DashboardOperationsResponse as Snapshot } from '@/modules/operations/domain/queue-health'

const refreshEvery = 45_000
const endpoint = '/api/admin/performance?view=dashboard'
const labels = {
  ready: ['آمادهٔ اجرا', 'Ready'],
  scheduled: ['زمان‌بندی‌شده', 'Scheduled'],
  running: ['در حال اجرا', 'Running'],
  stalled: ['با قفل قدیمی', 'With stale locks'],
  failed: ['ناموفق', 'Failed'],
  shared: ['کش مشترک در اتصال است', 'Shared cache connected'],
  fallback: ['کش مشترک در دسترس نیست؛ حافظهٔ محلی فعال است.', 'Shared cache unavailable. Local memory is active.'],
  local: ['کش در حافظهٔ همین نمونه', 'Local cache'],
  unknown: ['وضعیت کش نامشخص است.', 'Cache status is unavailable.'],
} as const
const times = [new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }), new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'short' })]
const numbers = [new Intl.NumberFormat('fa-IR'), new Intl.NumberFormat('en-US')]
const keys = ['ready', 'scheduled', 'running', 'stalled', 'failed'] as const
const storageLabels = {
  site: ['فایل‌های سایت', 'Site files'],
  downloads: ['فایل‌های دانلود', 'Download files'],
  backups: ['فضای پشتیبان', 'Backup storage'],
} as const
const databaseLabels = {
  ready: ['آماده', 'Ready'],
  unavailable: ['در دسترس نیست', 'Unavailable'],
  unknown: ['پاسخ به‌موقع دریافت نشد', 'Check timed out'],
} as const
const backupLabels = {
  available: ['فایل اخیر موجود است', 'Recent archive present'],
  disabled: ['خودکار غیرفعال است', 'Automatic backup disabled'],
  failed: ['آخرین عملیات ناموفق', 'Last operation failed'],
  running: ['در حال اجرا', 'Running'],
  stale: ['فایل اخیر تأیید نشده است', 'Recent archive not verified'],
  unconfigured: ['نیازمند تنظیم', 'Needs configuration'],
  unavailable: ['وضعیت در دسترس نیست', 'Status unavailable'],
} as const
const storageAreas = ['site', 'downloads', 'backups'] as const
const percent = [new Intl.NumberFormat('fa-IR', { style: 'percent' }), new Intl.NumberFormat('en-US', { style: 'percent' })]

async function readHealth(memberId: number, signal: AbortSignal): Promise<Snapshot | 'denied'> {
  const response = await fetch(endpoint, { signal, cache: 'no-store' })
  if (response.status === 401 || response.status === 403) return 'denied'
  if (!response.ok) throw Error('dashboard health unavailable')
  const snapshot: Snapshot = await response.json()
  return snapshot.memberId === memberId ? snapshot : 'denied'
}

function watchHealth(memberId: number, onResult: (next: Snapshot | 'denied') => void, onError: () => void) {
  let active: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let denied = false

  function check() {
    if (disposed || active || denied || document.visibilityState !== 'visible') return
    clearTimeout(timer)
    const request = new AbortController()
    active = request
    const deadline = setTimeout(() => request.abort(), 8000)
    void readHealth(memberId, request.signal).then(next => {
      if (disposed) return
      denied = next === 'denied'
      onResult(next)
    }, () => {
      if (!disposed) onError()
    }).finally(() => {
      clearTimeout(deadline)
      active = undefined
      if (!disposed && !denied) timer = setTimeout(check, refreshEvery)
    })
  }

  check()
  document.addEventListener('visibilitychange', check)
  return () => {
    disposed = true
    active?.abort()
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', check)
  }
}

function ServiceSummary({ snapshot, lang }: { snapshot: Snapshot; lang: 0 | 1 }) {
  const fa = lang === 0
  const { database, cache, backup, storage } = snapshot
  return <>
    <dl className="ao-health-counts">
      <div data-attention={database !== 'ready'}>
        <dt>{fa ? 'پایگاه داده' : 'Database'}</dt>
        <dd>{databaseLabels[database][lang]}</dd>
      </div>
      <div data-attention={cache === 'fallback' || cache === 'unknown'}>
        <dt>{fa ? 'کش' : 'Cache'}</dt>
        <dd>{labels[cache][lang]}</dd>
      </div>
      <div data-attention={backup.status === 'failed' || backup.status === 'stale' || backup.status === 'unavailable'}>
        <dt>{fa ? 'پشتیبان‌گیری' : 'Backups'}</dt>
        <dd>{backupLabels[backup.status][lang]}</dd>
        {backup.latestAt && <dd>{fa ? 'آخرین بکاپ ثبت‌شده' : 'Last recorded backup'}{' '}
          <time dateTime={backup.latestAt}>{times[lang].format(new Date(backup.latestAt))}</time>
        </dd>}
        {backup.restoreTest !== 'unknown' && <dd>{backup.restoreTest === 'passed'
          ? (fa ? 'آزمون ثبت‌شدهٔ بازیابی موفق' : 'Recorded restore test passed')
          : (fa ? 'آزمون ثبت‌شدهٔ بازیابی ناموفق' : 'Recorded restore test failed')}</dd>}
      </div>
    </dl>
    <div className="ao-health-group">
      <h3>{fa ? 'فضای ذخیره‌سازی' : 'Storage'}</h3>
      <dl className="ao-health-counts">{storageAreas.map(area => {
        const reading = storage[area]
        return <div key={area}>
          <dt>{storageLabels[area][lang]}</dt>
          <dd>{reading.state === 'available'
            ? <><bdi>{percent[lang].format(reading.usedPercent / 100)}</bdi> {fa ? 'مصرف‌شده' : 'used'}</>
            : reading.state === 'missing' ? (fa ? 'محل ذخیره موجود نیست' : 'Storage location missing')
              : (fa ? 'اطلاعات در دسترس نیست' : 'Reading unavailable')}</dd>
        </div>
      })}</dl>
    </div>
  </>
}

function QueueSummary({ snapshot, lang }: { snapshot: Snapshot; lang: 0 | 1 }) {
  const { queue } = snapshot
  if (!queue) return <p>{lang === 0 ? 'وضعیت صف فعلاً در دسترس نیست.' : 'Queue status is unavailable.'}</p>
  return <>
    <dl className="ao-health-counts">
      {keys.map(key => <div key={key} data-attention={(key === 'failed' || key === 'stalled') && queue[key] > 0}>
        <dt>{labels[key][lang]}</dt><dd>{numbers[lang].format(queue[key])}</dd>
      </div>)}
    </dl>
    {queue.oldestReadyAt && <p className="muted">{lang === 0 ? 'قدیمی‌ترین کار آماده از' : 'Oldest ready job since'}{' '}
      <time dateTime={queue.oldestReadyAt}>{times[lang].format(new Date(queue.oldestReadyAt))}</time>
    </p>}
  </>
}

function AccountOperationsHealth({ fa, memberId }: { fa: boolean; memberId: number }) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading')
  const [refresh, setRefresh] = useState(0)
  const lang = fa ? 0 : 1

  useEffect(() => watchHealth(memberId, next => {
    setSnapshot(next === 'denied' ? undefined : next)
    setState(next === 'denied' ? 'denied' : 'ready')
  }, () => setState('error')), [memberId, refresh])

  if (state === 'denied') return null
  return <section className="card ao-operations-health" aria-labelledby="ao-operations-health">
    <header className="ao-health-heading">
      <h2 id="ao-operations-health">{fa ? 'سلامت سرویس‌ها و پردازش‌ها' : 'Service and processing health'}</h2>
      <Link href="/admin/monitoring#monitoring-actions-title">{fa ? 'جزئیات پایش' : 'Monitoring details'}</Link>
    </header>
    {snapshot && <>
      <ServiceSummary snapshot={snapshot} lang={lang} />
      <div className="ao-health-group">
        <header className="ao-health-heading">
          <h3>{fa ? 'صف پردازش' : 'Job queue'}</h3>
          <Link href="/admin/monitoring#monitoring-jobs">{fa ? 'مشاهدهٔ صف و خطاها' : 'View queue and errors'}</Link>
        </header>
        <QueueSummary snapshot={snapshot} lang={lang} />
      </div>
      <p className="muted">{fa ? 'آخرین بررسی' : 'Last checked'}{' '}
        <time dateTime={snapshot.observedAt}>{times[lang].format(new Date(snapshot.observedAt))}</time>
      </p>
    </>}
    <p role="status">{state === 'loading'
      ? (fa ? 'در حال دریافت وضعیت…' : 'Checking status…')
      : state === 'error' && (snapshot
        ? (fa ? 'به‌روزرسانی انجام نشد. مقادیر آخرین بررسی نمایش داده می‌شوند.' : 'Refresh failed. Showing the previous check.')
        : (fa ? 'وضعیت سرویس‌ها در دسترس نیست.' : 'Service health is unavailable.'))}</p>
    <button type="button" className="btn btn-ghost btn-sm" disabled={state === 'loading'} onClick={() => {
      setState('loading')
      setRefresh(value => value + 1)
    }}>{fa ? 'به‌روزرسانی وضعیت' : 'Refresh status'}</button>
  </section>
}

export default function DashboardOperationsHealth({ fa }: { fa: boolean }) {
  const { data } = useSession()
  const memberId = adminWidgetMemberId(data?.user)
  return memberId ? <AccountOperationsHealth key={memberId} fa={fa} memberId={memberId} /> : null
}
