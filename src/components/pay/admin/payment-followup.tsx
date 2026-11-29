import Link from 'next/link'
import type { ReactNode } from 'react'
import type { AdminPayFollowup } from '@/modules/billing/domain/pay'
import { labels, money } from '../client'
import { Badge } from '../shared'
import styles from './Followup.module.css'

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
