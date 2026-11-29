'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { HOSTING_ATTENTION, type HostingAttentionItem, type HostingAttentionKind, type HostingAttentionPage, type HostingAttentionReason } from '@/modules/hosting/domain/operations-attention'
import { HOSTING_RENEWAL_HORIZON_DAYS } from '@/modules/hosting/domain/services'
import { Notice, Pager, fa, faDate } from '../../store/shared'

const label: Record<HostingAttentionKind, string> = {
  DUE: 'نزدیک به سررسید',
  RENEWAL_FAILED: 'تمدید ناموفق',
  PROVISIONING: 'در انتظار راه‌اندازی',
}
const reason: Record<HostingAttentionReason, string> = {
  DUE_SOON: 'سررسید در ' + fa(HOSTING_RENEWAL_HORIZON_DAYS) + ' روز آینده است.',
  OVERDUE: 'سررسید دوره گذشته است.',
  WALLET_RENEWAL_FAILED: 'تمدید خودکار از کیف پول برای دورهٔ فعلی انجام نشد.',
  PAID_RENEWAL_FAILED: 'فاکتور پرداخت شده و اجرای تمدید دورهٔ فعلی ناموفق بوده است.',
  PROVISIONING_FAILED: 'ساخت سرویس ناموفق بوده است.',
  PROVISIONING_BLOCKED: 'ساخت به‌علت تغییر دسترسی یا اتصال متوقف شده است.',
  PROVISIONING_UNCERTAIN: 'نتیجهٔ ساخت از ارائه‌دهنده هنوز قطعی نیست.',
  PROVISIONING_QUEUED: 'درخواست ساخت در صف ارائه‌دهنده است.',
  PROVISIONING_RUNNING: 'درخواست ساخت در حال اجراست.',
  MANUAL_DELIVERY: 'سرویس در انتظار تحویل توسط کارشناس است.',
  AWAITING_PROVISIONING: 'ساخت خودکار هنوز شروع نشده است.',
}
const actions: Record<string, string> = {
  CREATE: 'ساخت سرویس', PROVISION: 'ساخت سرویس', DELIVER: 'تحویل سرویس',
  RENEW: 'تمدید', SUSPEND: 'تعلیق', UNSUSPEND: 'رفع تعلیق', TERMINATE: 'حذف',
  TRAFFIC: 'ترافیک اضافه', UPGRADE: 'ارتقای پلن', NOTE: 'به‌روزرسانی',
  START: 'روشن کردن', STOP: 'خاموش کردن فوری', SHUTDOWN: 'خاموش کردن امن', REBOOT: 'راه‌اندازی مجدد',
}
const states: Record<string, string> = {
  QUEUED: 'در صف', WAITING: 'در انتظار', PENDING: 'در انتظار نتیجه',
  RUNNING: 'در حال اجرا', UNKNOWN: 'نامشخص', BLOCKED: 'متوقف',
  FAILED: 'ناموفق', DONE: 'انجام شد',
}

function AttentionRow({ item, kind }: { item: HostingAttentionItem; kind: HostingAttentionKind }) {
  const lastAction = item.lastAction
  return <li className="hx-attention-item">
    <div>
      <h3>{item.label}</h3>
      <p className="sa-hint">{item.hostname ? <bdi dir="ltr">{item.hostname}</bdi> : <>سرویس <bdi>{fa(item.id)}</bdi></>}</p>
      <p>{reason[item.reason]}</p>
    </div>
    <dl>
      <div>
        <dt>{kind === 'DUE' ? 'سررسید' : kind === 'RENEWAL_FAILED' ? 'زمان خطا' : 'زمان ثبت سرویس'}</dt>
        <dd><time dateTime={item.issueAt}>{faDate(item.issueAt, kind !== 'DUE')}</time></dd>
      </div>
      {kind === 'RENEWAL_FAILED' && item.dueAt && <div>
        <dt>سررسید دوره</dt>
        <dd><time dateTime={item.dueAt}>{faDate(item.dueAt)}</time></dd>
      </div>}
      <div>
        <dt>آخرین اقدام</dt>
        <dd>{lastAction
          ? <>{actions[lastAction.kind] || 'عملیات سرویس'} · {states[lastAction.status] || 'ثبت‌شده'} <time dateTime={lastAction.at}>{faDate(lastAction.at, true)}</time></>
          : 'هنوز اقدامی ثبت نشده است'}</dd>
      </div>
    </dl>
    <Link className="btn btn-ghost" href={`/admin/hosting/services?serviceId=${item.id}`} aria-label={`پیگیری سرویس ${item.label}`}>پیگیری سرویس</Link>
  </li>
}

export default function AttentionDesk({ revision }: { revision: number }) {
  const [kind, setKind] = useState<HostingAttentionKind>('DUE')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<HostingAttentionPage>()
  const [failure, setFailure] = useState<{ key: string; message: string }>()
  const key = `${kind}:${page}:${revision}`
  const [loaded, setLoaded] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ attention: kind, page: String(page) })
    fetch('/api/admin/hosting/operations?' + query, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) {
          const body = await response.json().catch(() => null)
          throw new Error(body?.error || 'صف عملیات دریافت نشد.')
        }
        return response.json() as Promise<HostingAttentionPage>
      }).then(body => {
        if (!controller.signal.aborted) { setResult(body); setLoaded(key) }
      }).catch((error: Error) => {
        if (!controller.signal.aborted) setFailure({ key, message: error.message || 'ارتباط با سرور برقرار نشد.' })
      })
    return () => controller.abort()
  }, [key, kind, page])

  const data = loaded === key ? result : undefined
  const error = failure?.key === key && loaded !== key ? failure.message : ''
  return <section className="sa-card hx-attention" aria-labelledby="hosting-attention-title" aria-busy={!data && !error}>
    <header className="sa-card-head">
      <div><h2 id="hosting-attention-title">سرویس‌های نیازمند پیگیری</h2><p className="sa-hint">سررسیدها، تمدیدهای ناموفق و سفارش‌های معطل راه‌اندازی</p></div>
      {data && <p className="sa-hint">آخرین بررسی <time dateTime={data.checkedAt}>{faDate(data.checkedAt, true)}</time></p>}
    </header>
    <div role="group" aria-label="نوع پیگیری" className="hx-attention-filter">
      {HOSTING_ATTENTION.map(value => <button key={value} type="button" className={kind === value ? 'btn btn-primary' : 'btn btn-ghost'}
        aria-pressed={kind === value} onClick={() => { setKind(value); setPage(1) }}>
        {label[value]}{result && <strong>{fa(result.counts[value])}</strong>}
      </button>)}
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {!data && !error && <p className="sa-hint" role="status">در حال دریافت صف سرویس‌ها…</p>}
    {data && (data.items.length
      ? <ul className="hx-attention-list">{data.items.map(item => <AttentionRow key={item.id} item={item} kind={kind} />)}</ul>
      : <p className="hx-attention-empty" role="status">موردی در این صف نیست.</p>)}
    {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
  </section>
}
