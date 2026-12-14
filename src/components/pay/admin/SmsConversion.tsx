import type { TransferSourceHealth } from '@/modules/billing/domain/pay-transfer-operations'
import s from '@/components/Growth.module.css'

const fa = (n: number) => n.toLocaleString('fa-IR')
function rate(count: number, total: number) {
  return total > 0 && count >= 0 && count <= total
    ? (count / total).toLocaleString('fa-IR', { style: 'percent', maximumFractionDigits: 1 })
    : '—'
}
export default function SmsConversion({ sources }: { sources: TransferSourceHealth[] }) {
  const rows = sources.filter((source) => source.type === 'SMS' && source.insights)
  if (!rows.length) return null
  const totals = rows.reduce(
    (acc, row) => ({
      deposits: acc.deposits + row.insights!.deposits,
      confirmed: acc.confirmed + row.insights!.confirmed,
      rejected: acc.rejected + row.rejected,
      notices: acc.notices + row.notices,
    }),
    { deposits: 0, confirmed: 0, rejected: 0, notices: 0 },
  )
  return (
    <section className={s.desk} data-hue="sea" aria-labelledby="sms-conversion">
      <h2 id="sms-conversion">عملکرد پیامک‌های ۲۴ ساعت گذشته</h2>
      <div className={s.grid}>
        <div className={s.metric}>
          <small>سهم تأیید خودکار قابل مشاهده</small>
          <strong>{rate(totals.confirmed, totals.deposits)}</strong>
          <small>
            {fa(totals.confirmed)} تأیید از {fa(totals.deposits)} واریز شناسایی‌شده
          </small>
        </div>
        <div className={s.metric}>
          <small>نرخ رد پیام‌ها</small>
          <strong>{rate(totals.rejected, totals.notices)}</strong>
          <small>
            {fa(totals.rejected)} رد از {fa(totals.notices)} پیام یکتا
          </small>
        </div>
      </div>
      <p>
        تأیید فقط برای فاکتورهای مجاز شما شمرده می‌شود. واریز ممکن است به فاکتوری مربوط نباشد. خط تیره یعنی داده
        برای محاسبه کافی نیست.
      </p>
      <details>
        <summary>مقایسهٔ منابع انتخاب‌شده</summary>
        {rows.map(({ id, label, insights, ready, rejected, notices, affected }) => (
          <div className={s.row} key={id} data-alert={!!insights!.alert}>
            <div>
              <b>
                {label} · حساب {fa(insights!.accountId)}
              </b>
              <small>
                {!ready ? 'آماده نیست' : insights!.autoEnabled ? 'تأیید خودکار فعال' : 'تأیید خودکار خاموش'} ·{' '}
                {fa(affected)} مورد متأثر · رد {rate(rejected, notices)}
              </small>
            </div>
            <div>
              <b>{rate(insights!.confirmed, insights!.deposits)}</b>
              <small>
                {fa(insights!.confirmed)} از {fa(insights!.deposits)} واریز
              </small>
              {insights!.deposits > 0 && insights!.confirmed <= insights!.deposits && (
                <progress aria-label={'سهم تأیید ' + label} value={insights!.confirmed} max={insights!.deposits} />
              )}
            </div>
          </div>
        ))}
      </details>
    </section>
  )
}
