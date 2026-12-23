'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import type { TransferCardHealth, TransferMonitor, TransferSourceHealth } from '@/modules/billing/domain/pay-transfer-operations'
import { api, money, date } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'
import o from './TransferOperations.module.css'
import CapacityPlanner from './CapacityPlanner'
import DeskHeader from './desk-header'
import SmsActivity from './sms-activity'
import { smsRejectionLabel } from '../sms-labels'
import SmsHeartbeat from './sms-heartbeat'
import { SmsDesk, SourceInsights } from './sms-insights'
import GatewayHealthChart from './gateway-health-chart'

const n = (value: number) => value.toLocaleString('fa-IR')
const latency = (value: number | null) => value === null ? 'داده کافی نیست' : `${(value / 1000).toLocaleString('fa-IR', { maximumFractionDigits: 1 })} ثانیه`
const healthLabels: Record<TransferSourceHealth['health'], string> = {
  NOT_READY: 'منبع آماده نیست',
  RECENT_VALID: 'پیام معتبر اخیر',
  REJECTIONS: 'رد پیام در دریافت اخیر',
  SILENT_BACKLOG: 'احتمال اختلال در دریافت',
  UNKNOWN: 'اتصال زنده نامشخص',
}

const cardStatus: Record<TransferCardHealth['state'], string> = {
  SMS_OFF: 'تأیید پیامکی خاموش است',
  NO_READY_SOURCE: 'منبع پیامکی آماده نیست',
  HEARTBEAT_STALE: 'پیام سلامت منابع نرسیده',
  CHECK_SMS: 'نیازمند بررسی دریافت پیامک',
  RECENT_MESSAGE: 'پیام بانکی معتبر اخیر',
  UNOBSERVED: 'شواهد دریافت کافی نیست',
}

function CardHealth({ report }: { report: NonNullable<TransferMonitor['cardHealth']> }) {
  return <section className={`${s.card} ${s.stack}`} aria-labelledby="pay-card-health-title">
    <h3 id="pay-card-health-title">وضعیت دریافت هر کارت</h3>
    <p className={s.muted}>وضعیت از پیامک‌های بانکی و پیام سلامت منابع به‌دست می‌آید. دسترسی مستقیم بانک در این گزارش سنجیده نمی‌شود.</p>
    {report.truncated && <p className={s.notice}>پوشش فهرست محدود است. برای منابع خارج از نمونه ممکن است شواهد کافی نباشد.</p>}
    {report.accounts.length ? <ul>
      {report.accounts.map(card => <li key={card.id}>{card.bankName} {card.cardLast4 && <>· پایان <bdi>{card.cardLast4}</bdi></>}
        {' · '}{cardStatus[card.state]}{card.rotationPaused && ' · گردش تازه متوقف است'}
      </li>)}
    </ul> : <p className={s.emptyState}>کارتی برای دریافت خودکار پیکربندی نشده است.</p>}
  </section>
}
const reviewLabels: Record<string, string> = {
  LATE_TRANSFER: 'واریز دیرهنگام', RECEIPT_REJECTED: 'رد رسید', INVOICE_ALREADY_SETTLED: 'فاکتور قبلاً تسویه شده',
  RECEIPT_AMOUNT_MISMATCH: 'مغایرت مبلغ رسید', PAY_PURCHASE_TIME_REQUIRED: 'نیاز به زمان اصلی واریز',
}

function MerchantHealth({ data }: { data: TransferMonitor['merchantHealth'] }) {
  const total = data.automatic + data.reviewed
  const rate = total ? (data.automatic / total).toLocaleString('fa-IR', { style: 'percent', maximumFractionDigits: 1 }) : '—'
  return <section className={`${s.card} ${s.stack}`} aria-labelledby="pay-merchant-health">
    <h3 id="pay-merchant-health">سلامت دریافت و تحویل سفارش</h3>
    <p className={s.muted}>سهم تأیید خودکار از دریافت‌های بانکی تأییدشدهٔ پذیرندگان در ۲۴ ساعت اخیر {rate}</p>
    <dl className={o.metrics}>
      <div><dt><Link href="/admin/mobocom-pay/payments?status=AUTO_BANK_DAY">تأیید خودکار</Link></dt><dd>{n(data.automatic)}</dd></div>
      <div><dt><Link href="/admin/mobocom-pay/payments?status=REVIEWED_BANK_DAY">تأیید پس از بررسی</Link></dt><dd>{n(data.reviewed)}</dd></div>
      <div data-attention={data.botUndelivered > 0}><dt><Link href="/admin/mobocom-pay/payments?status=BOT_UNDELIVERED">پرداخت‌شده، تحویل‌نشده به ربات</Link></dt><dd>{n(data.botUndelivered)}</dd></div>
    </dl>
    <h4>علت‌های پرتکرار پرونده‌های باز</h4>
    {data.reviewReasons.length ? <ul>{data.reviewReasons.map(reason => <li key={reason.code}>
      <Link href={'/admin/mobocom-pay/reconciliation?reason=' + encodeURIComponent(reason.code)}>{reviewLabels[reason.code] ?? reason.code}</Link> · {n(reason.count)}
    </li>)}</ul> : <p className={s.muted}>علتی برای پرونده‌های باز ثبت نشده است.</p>}
  </section>
}

function SmsSourceCard({ source, onSaved, lookup }: { source: TransferSourceHealth; onSaved: () => void; lookup: boolean }) {
  return <article className={o.source} id={`sms-${source.id}`} tabIndex={-1}>
    <div className={s.row}><h4>{source.label}</h4><span className={s.badge}>{healthLabels[source.health]}</span></div>
    <SourceInsights source={source} />
    <SmsActivity lookup={lookup} messages={source.recentMessages} source={source.connection.canConfigure ? { id: source.id, label: source.label } : undefined} />
    <dl className={o.facts}>
      <div><dt>آخرین پیام معتبر</dt><dd>{source.lastValidAt ? date(source.lastValidAt) : 'هنوز ثبت نشده'}</dd></div>
      <div><dt>آخرین دریافت ثبت‌شده</dt><dd>{source.lastReceivedAt ? date(source.lastReceivedAt) : 'هنوز پیامی ثبت نشده'}</dd></div>
      <div><dt>نتیجهٔ آخرین دریافت</dt><dd>{source.lastOutcome === 'VALID' ? 'قالب معتبر' : source.lastOutcome === 'REJECTED' ? 'رد شده' : source.lastOutcome === 'OTHER' ? 'بدون تطبیق مالی' : '—'}</dd></div>
      <div><dt>دریافت / رد در ۲۴ ساعت</dt><dd>{n(source.notices)} / {n(source.rejected)}</dd></div>
      <div><dt>تأخیر تحویل · صدک ۹۵</dt><dd>{latency(source.p95DeliveryMs)}</dd></div>
    </dl>
    <SmsHeartbeat key={`${source.id}:${source.connection.configVersion}`} source={source} onSaved={onSaved} />
    {source.reasons.length > 0 && <ul aria-label="علت‌های رد پیام در ۲۴ ساعت">
      {source.reasons.map(({ code, count }) => <li key={code}>{smsRejectionLabel(code)} · {n(count)}</li>)}
    </ul>}
    {source.affected > 0 && <Link href={`/admin/mobocom-pay/reconciliation?smsSource=${encodeURIComponent(source.id)}`} className={s.secondary}>
      بررسی دستی رسیدهای وابسته ({n(source.affected)})
    </Link>}
  </article>
}

export default function TransferMonitor() {
  const [lookup, setLookup] = useState('')
  const [data, setData] = useState<TransferMonitor | null>(null), [reload, setReload] = useState(0), [error, setError] = useState(''), [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    const query = lookup ? '?noticeId=' + encodeURIComponent(lookup) : ''
    api<TransferMonitor>('/api/admin/mobocom-pay/transfer-operations' + query, { signal: controller.signal }).then(d => { if (!controller.signal.aborted) setData(d) }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'دریافت وضعیت انجام نشد') }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload, lookup])
  useEffect(() => {
    if (!data || loading || error || lookup) return
    const target = location.hash.slice(1)
    if (data.sources.some(source => target === 'sms-' + source.id)) document.getElementById(target)?.focus()
  }, [data, loading, error, lookup])
  return <section className={s.stack}>
    <GatewayHealthChart />
    <section className={s.stack} aria-busy={loading}>
    <DeskHeader icon="activity" title="وضعیت دریافت‌های بانکی" description={<>۲۴ ساعت اخیر · {data ? `آخرین بازخوانی ${date(data.asOf)}` : 'در انتظار اطلاعات'}</>}>
      <button type="button" className={s.secondary} disabled={loading} onClick={() => setReload(v => v + 1)}>تازه‌سازی پایش</button>
    </DeskHeader>
    <ErrorNotice error={error} />
    {error && lookup && <button className={s.secondary} type="button" onClick={() => setLookup('')}>بازگشت به همهٔ پیام‌ها</button>}
    {loading && <p role="status">در حال دریافت شاخص‌ها…</p>}
    {data && !error && !loading && <MonitorDetails data={data} lookup={lookup}
      onLookup={id => { setData(null); setLookup(id); setReload(v => v + 1) }}
      onSaved={() => setReload(value => value + 1)} />}
    </section>
  </section>
}

function MonitorDetails({ data, lookup, onLookup, onSaved }: {
  data: TransferMonitor
  lookup: string
  onLookup: (id: string) => void
  onSaved: () => void
}) {
  const alerts = data.sources.filter(source => source.insights?.alert).length
  return <>
      <MerchantHealth data={data.merchantHealth} />
      {alerts > 0 && <div className={s.notice} role="status">
        <a href="#pay-sms-health-title">{n(alerts)} منبع با هشدار رد مکرر پیامک · بررسی علت‌ها</a>
      </div>}
      <dl className={o.metrics}>
        <div><dt>پیام‌های دریافت‌شده</dt><dd>{n(data.totals.received)}</dd></div>
        <div><dt>پرداخت‌های تأییدشده</dt><dd>{n(data.totals.paid)}</dd></div>
        <div data-attention={data.totals.awaitingReview > 0}><dt><Link href="/admin/mobocom-pay/reconciliation?stage=REVIEW">نیازمند بررسی</Link></dt><dd>{n(data.totals.awaitingReview)}</dd></div>
        <div><dt>درخواست‌های با مهلت گذشته</dt><dd>{n(data.totals.overdue)}</dd></div>
      </dl>
      <div className={o.columns}>
        <section className={`${s.card} ${s.stack}`}><h3>زمان تأیید از دریافت پیام در منبع</h3><dl className={o.facts}><div><dt>میانه</dt><dd>{latency(data.totals.p50ConfirmationMs)}</dd></div><div><dt>صدک ۹۵</dt><dd>{latency(data.totals.p95ConfirmationMs)}</dd></div></dl><p className={s.muted}>فقط پیام‌های دارای زمان دریافت در منبع در محاسبه‌اند؛ پیامک سه‌فیلدی و تأیید دستی بدون پیام، زمان تحویل قابل اندازه‌گیری ندارند.</p></section>
        <section className={`${s.card} ${s.stack}`}><h3>صف رسیدگی</h3><p>{data.totals.oldestReviewAt ? `قدیمی‌ترین مغایرت: ${date(data.totals.oldestReviewAt)}` : 'مغایرت بازی برای بررسی وجود ندارد.'}</p>
          {data.receiptBacklog.count > 0 && <div className={s.notice}>
            <strong>{n(data.receiptBacklog.count)} رسید دست‌کم {n(data.receiptBacklog.olderThanMinutes)} دقیقه در انتظار بررسی است.</strong>
            {data.receiptBacklog.oldestAt && <p className={s.muted}>قدیمی‌ترین رسید {date(data.receiptBacklog.oldestAt)}</p>}
          </div>}
          <div className={s.actions}><Link href="/admin/mobocom-pay/receipts" className={s.button}>بررسی رسیدها</Link><Link href="/admin/mobocom-pay/reconciliation?stage=WAITING_SMS" className={s.secondary}>رسیدهای منتظر پیامک</Link></div>
        </section>
      </div>
      {data.cardHealth && <CardHealth report={data.cardHealth} />}
      <section className={`${s.card} ${s.stack}`} aria-labelledby="pay-sms-health-title">
        <h3 id="pay-sms-health-title">منابع پیامک بانکی</h3>
        {data.sourcesTruncated && <p className={s.notice}>فهرست و جمع فیلترها برای ۱۰۰ منبع جدید است. پیگیری با شناسه، منابع قدیمی‌تر را هم بررسی می‌کند.</p>}
        <p className={s.notice}>موفقیت ارسال در SMS Forwarder فقط دریافت درخواست را نشان می‌دهد. تأیید پرداخت را از نتیجهٔ تطبیق مالی همان پیام دنبال کنید.</p>
        <p className={s.muted}>احتمال اختلال زمانی نمایش داده می‌شود که ۱۵ دقیقه پیام معتبری ثبت نشده و رسید وابسته در انتظار مانده باشد. آمار مربوط به تنظیمات فعلی هر منبع است.</p>
        {!data.sources.length && <p className={s.emptyState}>منبع پیامکی ثبت نشده است.</p>}
        {data.sources.length > 0 && <SmsDesk sources={data.sources} lookup={lookup} onLookup={onLookup}
          renderSource={source => <SmsSourceCard key={source.id} source={source} lookup={!!lookup} onSaved={onSaved} />} />}
        <Link href="/admin/mobocom-pay/settings" className={s.secondary}>تنظیم منابع تأیید خودکار</Link>
      </section>
      <section className={`${s.card} ${s.stack}`}><h3>ظرفیت مبلغ‌های یکتا</h3><p className={s.muted}>۱۲ مبلغ پایهٔ اخیر؛ رزروها در تمام حساب‌ها دائمی‌اند. انقضا ظرفیت را آزاد نمی‌کند. هشدار از ۱۰٪ ظرفیت باقی‌مانده نمایش داده می‌شود.</p>
        <CapacityPlanner pools={data.pools} />
        {!data.pools.length && <p className={s.emptyState}>هنوز مبلغی رزرو نشده است.</p>}
        <div className={o.pools}>{data.pools.map(pool => <article className={o.source} key={pool.principalRial}><div className={s.row}><strong>{money(pool.principalRial)}</strong><span className={s.badge} data-state={pool.state}>{pool.state === 'EXHAUSTED' ? 'ظرفیت تمام شده' : pool.state === 'LOW' ? 'ظرفیت رو به اتمام' : 'ظرفیت در دسترس'}</span></div><meter className={o.meter} min={0} max={pool.capacity} low={Math.ceil(pool.capacity * .1)} optimum={pool.capacity} value={pool.remaining} aria-label={`ظرفیت باقی‌مانده برای ${money(pool.principalRial)}`} /><p>{n(pool.remaining)} مبلغ قابل صدور از {n(pool.capacity)} · {n(pool.occupied)} رزرو دائمی</p></article>)}</div>
      </section>
  </>
}
