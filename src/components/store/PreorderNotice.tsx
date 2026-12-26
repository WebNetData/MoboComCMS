import type { PreorderTerms } from '@/modules/store/domain/purchase-info'
import styles from './PurchasePromise.module.css'
import { checkoutCopyLanguage, checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'

const dates = {
  fa: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeZone: 'Asia/Tehran' }),
  en: new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'Asia/Tehran' }),
}

export default function PreorderNotice({ terms, locale = 'fa', copy }: { terms: PreorderTerms; locale?: 'fa' | 'en'; copy?: CheckoutCopy }) {
  const L = checkoutText(locale, copy)
  const date = copy ? new Intl.DateTimeFormat(checkoutCopyLanguage(locale, copy).language, { dateStyle: 'long', timeZone: 'Asia/Tehran' }) : dates[locale]
  return <div className={styles.terms}>
    <strong>{L('پیش‌سفارش', 'Preorder')}</strong>
    <p>{L('برآورد آماده‌سازی تا', 'Estimated ready by')} <time dateTime={terms.expectedOn}>{date.format(new Date(`${terms.expectedOn}T00:00:00Z`))}</time></p>
    <p dir="auto">{terms.delayPolicy}</p>
  </div>
}
