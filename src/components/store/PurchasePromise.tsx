import type { PurchaseInfo, PurchaseProductContext } from '@/modules/store/domain/purchase-info'
import { inferPurchaseIncludes } from '@/modules/store/domain/purchase-info'
import styles from './PurchasePromise.module.css'

const labels = {
  FILE: ['فایل دیجیتال', 'Digital files'], ACCOUNT: ['حساب کاربری', 'Account'], CODE: ['کد دیجیتال', 'Digital code'],
  SERVICE: ['خدمت', 'Service'], PHYSICAL: ['کالای فیزیکی', 'Physical item'], MIXED: ['ترکیبی', 'Mixed'],
} as const

export default function PurchasePromise({ info, product, isFa = true }: { info: PurchaseInfo; product: PurchaseProductContext; isFa?: boolean }) {
  const includes = info.includes.length ? info.includes : inferPurchaseIncludes(product, isFa ? 'fa' : 'en')
  const format = info.format === 'AUTO' ? null : labels[info.format]
  const title = isFa ? 'چه چیزی دریافت می‌کنید؟' : 'What will you receive?'
  return <section className={styles.card} aria-labelledby="purchase-promise-title" dir={isFa ? 'rtl' : 'ltr'}>
    <h2 id="purchase-promise-title">{title}</h2>
    {format && <p className={styles.format}><span>{isFa ? 'نوع دریافت' : 'Delivery type'}</span><b>{format[isFa ? 0 : 1]}</b></p>}
    {includes.length > 0 && <ul>{includes.map((item, index) => <li key={`${index}:${item}`}>{item}</li>)}</ul>}
    {info.preparationHours > 0 && <p className={styles.detail}><b>{isFa ? 'زمان آماده‌سازی' : 'Preparation time'}</b><span>{isFa ? `حداکثرِ اعلام‌شده ${info.preparationHours.toLocaleString('fa-IR')} ساعت` : `Stated estimate: ${info.preparationHours.toLocaleString('en-US')} hours`}</span></p>}
    {info.validityDays > 0 && <p className={styles.detail}><b>{isFa ? 'مدت اعتبار' : 'Validity'}</b><span>{isFa ? `${info.validityDays.toLocaleString('fa-IR')} روز` : `${info.validityDays.toLocaleString('en-US')} days`}</span></p>}
    {info.requirements && <p className={styles.copy}><b>{isFa ? 'پیش‌نیازها و اطلاعات لازم' : 'Requirements'}</b><span>{info.requirements}</span></p>}
    {info.support && <p className={styles.copy}><b>{isFa ? 'پشتیبانی' : 'Support'}</b><span>{info.support}</span></p>}
    {info.instructions && <details className={styles.instructions}><summary>{isFa ? 'راهنمای استفاده' : 'Usage instructions'}</summary><p>{info.instructions}</p></details>}
  </section>
}
