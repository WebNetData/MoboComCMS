import type { ServiceCapacity } from '@/modules/store/domain/expert-operations'
import styles from './PurchasePromise.module.css'

const label: Record<ServiceCapacity, string> = {
  AVAILABLE: 'کارشناس واجد شرایط ظرفیت دارد.',
  QUEUED: 'ظرفیت فعلی تکمیل است و سفارش در صف قرار می‌گیرد.',
  UNKNOWN: 'ظرفیت لحظه‌ای مشخص نیست.',
}

export default function ServiceCapacityNotice({ state }: { state: ServiceCapacity }) {
  return <div className={styles.terms}>
    <strong>وضعیت پذیرش خدمت</strong>
    <p>{label[state]}{state === 'AVAILABLE' && ' زمان شروع پس از تخصیص کارشناس مشخص می‌شود.'}</p>
  </div>
}
