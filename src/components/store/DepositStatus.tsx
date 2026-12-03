import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import type { StoreDepositView } from '@/modules/store/domain/deposit-plan'
import styles from './DepositStatus.module.css'

const stateTitles = {
  AWAITING_BALANCE: 'بیعانه ثبت شد؛ در انتظار پرداخت مانده',
  PAID: 'بیعانه و مانده پرداخت شدند',
  CLOSED: 'فاکتور بیعانه بسته شده است',
}

export function DepositStatus({ deposit, staff = false }: { deposit: StoreDepositView; staff?: boolean }) {
  const pending = deposit.status === 'AWAITING_BALANCE'
  const money = (minor: string) => formatMoney(BigInt(minor), deposit.currency, 'fa-IR')
  const due = deposit.availableUntil && new Date(deposit.availableUntil)
  return <section className={styles.card} dir="rtl" aria-label="پرداخت بیعانه">
    <header>
      <h2>{stateTitles[deposit.status]}</h2>
      {pending && <p>آماده‌سازی و تحویل پس از تأیید پرداخت مانده شروع می‌شود.</p>}
    </header>
    <dl className={styles.amounts}>
      <div><dt>مبلغ کل</dt><dd>{money(deposit.totalMinor)}</dd></div>
      <div><dt>بیعانه از کیف پول</dt><dd>{money(deposit.depositMinor)}</dd></div>
      <div><dt>{pending ? 'ماندهٔ قابل پرداخت' : 'مبلغ مرحلهٔ دوم'}</dt><dd>{money(deposit.balanceMinor)}</dd></div>
    </dl>
    {pending && <div className={styles.actions}>
      {due && <span>سررسید فاکتور <time dateTime={due.toISOString()}>{due.toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium' })}</time></span>}
      {!staff && <Link className="sx-btn is-primary" href={`/invoice/${encodeURIComponent(deposit.invoiceNumber)}`}>ادامهٔ پرداخت مانده</Link>}
    </div>}
  </section>
}
