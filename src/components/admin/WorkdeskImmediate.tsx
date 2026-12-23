import Link from '@/components/AppLink'
import type { ImmediateAction, ImmediateActions } from '@/modules/reporting/domain/immediate-actions'
import styles from './daily-workdesk.module.css'

const labels = {
  jobs: {
    fa: ['بررسی پردازش‌های ناموفق', 'پیش از تلاش دوباره، علت خطا را در صف بررسی کنید.'],
    en: ['Review failed jobs', 'Check the failure in the queue before retrying.'],
  },
  'notification-failures': {
    fa: ['بررسی خطاهای تحویل اعلان', 'ارسال‌های ناموفق نهایی در ۲۴ ساعت اخیر را باز کنید.'],
    en: ['Review notification delivery failures', 'Open terminal delivery failures from the past 24 hours.'],
  },
  stalled: {
    fa: ['بررسی قفل‌های پردازش', 'زمان‌بند و ادامهٔ پردازش کارها را بررسی کنید.'],
    en: ['Review stale job locks', 'Check the scheduler and job progress.'],
  },
  cache: {
    fa: ['بررسی اتصال کش مشترک', 'برنامه فعلاً از حافظهٔ همین نمونه استفاده می‌کند.'],
    en: ['Check the shared cache connection', 'The application is using memory on this instance.'],
  },
  'backup-failed': {
    fa: ['بررسی خطای بکاپ', 'گزارش آخرین عملیات و نتیجهٔ آزمون بازیابی را باز کنید.'],
    en: ['Review the backup failure', 'Open the latest operation and restore-test result.'],
  },
  'backup-stale': {
    fa: ['بررسی تازگی بکاپ', 'آخرین فایل ثبت‌شده و زمان اجرای بکاپ را بررسی کنید.'],
    en: ['Check backup freshness', 'Review the latest recorded archive and backup run time.'],
  },
  'backup-scheduler': {
    fa: ['بررسی زمان‌بند بکاپ', 'زمان‌بند این نمونه خاموش است.'],
    en: ['Check the backup scheduler', 'The scheduler is off on this instance.'],
  },
  'support-response': {
    fa: ['رسیدگی به مهلت پاسخ نخست', 'تیکت‌های نزدیک به مهلت یا گذشته از مهلت را باز کنید.'],
    en: ['Review first-response deadlines', 'Open tickets approaching or past their deadline.'],
  },
  'store-delivery': {
    fa: ['پیگیری تحویل سفارش‌ها', 'تحویل‌های معطل را در مرکز عملیات سفارش باز کنید.'],
    en: ['Follow up on order deliveries', 'Open delayed deliveries in order operations.'],
  },
  'crm-overdue': {
    fa: ['انجام پیگیری‌های عقب‌افتاده', 'پیگیری‌های واگذارشده به خودتان را باز کنید.'],
    en: ['Review your overdue follow-ups', 'Open follow-ups assigned to you.'],
  },
} satisfies Record<ImmediateAction['id'], Record<'fa' | 'en', [string, string]>>

export default function WorkdeskImmediate({ actions, lang }: { actions: ImmediateActions; lang: 'fa' | 'en' }) {
  const fa = lang === 'fa'
  return <section className={styles.immediate} aria-labelledby="workdesk-immediate-title">
    <h3 id="workdesk-immediate-title">{fa ? 'اقدام‌های فوری' : 'Priority actions'}</h3>
    {actions.incomplete && <p role="status" className={styles.warning}>
      {fa ? 'اطلاعات برخی منابع در دسترس نیست.' : 'Some sources could not be checked.'}
    </p>}
    {actions.items.length > 0 ? <ul role="list" className={styles.items}>
      {actions.items.map(item => {
        const [title, detail] = labels[item.id][lang]
        return <li key={item.id}>
          <Link href={item.href} className={styles.item}>
            <div className={styles.immediateRow}>
              <strong>{title}</strong>
              <span className={item.tone === 'danger' ? styles.critical : styles.priority}>
                {item.tone === 'danger' ? (fa ? 'فوری' : 'Urgent') : (fa ? 'پیگیری' : 'Follow up')}
              </span>
              {item.count !== undefined && <bdi className={styles.count}>{item.count.toLocaleString(fa ? 'fa-IR' : 'en-US')}</bdi>}
            </div>
            <small className={styles.detail}>{detail}</small>
          </Link>
        </li>
      })}
    </ul> : !actions.incomplete && <p className={styles.queueState}>
      {fa ? 'در منابع قابل‌مشاهده اقدام فوری ثبت نشده است.' : 'No priority actions were found in your available sources.'}
    </p>}
  </section>
}
