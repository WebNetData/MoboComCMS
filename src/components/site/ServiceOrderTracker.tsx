import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { ServiceOrderTracker as Tracker } from '@/modules/support/domain/service-order-tracker'
import styles from './service-order-tracker.module.css'

const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran',
})

export default function ServiceOrderTracker({ tracker }: { tracker: Tracker }) {
  const needsReply = tracker.action === 'reply'
  return <div className={styles.tracker} data-action={tracker.action}>
    <dl className={styles.facts}>
      <div>
        <dt>مرحلهٔ فعلی</dt>
        <dd>{tracker.stage}</dd>
      </div>
      <div>
        <dt>زمان پذیرش کارشناس</dt>
        <dd>{tracker.acceptedAt ? <time dateTime={tracker.acceptedAt}>{date.format(new Date(tracker.acceptedAt))}</time> : 'ثبت نشده'}</dd>
      </div>
      <div>
        <dt>اقدام شما</dt>
        <dd>{needsReply ? 'به تیکت کارشناس پاسخ دهید' : 'فعلاً پاسخی به کارشناس لازم نیست'}</dd>
      </div>
    </dl>
    {tracker.ticketId !== null && <Link href={`/dashboard/tickets/${tracker.ticketId}`} className={`btn ${needsReply ? 'btn-primary' : 'btn-ghost'} ${styles.ticket}`}>
      <Icon name="chat" size={16} aria-hidden="true" />
      {needsReply ? 'پاسخ به تیکت سفارش' : 'مشاهدهٔ تیکت سفارش'}
    </Link>}
  </div>
}
