import Link from 'next/link'
import type { ReactNode } from 'react'
import type { AdminPayFollowup } from '@/modules/billing/domain/pay'
import type { PayPaymentTimelineEvent, PayTimelineBotAction, PayTimelineBotStatus, PayTimelineWebhookStatus } from '@/modules/billing/domain/pay-payment-timeline'
import { minorToDecimal } from '@/shared/money'
import { labels, money } from '../client'
import { Badge } from '../shared'
import { webhookLabels } from '../webhook-labels'
import styles from './Followup.module.css'
import timelineStyles from './PaymentTimeline.module.css'

const waiting = {
  PHONE: 'در انتظار تأیید موبایل پرداخت‌کننده',
  GATEWAY: 'در انتظار انتخاب یا تکمیل پرداخت در درگاه',
  RECEIPT: 'در انتظار ارسال رسید توسط پرداخت‌کننده',
  BANK_SMS: 'در انتظار پیامک تطبیق‌پذیر بانک',
  REVIEW: 'نیازمند بررسی دستی',
  EXPIRED: 'مهلت پرداخت پایان یافته است',
  DELIVERY: 'پرداخت تأیید شده و تحویل سفارش نیازمند پیگیری است',
}
const causes: Record<string, string> = {
  RECEIPT_PENDING_AFTER_PAID: 'پرداخت تأیید شده و بررسی رسید هنوز باز است.',
  INVOICE_ALREADY_SETTLED: 'فاکتور پیش از دریافت این واریز تسویه شده است.',
  RECEIPT_REJECTED: 'رسید قبلی رد شده است.',
  LATE_TRANSFER: 'واریز پس از مهلت پرداخت اعلام شده است.',
  TERMINAL_INACTIVE: 'پایانه غیرفعال است.',
  MERCHANT_INACTIVE: 'پذیرنده فعال نیست.',
  GATEWAY_INACTIVE: 'درگاه غیرفعال است.',
  GATEWAY_FAILED: 'آخرین تلاش درگاه ناموفق بوده است.',
  EXPIRED: 'مهلت پرداخت پایان یافته است.',
  UNKNOWN: 'نتیجهٔ تحویل در ربات مشخص نیست.',
  BLOCKED: 'تحویل در ربات متوقف شده است.',
}
const evidenceTypes = { MATCHED: 'متصل به پرداخت', ATTESTED: 'گواهی بانکی', REVIEW: 'ارجاع‌شده برای بررسی' }
const auditTitles: Record<string, string> = {
  'payment.create': 'پرداخت ایجاد شد', 'payment.verified': 'پرداخت تأیید شد',
  'payment.cancel': 'پذیرنده لینک پرداخت را لغو کرد', 'payment.replace': 'پذیرنده لینک جایگزین ساخت',
  'payment.ticket.linked': 'تیکت به پرداخت متصل شد',
  'refund.request': 'درخواست بازگشت وجه ثبت شد', 'refund.review': 'بررسی درخواست بازگشت وجه آغاز شد',
  'refund.ready': 'درخواست آمادهٔ هماهنگی بازگشت وجه شد', 'refund.decline': 'درخواست بازگشت وجه رد شد',
  'refund.fund': 'مبلغ بازگشت وجه رزرو شد', 'refund.complete': 'انتقال بازگشت وجه ثبت شد',
  'refund.release': 'رزرو بازگشت وجه آزاد شد',
  'receipt.submit': 'رسید ثبت شد', 'receipt.approve': 'رسید تأیید شد', 'receipt.reject': 'رسید رد شد',
  'bale.quote': 'مبلغ یکتا صادر شد', 'bale.accept': 'درخواست واریز پذیرفته شد',
  'transfer.review': 'واریز برای بررسی ارجاع شد', 'transfer.paid': 'واریز تأیید شد',
  'transfer.receipt': 'رسید واریز ثبت شد', 'transfer.receipt-review': 'رسید واریز بررسی شد',
  'transfer-review.assign': 'واریز به پرونده ارجاع شد', 'transfer-review.dismiss': 'ارجاع کنار گذاشته شد',
  'transfer-review.confirm': 'تطبیق واریز تأیید شد', 'transfer-review.reject': 'تطبیق واریز رد شد',
  'transfer-review.defer': 'رسیدگی به واریز به تعویق افتاد', 'transfer-review.release': 'ارجاع آزاد شد',
  'transfer-review.resolve': 'رسیدگی به واریز پایان یافت',
}
const decisions: Record<string, string> = { approve: 'تأیید', reject: 'رد', 'already-paid': 'قبلاً پرداخت شده', MANUAL: 'دستی', AUTO: 'خودکار', REVIEWED_NOTICE: 'تأیید شواهد بانکی' }
const botStatuses: Record<PayTimelineBotStatus, string> = {
  WAITING: 'در انتظار پرداخت', QUEUED: 'در صف ارسال', SENDING: 'در حال ارسال',
  SENT: 'تحویل تأیید شده', UNKNOWN: 'نتیجه نامشخص', BLOCKED: 'متوقف',
}
const botEvents: Record<PayTimelineBotAction, string> = {
  sending: 'تلاش ارسال به ربات آغاز شد', result: 'نتیجهٔ ارسال به ربات ثبت شد',
  interrupted: 'ارسال به ربات قطع شد', blocked: 'ارسال به ربات متوقف شد',
  'external-confirmation': 'پذیرنده تحویل ربات را تأیید کرد', 'explicit-retry': 'تلاش دوبارهٔ ربات درخواست شد',
  inspected: 'وقفهٔ ارسال ربات بررسی شد', 'queue-repair': 'ارسال ربات دوباره در صف قرار گرفت',
  'status-check-requested': 'استعلام وضعیت تحویل ربات درخواست شد', 'status-check-result': 'نتیجهٔ استعلام تحویل ربات ثبت شد',
}
const deliveryCauses: Record<string, string> = {
  ACK_NOT_MATCHED: 'تأیید تحویل از پاسخ ربات به دست نیامد.',
  CONFIG_OR_AUTHORITY_CHANGED: 'تنظیمات مقصد یا دسترسی آن تغییر کرده است.',
  INTERRUPTED_AFTER_CLAIM: 'پردازش پس از شروع ارسال قطع شد.',
  INTERRUPTED_UNKNOWN: 'ارسال قطع شد و نتیجهٔ دریافت مشخص نیست.',
  RESPONSE_UNKNOWN: 'نتیجهٔ درخواست ارسال مشخص نیست.',
  NOT_SENT_RETRY_EXHAUSTED: 'فرصت تلاش برای ارسال به پایان رسیده است.',
  ENDPOINT_INACTIVE: 'مقصد وب‌هوک غیرفعال است.',
  HTTP_NOT_2XX: 'مقصد وب‌هوک پاسخ موفق نداد.',
  STATUS_UNCONFIRMED: 'پذیرنده هنوز تحویل را تأیید نکرده است.',
  STATUS_RESPONSE_UNKNOWN: 'نتیجهٔ استعلام تحویل مشخص نیست.',
  STATUS_AUTHORITY_CHANGED: 'تنظیمات یا دسترسی استعلام تغییر کرده است.',
}

function bankEvidenceTitle(event: Extract<PayPaymentTimelineEvent, { kind: 'BANK_EVIDENCE' }>) {
  const source = event.source === 'SMS' ? 'پیامک بانکی' : event.source === 'BALE' ? 'پیام بانکی بله' : 'شواهد بانکی'
  return source + ' دریافت شد'
}

function webhookStatus(status: PayTimelineWebhookStatus | null) {
  if (!status) return null
  return status === 'DELIVERED' ? 'مقصد وب‌هوک پاسخ موفق داد' : webhookLabels[status]
}

function timelineLine(event: PayPaymentTimelineEvent): { title: string; detail?: ReactNode } {
  switch (event.kind) {
    case 'PAYMENT_CREATED': return { title: 'پرداخت ایجاد شد' }
    case 'INVOICE_ISSUED': return { title: 'فاکتور صادر شد', detail: <bdi>{event.number}</bdi> }
    case 'BANK_EVIDENCE': return { title: bankEvidenceTitle(event), detail: evidenceTypes[event.relationship] }
    case 'RECEIPT_SUBMITTED': return { title: 'رسید ثبت شد', detail: <>رسید <bdi>{event.receiptId}</bdi></> }
    case 'RECEIPT_REVIEWED': return { title: 'رسید بررسی شد', detail: <>رسید <bdi>{event.receiptId}</bdi> · {labels[event.status] ?? event.status}</> }
    case 'DECISION': return { title: auditTitles[event.action.replace('mobocom-pay.', '')] ?? 'تصمیم ثبت شد', detail: event.decision && decisions[event.decision] }
    case 'PAYMENT_CONFIRMED': return { title: 'پرداخت تأیید شد', detail: event.method === 'BANK' ? 'گواهی بانکی' : event.method && decisions[event.method] }
    case 'WALLET_CREDIT': return {
      title: 'اعتبار پذیرنده ثبت شد',
      detail: <><span className={timelineStyles.amount}>{event.currency === 'IRR' ? money(event.amountMinor) : <bdi>{minorToDecimal(event.amountMinor, 'USDT')} USDT</bdi>}</span><span>تراکنش کیف پول <bdi>{event.transactionId}</bdi></span></>,
    }
    case 'BOT_EVENT': return {
      title: botEvents[event.action],
      detail: <DeliveryEvent status={event.status && botStatuses[event.status]} attempt={event.attempt} code={event.code} httpStatus={event.httpStatus} />,
    }
    case 'WEBHOOK_ATTEMPT': return {
      title: 'تلاش ارسال وب‌هوک',
      detail: <DeliveryEvent status={webhookStatus(event.status)} attempt={event.number} code={event.code} httpStatus={event.httpStatus} />,
    }
  }
}

function DeliveryEvent({ status, attempt, code, httpStatus }: {
  status: string | null; attempt: number | null; code: string | null; httpStatus: number | null
}) {
  if (!status && attempt === null && !code && httpStatus === null) return null
  return <>
    {attempt !== null && <span>تلاش {attempt.toLocaleString('fa-IR')}</span>}
    {status && <span>{status}</span>}
    {code && <code dir="ltr">{code}</code>}
    {httpStatus !== null && <bdi>HTTP {httpStatus}</bdi>}
  </>
}

function DeliveryChannel({ label, status, code, action }: {
  label: string
  status: string
  code: string | null
  action?: { href: string; label: string }
}) {
  return <div className={timelineStyles.channel} data-attention={Boolean(action)}>
    <dt>{label}</dt>
    <dd>{status}</dd>
    {action && <dd className={timelineStyles.meta}>
      {code && deliveryCauses[code]}
      <Link href={action.href}>{action.label}</Link>
    </dd>}
  </div>
}

function PaymentTimeline({ data: { timeline, delivery }, timestamp }: {
  data: Pick<AdminPayFollowup, 'timeline' | 'delivery'>
  timestamp: (value: string) => ReactNode
}) {
  const { wallet, bot, webhook } = delivery
  const botAttention = bot?.status === 'UNKNOWN' || bot?.status === 'BLOCKED'
  const webhookAttention = webhook?.status === 'FAILED' || webhook?.status === 'PAUSED'
  return <section className={timelineStyles.section} aria-label="مسیر پرداخت و تحویل">
    <h4>مسیر پرداخت و تحویل</h4>
    {(wallet || bot || webhook) && <dl className={timelineStyles.channels}>
      {wallet && <div className={timelineStyles.channel} data-attention={wallet === 'UNVERIFIED'}>
        <dt>اعتبار کیف پول پذیرنده</dt>
        <dd>{wallet === 'POSTED' ? 'ثبت شده' : 'سند ثبت اعتبار تأیید نشد'}</dd>
      </div>}
      {bot && <DeliveryChannel label="تحویل به ربات"
        status={bot.status ? botStatuses[bot.status] : 'وضعیت ثبت‌شده نامشخص'}
        code={bot.code}
        action={botAttention ? { href: '/admin/mobocom-pay/payments?status=BOT_ATTENTION', label: 'پرداخت‌های نیازمند پیگیری ربات' } : undefined} />}
      {webhook && <DeliveryChannel label="ارسال وب‌هوک"
        status={webhookStatus(webhook.status) ?? 'وضعیت ثبت‌شده نامشخص'}
        code={webhook.code}
        action={webhookAttention ? { href: '/admin/mobocom-pay/webhooks', label: 'بررسی ارسال‌ها' } : undefined} />}
    </dl>}
    <details className={timelineStyles.history}>
      <summary>رویدادهای پرداخت و تحویل</summary>
      <ol className={timelineStyles.events} role="list">
        {timeline.map(event => {
          const { title, detail } = timelineLine(event)
          return <li className={timelineStyles.event} data-kind={event.kind} key={event.id}>
            <div className={timelineStyles.line}><strong>{title}</strong>{timestamp(event.at)}</div>
            {detail && <div className={timelineStyles.meta}>{detail}</div>}
          </li>
        })}
      </ol>
    </details>
  </section>
}

export default function PaymentFollowup({ data, timestamp }: {
  data: AdminPayFollowup
  timestamp: (value: string) => ReactNode
}) {
  return <section className={styles.panel} aria-label="پروندهٔ پیگیری پرداخت">
    <h3 className={styles.heading}>پروندهٔ پیگیری پرداخت</h3>
    <div className={styles.status}>
      <strong>{data.wait ? waiting[data.wait] : labels[data.paymentStatus] ?? data.paymentStatus}</strong>
      {data.reason && <p className={styles.text}>{causes[data.reason] ?? <>علت ثبت‌شده <bdi>{data.reason}</bdi></>}</p>}
    </div>
    <dl className={styles.metrics}>
      <div><dt>سفارش</dt><dd><bdi>{data.orderReference}</bdi></dd></div>
      <div><dt>پذیرنده</dt><dd>{data.merchantName}</dd></div>
      <div><dt>پایانه</dt><dd>{data.terminalName}</dd></div>
      {data.gateway && <div><dt>درگاه</dt><dd><bdi>{data.gateway}</bdi></dd></div>}
      {data.invoiceStatus && <div><dt>وضعیت فاکتور</dt><dd>{labels[data.invoiceStatus] ?? (data.invoiceStatus === 'UNPAID' ? 'پرداخت‌نشده' : data.invoiceStatus)}</dd></div>}
    </dl>
    <PaymentTimeline data={data} timestamp={timestamp} />
    <h4>آخرین رسیدهای ثبت‌شده</h4>
    {data.receipts.length ? <ul className={styles.list}>{data.receipts.map(receipt => <li key={receipt.id}>
      <div className={styles.meta}><Badge value={receipt.status} /><span>{money(receipt.amountRial)}</span>{timestamp(receipt.submittedAt)}</div>
      <div className={styles.meta}>
        {receipt.hasImage ? <a href={'/api/pay/receipt-image/' + receipt.id} target="_blank" rel="noreferrer">تصویر رسید <bdi>{receipt.id}</bdi> (پنجرهٔ جدید)</a> : <span>تصویر رسید در دسترس نیست</span>}
        {receipt.reference && <bdi>{receipt.reference}</bdi>}
        {receipt.reviewedAt && <span>بررسی در {timestamp(receipt.reviewedAt)}</span>}
      </div>
      {receipt.note && <p className={styles.text}>{receipt.note}</p>}
    </li>)}</ul> : <p className={styles.text}>برای این پرداخت رسیدی ثبت نشده است.</p>}
    <h4>پیامک و شواهد بانکی مرتبط</h4>
    {data.evidence.length ? <ul className={styles.list}>{data.evidence.map(evidence => <li key={evidence.id}>
      <div className={styles.meta}><strong>{evidenceTypes[evidence.relationship]}</strong><span>{evidence.source === 'SMS' ? 'پیامک بانکی' : evidence.source === 'BANK' ? 'بانک' : evidence.source}</span><Badge value={evidence.status} />{timestamp(evidence.receivedAt)}</div>
      <div className={styles.meta}>{evidence.amountRial !== null && <span>{money(evidence.amountRial)}</span>}{evidence.reference && <bdi>{evidence.reference}</bdi>}{evidence.code && <bdi>{evidence.code}</bdi>}</div>
    </li>)}</ul> : <p className={styles.text}>شواهد بانکی به این پرداخت متصل نشده است.</p>}
    <h4>آخرین تصمیم‌ها و رویدادها</h4>
    {data.decisions.length ? <ol className={styles.list}>{data.decisions.map(event => <li key={event.id}>
      <div className={styles.meta}><strong>{auditTitles[event.action.replace('mobocom-pay.', '')] ?? event.action}</strong>{event.decision && <span>{decisions[event.decision]}</span>}{timestamp(event.at)}</div>
      {event.note && <p className={styles.text}>{event.note}</p>}
    </li>)}</ol> : <p className={styles.text}>رویدادی در سابقهٔ این پرداخت ثبت نشده است.</p>}
    {data.wait === 'REVIEW' && <div className={styles.meta}><Link href="/admin/mobocom-pay/receipts">صف رسیدها</Link><Link href="/admin/mobocom-pay/reconciliation">بررسی پیامک و مغایرت‌ها</Link></div>}
  </section>
}
