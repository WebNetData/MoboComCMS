import SmsConversion from './SmsConversion'
import { useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import type { TransferSmsMessage, TransferSourceHealth } from '@/modules/billing/domain/pay-transfer-operations'
import type { SmsStage } from '@/modules/billing/domain/pay-sms-insights'
import { payOperationalAlertRules as rules } from '@/modules/billing/domain/pay-reconciliation-day'
import { date } from '../client'
import s from '../Pay.module.css'
import css from './SmsInsights.module.css'

const n = (value: number) => value.toLocaleString('fa-IR')
const stages: Record<SmsStage, string> = {
  TEXT: 'متن بانک خوانده نشد', ACCOUNT: 'حساب مقصد تأیید نشد', DEBIT: 'برداشت', PAUSED: 'تأیید خودکار خاموش',
  QUOTE: 'بدون فاکتور منطبق', SOURCE: 'منبع خارج از درخواست', EARLY: 'پیش از شروع مهلت', LATE: 'پایان مهلت',
  REVIEW: 'صف بررسی', OTHER_PAYMENT: 'پرداخت از مسیر دیگر', POSTED: 'ثبت مالی', PENDING: 'در انتظار نتیجه', UNKNOWN: 'نامشخص',
  PURCHASE_TIME: 'زمان اصلی واریز لازم است', PURCHASE_LATE: 'پایان اعتبار نرخ', INVOICE_CLOSED: 'فاکتور بسته', RECEIPT_AMOUNT: 'اختلاف مبلغ رسید',
}
const actions: Partial<Record<SmsStage, string>> = {
  ACCOUNT: 'شمارهٔ حساب ثبت‌شده و حساب‌های مشترک در منابع فعال همان بانک را بررسی کنید.',
  TEXT: 'برای پیام فورواردشده از گزینهٔ «مقایسه با همین پیام دریافتی» استفاده کنید. در منابع دیگر، الگوی بانک را بررسی کنید.',
  EARLY: 'زمان اولین دریافت را با شروع و پذیرش درخواست مقایسه کنید. ارسال دوباره زمان اولیه را تغییر نمی‌دهد.',
  LATE: 'مهلت درخواست را با زمان واریز مقایسه کنید و رسید را در میز بررسی پیگیری کنید.',
  SOURCE: 'این نسخهٔ منبع هنگام ایجاد درخواست انتخاب نشده است. منبع و رسید همان درخواست را بررسی کنید.',
  PURCHASE_TIME: 'برای خرید با نرخ قفل‌شده، زمان دریافت در سرور کافی نیست. مدرک اصلی واریز یا رسید بررسی‌شده لازم است.',
  PURCHASE_LATE: 'مهلت نرخ قفل‌شده گذشته است. پرونده را برای رسیدگی و بررسی بازگشت وجه باز کنید.',
  INVOICE_CLOSED: 'وضعیت فعلی فاکتور را بررسی کنید. این پیام به‌تنهایی ثبت پرداخت آن را نشان نمی‌دهد.',
  RECEIPT_AMOUNT: 'مبلغ اعلام‌شده در رسید با مبلغ درخواست یکی نیست. تصویر رسید و گردش حساب را در میز بررسی تطبیق دهید.',
}

export function MessagePath({ message, fallback }: { message: TransferSmsMessage; fallback: string }) {
  const stage = message.stage
  if (!stage) return <p>{fallback}</p>
  const path = ['دریافت']
  if (!['TEXT', 'ACCOUNT', 'UNKNOWN', 'DEBIT'].includes(stage)) path.push('واریز')
  if (message.invoiceNumber && !['PAUSED', 'UNKNOWN'].includes(stage)) path.push('فاکتور')
  path.push(stages[stage])
  return <>
    <ol className={css.path} aria-label="مسیر پردازش پیام" data-posted={stage === 'POSTED'}>
      {path.map(label => <li key={label}>{label}</li>)}
    </ol>
    {message.paidAt && stage === 'POSTED' && <p>زمان ثبت پرداخت <time dateTime={message.paidAt}>{date(message.paidAt)}</time></p>}
    <p>{actions[stage] ?? fallback}</p>
  </>
}

export function SourceInsights({ source }: { source: TransferSourceHealth }) {
  const info = source.insights
  if (!info) return null
  const count = info.alert === 'RECENT' ? info.recent : source.notices
  const failed = info.alert === 'RECENT' ? info.recentRejected : source.rejected
  return <div className={css.insights}>
    <div className={css.line}><strong>{info.bank} · حساب {n(info.accountId)}</strong>
      <span>تأیید خودکار حساب {info.autoEnabled ? 'روشن' : 'خاموش'}</span>
    </div>
    {info.alert && <p className={css.warning}><strong>هشدار رد مکرر</strong> · {n(failed)} از {n(count)} دریافت در {info.alert === 'RECENT' ? '۱۵ دقیقه' : '۲۴ ساعت'} اخیر رد شده است.</p>}
    <dl className={css.tiles}>
      <div><dt>واریز قابل بررسی</dt><dd>{n(info.deposits)}</dd></div>
      <div><dt>تأیید با پیام</dt><dd>{n(info.confirmed)}</dd></div>
      <div><dt>برداشت</dt><dd>{n(info.debits)}</dd></div>
      <div><dt>ارسال تکراری</dt><dd>{n(info.duplicates)}</dd></div>
    </dl>
    {info.paused > 0 && <p>{n(info.paused)} واریز دیگر هنگام خاموش بودن تأیید خودکار ثبت شده است.</p>}
    <div className={css.line}><span>نرخ رد در ۲۴ ساعت</span><strong>{source.notices ? (source.rejected / source.notices).toLocaleString('fa-IR', { style: 'percent', maximumFractionDigits: 1 }) : 'بدون دریافت'}</strong></div>
    {source.connection.canConfigure && <Link href={`/admin/mobocom-pay/settings?bankAccountId=${info.accountId}#pay-sms-sources`}>تنظیمات همین حساب</Link>}
  </div>
}

export function SmsDesk({ sources, lookup, onLookup, renderSource }: {
  sources: TransferSourceHealth[]
  lookup: string
  onLookup: (value: string) => void
  renderSource: (source: TransferSourceHealth) => ReactNode
}) {
  const [account, setAccount] = useState('')
  const [alertsOnly, setAlertsOnly] = useState(false)
  const accounts = new Map(sources.flatMap(({ insights: d }) => d ? [[String(d.accountId), d.bank + ' · حساب ' + n(d.accountId)] as const] : []))
  const banks = [...new Set(sources.flatMap(item => item.insights ? [item.insights.bank] : []))]
  const group = sources.filter(({ insights }) => !account || (insights &&
    (account === String(insights.accountId) || account === 'bank:' + insights.bank)))
  const alertCount = group.filter(item => item.insights?.alert).length
  const priority = (source: TransferSourceHealth) => source.insights?.alert === 'RECENT' ? 0 : source.insights?.alert ? 1 : source.affected ? 2 : source.ready ? 3 : 4
  const visible = group.filter(source => lookup ? source.recentMessages.length : !alertsOnly || source.insights?.alert)
    .sort((a, b) => priority(a) - priority(b))
  const total = group.reduce((sum, item) => sum + item.notices, 0)
  const rejected = group.reduce((sum, item) => sum + item.rejected, 0)
  const approved = group.reduce((sum, item) => sum + (item.insights?.confirmed ?? 0), 0)
  return <>
    <form className={css.find} onSubmit={event => {
      event.preventDefault()
      const id = String(new FormData(event.currentTarget).get('noticeId')).trim()
      onLookup(id.toLowerCase())
    }}>
      <label>پیگیری شناسهٔ پیام در ۲۴ ساعت اخیر
        <input name="noticeId" dir="ltr" required autoComplete="off" defaultValue={lookup} maxLength={36}
          pattern="[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}" title="شناسهٔ ۳۶ نویسه‌ای پیام را وارد کنید" />
      </label>
      <button className={s.button} type="submit">پیگیری پیام</button>
      {lookup && <button className={s.secondary} type="button" onClick={() => onLookup('')}>همهٔ پیام‌ها</button>}
    </form>
    {!lookup && <div className={css.filters}>
      <label>بانک و حساب
        <select value={account} onChange={event => setAccount(event.target.value)}>
          <option value="">همهٔ حساب‌ها</option>
          <optgroup label="بانک">{banks.map(bank => <option key={bank} value={'bank:' + bank}>{bank}</option>)}</optgroup>
          <optgroup label="حساب">{[...accounts].map(([key, label]) => <option key={key} value={key}>{label}</option>)}</optgroup>
        </select>
      </label>
      <button className={s.secondary} type="button" aria-pressed={alertsOnly} onClick={() => setAlertsOnly(value => !value)}>
        {alertsOnly ? 'نمایش همهٔ منابع' : 'فقط هشدارهای رد'} ({n(alertCount)})
      </button>
    </div>}
    {!lookup && <SmsConversion sources={group} />}
    {!lookup && group.length > 0 && <p className={s.muted}>جمع بانک یا حساب انتخابی در ۲۴ ساعت · {n(total)} پیام یکتا · {n(rejected)} رد · {n(approved)} تأیید با پیام</p>}
    <p role="status">{lookup ? visible.length ? 'پیام پیدا شد. آمار حساب همچنان برای کل بازه است.' : 'پیامی با این شناسه در نسخهٔ فعلی منابع و بازهٔ ۲۴ ساعت پیدا نشد.' :
      visible.length ? n(visible.length) + ' منبع · هشدارها و رسیدهای معطل در ابتدای فهرست' : 'منبعی با این فیلتر وجود ندارد.'}</p>
    <details className={css.help}><summary>راهنمای آمار و هشدارها</summary>
      <p>هشدار برای منبع فعال و تأییدشده با حساب فعال است. در ۱۵ دقیقه یا ۲۴ ساعت اخیر باید دست‌کم {n(rules.rejectionMinimum)} پیام و حداقل {n(rules.rejectionPercent)}٪ دریافت‌ها رد شده باشند. وضعیت اتصال جداگانه بررسی می‌شود.</p>
      <p>پیام‌های یکتا با تنظیمات فعلی شمرده می‌شوند. تکرارها از زمان نصب این قابلیت جدا ثبت می‌شوند. تأیید با پیام فقط شامل ثبت خودکار همان پیام در فاکتورهای قابل مشاهده است. پرداخت دستی در این عدد نمی‌آید.</p>
    </details>
    <div className={css.sources}>{visible.map(renderSource)}</div>
  </>
}
