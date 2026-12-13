import type { TransferSmsMessage } from '@/modules/billing/domain/pay-transfer-operations'
import { date, money } from '../client'
import s from '../Pay.module.css'
import o from './TransferOperations.module.css'
import { smsRejectionLabel } from '../sms-labels'
import SmsForwarderTest from './sms-forwarder-test'
import { MessagePath } from './sms-insights'

const outcomes: Record<TransferSmsMessage['outcome'], { title: string; detail: string }> = {
  REJECTED: { title: 'متن رد شد', detail: 'این پیام به مرحلهٔ تطبیق مالی نرسیده است. قالب و حساب مقصد را در تنظیمات منبع بررسی کنید.' },
  DEBIT: { title: 'پیام برداشت', detail: 'متن به‌عنوان برداشت خوانده شده و مدرک واریز نیست.' },
  NO_QUOTE: { title: 'فاکتور قابل‌تطبیق پیدا نشد', detail: 'در محدودهٔ دسترسی شما فاکتوری با مبلغ دقیق و حساب مقصد همین پیام پیدا نشد.' },
  AUTO_PAID: { title: 'تأیید خودکار با همین پیام', detail: 'تأیید خودکار و ثبت مالی فاکتور به همین پیام متصل است.' },
  PAID_ELSEWHERE: { title: 'فاکتور از مسیر دیگری پرداخت شده', detail: 'فاکتور پرداخت‌شده است؛ این وضعیت، موفقیت تأیید خودکار با همین پیام را ثابت نمی‌کند.' },
  REVIEW: { title: 'نیازمند بررسی', detail: 'فاکتور در صف بررسی است؛ پرونده و رسید آن را در میز بررسی واریزها دنبال کنید.' },
  PENDING: { title: 'تأیید مالی ثبت نشده', detail: 'فاکتور هم‌مبلغ پیدا شده اما تأیید مالی به این پیام متصل نشده است. مهلت، پذیرش درخواست و آمادگی منبع را بررسی کنید.' },
  UNRESOLVED: { title: 'نتیجهٔ مالی نامشخص', detail: 'از سابقهٔ ذخیره‌شده نمی‌توان تأیید مالی این پیام را نتیجه گرفت.' },
}

export default function SmsActivity({ messages, source, lookup }: { messages: TransferSmsMessage[]; source?: { id: string; label: string }; lookup?: boolean }) {
  return <details className={o.smsActivity} open={lookup || undefined}>
    <summary>{lookup ? 'نتیجهٔ پیگیری پیام' : `پیام‌های اخیر و نتیجهٔ تطبیق (${messages.length.toLocaleString('fa-IR')})`}</summary>
    <p className={s.muted}>{lookup ? 'پیام انتخاب‌شده از ۲۴ ساعت اخیر.' : 'حداکثر ۵ پیام در ۲۴ ساعت اخیر، با تنظیمات فعلی منبع.'} نتیجه وضعیت فعلی سوابق را نشان می‌دهد و ممکن است با پاسخ اولیهٔ ارسال فرق داشته باشد.</p>
    {!messages.length && <p className={s.emptyState}>پیامی در این بازه برای تنظیمات فعلی ثبت نشده است.</p>}
    <ol className={o.smsMessages} aria-label="پیام‌های اخیر منبع">
      {messages.map(message => {
        const paused = message.code === 'BANK_AUTOMATIC_OFF'
        return <li key={message.id}>
        <div className={s.row}>
          <strong>{paused ? 'تأیید خودکار حساب خاموش بود' : outcomes[message.outcome].title}</strong>
          <time dateTime={message.receivedAt}>{date(message.receivedAt)}</time>
        </div>
        <MessagePath message={message} fallback={paused ? 'برای تعیین تکلیف واریز، رسید را بررسی کنید.' : outcomes[message.outcome].detail} />
        <dl className={o.facts}>
          <div><dt>مبلغ خوانده‌شده</dt><dd>{message.amountRial === null ? 'خوانده نشد' : money(message.amountRial)}</dd></div>
          {message.invoiceNumber && <div><dt>فاکتور</dt><dd><bdi>{message.invoiceNumber}</bdi></dd></div>}
          <div><dt>نتیجهٔ تحلیل متن</dt><dd>{message.outcome === 'REJECTED' ? smsRejectionLabel(message.code) : message.outcome === 'DEBIT' ? 'برداشت شناسایی شد' : message.outcome === 'UNRESOLVED' && !paused ? 'نامشخص' : 'واریز شناسایی شد'}</dd></div>
          <div><dt>کد تحلیل</dt><dd><code dir="ltr">{message.code}</code></dd></div>
        </dl>
        {message.code.replace(/^SMS_FORWARDER_/, '') === 'INVALID_MESSAGE' && <p className={o.smsCharacters}>
          {message.invalidCodePoints.length ? <>نویسه‌های ردشده: <bdi>{message.invalidCodePoints.join(' · ')}</bdi></> : 'کد نویسهٔ نامعتبر برای این پیام ثبت نشده است؛ پیام‌های قدیمی‌تر ممکن است این جزئیات را نداشته باشند.'}
        </p>}
        <p className={s.muted}>شناسهٔ پیام: <bdi className={o.smsId}>{message.id}</bdi></p>
        {source && message.outcome === 'REJECTED' && message.code.startsWith('SMS_FORWARDER_') && <details
          onToggle={event => {
            if (!event.currentTarget.open) event.currentTarget.querySelector('form')?.reset()
          }}>
          <summary>مقایسه با همین پیام دریافتی</summary>
          <SmsForwarderTest sources={[source]} rejectedId={message.id} />
        </details>}
      </li>})}
    </ol>
  </details>
}
