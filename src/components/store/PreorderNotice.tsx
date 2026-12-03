import type { PreorderTerms } from '@/modules/store/domain/purchase-info'
import styles from './PurchasePromise.module.css'

const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeZone: 'Asia/Tehran' })

export default function PreorderNotice({ terms }: { terms: PreorderTerms }) {
  return <div className={styles.terms}>
    <strong>پیش‌سفارش</strong>
    <p>برآورد آماده‌سازی تا <time dateTime={terms.expectedOn}>{date.format(new Date(`${terms.expectedOn}T00:00:00Z`))}</time></p>
    <p>{terms.delayPolicy}</p>
  </div>
}
