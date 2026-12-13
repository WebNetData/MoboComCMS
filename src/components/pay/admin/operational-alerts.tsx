import Link from '@/components/AppLink'
import { payOperationalAlertRules as rules, type PayOperationalAlerts } from '@/modules/billing/domain/pay-reconciliation-day'
import { date, money } from '../client'
import s from '../Pay.module.css'
import styles from './DailyBankOperations.module.css'

const root = '/admin/mobocom-pay'
const number = (value: number) => value.toLocaleString('fa-IR')
const timeBasis = { RECEIPT: 'زمان ثبت رسید', SMS: 'زمان دریافت پیامک', REQUEST: 'زمان ایجاد درخواست واریز' }
function Count({ total, shown }: { total: number; shown: number }) {
  return total > shown ? <p className={styles.muted}>{number(shown)} نمونه از {number(total)} مورد نمایش داده شده است.</p> : null
}

export default function OperationalAlerts({ data }: { data: PayOperationalAlerts }) {
  const { rejectedSources, unmatchedSms, delayedReview } = data
  if (![rejectedSources.total, unmatchedSms.total, delayedReview.total].some(Boolean)) return null
  return <section className={s.stack} aria-labelledby="pay-operational-alerts-title">
    <h3 id="pay-operational-alerts-title">پیگیری دریافت و بررسی پرداخت</h3>
    <div className={styles.grid}>
      {rejectedSources.total > 0 && <article className={styles.category} data-issue>
        <div className={styles.metric}><strong>{number(rejectedSources.total)}</strong><h4>منبع با رد شدن مکرر پیامک</h4></div>
        <p className={styles.muted}>در {number(rules.windowHours)} ساعت گذشته، دست‌کم {number(rules.rejectionMinimum)} پیام و حداقل {number(rules.rejectionPercent)}٪ دریافت‌های نسخهٔ فعلی رد شده‌اند. این علامت خطای پردازش است و قطع اتصال گوشی را ثابت نمی‌کند.</p>
        <ul className={styles.entries}>{rejectedSources.items.map(item => <li className={styles.entry} key={item.sourceId}><div>
          <strong>{item.sourceLabel}</strong>
          <span>{item.received === item.rejected ? 'همهٔ دریافت‌ها رد شده‌اند' : 'بخشی از دریافت‌ها رد شده‌اند'} · {number(item.rejected)} از {number(item.received)}</span>
          <span>آخرین رد: {date(item.lastRejectedAt)}</span>
          <Link href={`${root}/operations#sms-${item.sourceId}`}>مشاهدهٔ علت‌ها و پیام‌های همین منبع</Link>
          <Link href={`${root}/settings?bankAccountId=${item.bankAccountId}#pay-sms-sources`}>بررسی قالب و اتصال همین حساب</Link>
        </div></li>)}</ul>
        <Count total={rejectedSources.total} shown={rejectedSources.items.length} />
      </article>}
      {unmatchedSms.total > 0 && <article className={styles.category} data-issue>
        <div className={styles.metric}><strong>{number(unmatchedSms.total)}</strong><h4>پیامک واریز بدون فاکتور مطابق</h4></div>
        <p className={styles.muted}>پیام واریز در {number(rules.windowHours)} ساعت اخیر خوانده شده، ولی به درخواستِ همان حساب و مبلغ متصل نیست. هنوز پرداختی از این مدرک تأیید نشده است.</p>
        <ul className={styles.entries}>{unmatchedSms.items.map(item => <li className={styles.entry} key={item.noticeId}><div>
          <strong><bdi>{money(item.amountRial)}</bdi></strong><span>{item.sourceLabel} · {date(item.receivedAt)}</span>
          <Link href={`${root}/reconciliation?notice=${encodeURIComponent(item.noticeId)}`}>باز کردن همین مدرک واریز</Link>
        </div></li>)}</ul>
        <Count total={unmatchedSms.total} shown={unmatchedSms.items.length} />
      </article>}
      {delayedReview.total > 0 && <article className={styles.category} data-issue>
        <div className={styles.metric}><strong>{number(delayedReview.total)}</strong><h4>پرداخت با بررسی طولانی</h4></div>
        <p className={styles.muted}>پروندهٔ بررسی باز است و از زمان مدرک یا درخواست زیر دست‌کم {number(rules.reviewMinutes)} دقیقه گذشته است؛ این زمان لزوماً زمان ارجاع به بررسی نیست.</p>
        <ul className={styles.entries}>{delayedReview.items.map(item => <li className={styles.entry} key={item.paymentId}><div>
          <Link href={`${root}/payments?payment=${encodeURIComponent(item.paymentId)}`}>سفارش <bdi>{item.order}</bdi></Link>
          <span>{item.merchant} · {timeBasis[item.timeBasis]}: {date(item.since)}</span>
          <Link href={`${root}/payments?payment=${encodeURIComponent(item.paymentId)}`}>بررسی علت توقف در پروندهٔ پرداخت</Link>
        </div></li>)}</ul>
        <Count total={delayedReview.total} shown={delayedReview.items.length} />
      </article>}
    </div>
    <Link className={s.secondary} href={`${root}/operations`}>باز کردن پایش دریافت و وضعیت منابع</Link>
  </section>
}
