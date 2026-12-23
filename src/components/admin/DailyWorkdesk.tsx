'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { useI18n } from '@/i18n/LocaleProvider'
import { FOLLOW_UP_QUEUE_PATH } from '@/modules/livechat/domain/crm-follow-up-queue'
import type { WorkdeskItem as Item, WorkdeskQueue as Queue } from '@/modules/reporting/server/workdesk'
import type { ImmediateActions } from '@/modules/reporting/domain/immediate-actions'
import { adminWidgetMemberId } from '@/modules/account/domain/admin-widget-layout'
import { formatMoney } from '@/shared/money'
import op from './Operations.module.css'
import styles from './daily-workdesk.module.css'
import WorkdeskImmediate from './WorkdeskImmediate'

type Payload = { memberId: number; queues: Queue[]; immediate: ImmediateActions }

const queueLabels = {
  store: { fa: 'سفارش‌های تازه', en: 'New store orders', icon: 'bag' },
  forms: { fa: 'درخواست‌های باز', en: 'Open form requests', icon: 'file' },
  support: { fa: 'تیکت‌های باز', en: 'Open support tickets', icon: 'ticket' },
  crm: { fa: 'پیگیری‌های من', en: 'My customer follow-ups', icon: 'user' },
  sales: { fa: 'فروش خالص امروز', en: 'Today’s net sales', icon: 'bag' },
  delivery: { fa: 'تحویل‌های نیازمند پیگیری', en: 'Deliveries awaiting attention', icon: 'clock' },
  response: { fa: 'مهلت پاسخ نخست تیکت‌ها', en: 'Ticket first response deadlines', icon: 'ticket' },
  journal: { fa: 'انتشارهای باقی‌ماندهٔ امروز', en: 'Scheduled later today', icon: 'file' },
} as const

const dueLabels = {
  overdue: { fa: 'عقب‌افتاده', en: 'Overdue' },
  today: { fa: 'امروز', en: 'Today' },
  upcoming: { fa: 'آینده', en: 'Upcoming' },
} as const

const duePeriods = ['overdue', 'today', 'upcoming'] as const
const numberLocales = { fa: 'fa-IR', en: 'en-US' } as const
const dueDates = {
  fa: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'short', timeZone: 'Asia/Tehran' }),
  en: new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeZone: 'Asia/Tehran' }),
}
const updateDates = {
  fa: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' }),
  en: new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' }),
}

function WorkItem({ item, crm, lang }: { item: Item; crm: boolean; lang: 'fa' | 'en' }) {
  const date = item.dueDay || item.dueAt || item.updatedAt
  const timestamp = new Date(date)
  const fa = lang === 'fa'
  return <li><Link href={item.href} className={styles.item}>
    <strong dir="auto">{item.title}</strong>
    {item.detail && <small className={styles.detail} dir="auto">{item.detail}</small>}
    <small className={styles.metadata}>
      {!Number.isNaN(timestamp.getTime()) && <span>
        <span>{item.dueDay || item.dueAt ? (fa ? 'موعد' : 'Scheduled for') : (fa ? 'آخرین تغییر' : 'Updated')}</span>
        <time dateTime={date}><bdi>{(item.dueDay ? dueDates : updateDates)[lang].format(timestamp)}</bdi></time>
      </span>}
      {!crm && item.assigneeId && <span>
        <span>{fa ? 'مسئول' : 'Assigned'}</span><bdi dir="ltr">#{item.assigneeId.toLocaleString(numberLocales[lang])}</bdi>
      </span>}
    </small>
  </Link></li>
}

function QueueCard({ queue, lang }: { queue: Queue; lang: 'fa' | 'en' }) {
  const label = queueLabels[queue.key]
  const fa = lang === 'fa'
  const crm = queue.key === 'crm'
  const due = queue.due
  const href = crm ? FOLLOW_UP_QUEUE_PATH : queue.href
  return <section className={styles.queue} data-queue={queue.key} aria-labelledby={`workdesk-queue-${queue.key}`}>
    <header className={styles.queueHeader}>
      <span className={styles.queueIcon}><Icon name={label.icon} size={20} /></span>
      <h3 id={`workdesk-queue-${queue.key}`}>{label[lang]}</h3>
      {queue.available && <bdi className={styles.count}>{(queue.count ?? 0).toLocaleString(numberLocales[lang])}</bdi>}
    </header>
    {due && <dl className={styles.due}>
      {duePeriods.map((period) => <div key={period} data-period={period} data-active={due[period] > 0}>
        <dt>{dueLabels[period][lang]}</dt><dd><bdi>{due[period].toLocaleString(numberLocales[lang])}</bdi></dd>
      </div>)}
    </dl>}
    {!queue.available
      ? <p className={`${styles.queueState} ${styles.warning}`} data-state="unavailable">
        <Icon name="clock" size={18} />{fa ? 'اطلاعات این صف فعلاً در دسترس نیست.' : 'This queue could not be read right now.'}
      </p>
      : queue.totals?.length
        ? <dl className={styles.due}>{queue.totals.map(total => <div key={total.currency}>
          <dt><bdi>{total.currency}</bdi></dt><dd><bdi>{formatMoney(total.net, total.currency, numberLocales[lang])}</bdi></dd>
        </div>)}</dl>
      : queue.items?.length
        ? <ul className={styles.items} role="list">
          {queue.items.map((item) => <WorkItem item={item} crm={crm} lang={lang} key={item.id} />)}
        </ul>
        : <p className={styles.queueState} data-state="empty">
          <Icon name="check" size={18} />{fa ? 'موردی در صف نیست.' : 'Nothing in this queue.'}
        </p>}
    {href && <Link className={`btn btn-ghost ${styles.allLink}`} href={href}>
      {crm ? (fa ? 'مشاهدهٔ پیگیری‌ها' : 'View follow-ups') : (fa ? 'مشاهدهٔ جزئیات' : 'View details')}<Icon name="arrow" className={styles.arrow} size={17} />
    </Link>}
  </section>
}

export default function DailyWorkdesk() {
  const { data } = useSession()
  const memberId = adminWidgetMemberId(data?.user)
  return memberId ? <AccountWorkdesk key={memberId} memberId={memberId} /> : null
}

function AccountWorkdesk({ memberId }: { memberId: number }) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const [data, setData] = useState<Payload | null>(null)
  const [filter, setFilter] = useState<'all' | 'open' | 'offline'>('all')
  const [updated, setUpdated] = useState<Date>()
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const request = useRef<AbortController | null>(null)
  const load = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setError(false)
    try {
      const response = await fetch('/api/admin/workdesk', { cache: 'no-store', signal: controller.signal })
      if (!response.ok) throw new Error('workdesk unavailable')
      const next = await response.json() as Payload
      if (next?.memberId !== memberId || !Array.isArray(next.queues) || !Array.isArray(next.immediate?.items)) {
        throw new Error('workdesk list unavailable')
      }
      if (!controller.signal.aborted) { setData(next); setUpdated(new Date()) }
    } catch { if (!controller.signal.aborted) setError(true) }
    finally { if (!controller.signal.aborted) setLoading(false) }
  }, [memberId])
  useEffect(() => { void load(); return () => request.current?.abort() }, [load])
  const queues = data?.queues.filter((queue) => queue.available || queue.reason === 'unavailable') || []
  const open = queues.filter(queue => queue.available && ((queue.count ?? 0) > 0 || queue.items?.length || queue.totals?.length))
  const offline = queues.filter(queue => !queue.available)
  const visible = filter === 'all' ? queues : filter === 'open' ? open : offline
  const immediate = data?.immediate
  const hasImmediate = immediate && (immediate.items.length > 0 || immediate.incomplete)
  if (!loading && !error && queues.length === 0 && !hasImmediate) return null

  return <section className={`card mb-6 ${styles.desk}`} aria-labelledby="daily-workdesk-title">
    <header className={styles.header}>
      <h2 id="daily-workdesk-title">{fa ? 'مرکز فرماندهی مدیریت' : 'Operations center'}</h2>
      <button type="button" className={`btn btn-ghost ${styles.refresh}`} onClick={() => { if (!loading) void load() }} aria-disabled={loading}>
        <Icon name="activity" size={17} />
        {error ? (fa ? 'تلاش دوباره' : 'Retry') : (fa ? 'به‌روزرسانی' : 'Refresh')}
      </button>
    </header>
    {error && <p className={`${styles.queueState} ${styles.warning}`} role="status" data-state="error">
      <Icon name="clock" size={18} />{fa ? 'دریافت صف‌ها ناموفق بود.' : 'Could not load work queues.'}
    </p>}
    {loading && <p className={styles.queueState} role="status" data-state="loading">
      <Icon name="clock" size={18} />{fa ? 'در حال بارگذاری…' : 'Loading…'}
    </p>}
    {!loading && !error && immediate && <WorkdeskImmediate actions={immediate} lang={fa ? 'fa' : 'en'} />}
    {!loading && !error && queues.length > 0 && <div className={op.panel}>
      <div className={op.head}><strong>{fa ? 'کارهای امروز' : 'Today’s work'}</strong>
        {updated && <small>{fa ? 'آخرین دریافت' : 'Refreshed'} <time dateTime={updated.toISOString()}>{updated.toLocaleTimeString(fa ? 'fa-IR' : 'en', {hour:'2-digit', minute:'2-digit'})}</time></small>}
      </div>
      <dl className={op.stats}>{[[fa ? 'صف‌های دارای کار' : 'With work',open.length],[fa ? 'صف‌های خالی' : 'Empty',queues.length-open.length-offline.length],[fa ? 'دریافت ناموفق' : 'Unavailable',offline.length]].map(([name,n]) =>
        <div key={name}><dt>{name}</dt><dd>{n.toLocaleString(fa ? 'fa-IR' : 'en')}</dd></div>)}</dl>
      <div className={op.controls} role="group" aria-label={fa ? 'نمایش صف‌ها' : 'Filter queues'}>
        {(['all','open','offline'] as const).map((key,i) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
          {(fa ? ['همهٔ صف‌ها','دارای کار','نیازمند بررسی اتصال'] : ['All queues','With work','Unavailable'])[i]}</button>)}
      </div>
      {!visible.length && <p role="status">{fa ? 'صفی با این وضعیت وجود ندارد.' : 'No matching queues.'}</p>}
    </div>}
    {!loading && !error && visible.length > 0 && <div className={styles.queues}>
      {visible.map((queue) => <QueueCard queue={queue} lang={fa ? 'fa' : 'en'} key={queue.key} />)}
    </div>}
  </section>
}
