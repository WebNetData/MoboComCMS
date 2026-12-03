import type { MessageReceipt as Receipt } from '@/modules/support/domain/expert-order-ticket'
import type { NotificationCopyStatus } from '@/modules/notifications/domain/copy-status'
import styles from './MessageReceipt.module.css'

const sms: Record<NotificationCopyStatus, string> = { QUEUED: 'پیامک در صف ارسال', SENDING: 'در حال ارسال پیامک', ACCEPTED: 'پیامک پذیرفته‌شده توسط سرویس ارسال', FAILED: 'ارسال پیامک ناموفق', SKIPPED: 'پیامک ارسال نشد', UNKNOWN: 'وضعیت پیامک مشخص نیست' }
const format = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export default function MessageReceipt({ value, showSms = false }: { value?: Receipt; showSms?: boolean }) {
  if (!value) return null
  return <div className={styles.receipt} aria-label="وضعیت پیام">
    <span>در گفتگو ثبت شده</span>
    {value.viewedAt ? <span>در گفتگو دیده شده · <time dateTime={value.viewedAt}>{format.format(new Date(value.viewedAt))}</time></span> : <span>دیده‌شدن در گفتگو ثبت نشده</span>}
    {showSms && value.sms && <span title="پذیرش سرویس ارسال، به معنی دریافت روی گوشی یا خواندن پیام نیست.">{value.smsGrouped ? 'اعلان تجمیعی گفت‌وگو · ' : ''}{sms[value.sms]}</span>}
  </div>
}
