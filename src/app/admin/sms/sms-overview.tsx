import Link from '@/components/AppLink'
import { fa, smsDate, type Config, type Diagnostics, type EventDef, type Tab } from './sms-ui'

const runtimeLabels: Record<Diagnostics['runtime']['status'], string> = {
  INTERNAL_CONFIGURED: 'زمان‌بند داخلی در تنظیمات مجاز است',
  EXTERNAL_REQUIRED: 'نیازمند زمان‌بند بیرونی',
  INACTIVE: 'اجرای داخلی در این سرور غیرفعال است',
}

export default function SmsOverview({ config, events, verified, diagnostics, stats, loading, onReload, onTab }: {
  config: Config
  events: EventDef[]
  verified: number
  diagnostics: Diagnostics | null
  stats: Record<string, number>
  loading: boolean
  onReload: () => void
  onTab: (tab: Tab) => void
}) {
  const enabled = events.filter(event => config.events[event.id]?.enabled).length
  const queue = diagnostics?.jobs
  return <section className="sms-overview" aria-label="آمادگی ارسال پیامک" aria-busy={loading}>
    <div className="sms-overview-grid">
      <article className="card sms-overview-card">
        <h2>آمادگی ارسال</h2>
        <strong>{config.ready ? 'پیکربندی ذخیره شده است' : 'نیاز به تکمیل تنظیمات'}</strong>
        {config.problems.length > 0 && <ul>{config.problems.map(problem => <li key={problem}>{problem}</li>)}</ul>}
        <p className="muted">اعتبار و دسترسی کلید را از بخش اتصال بررسی کنید.</p>
        <button type="button" className="btn btn-ghost" onClick={() => onTab('settings')}>اتصال و ورود پیامکی</button>
      </article>
      <article className="card sms-overview-card">
        <h2>اطلاع‌رسانی رویدادها</h2>
        <strong>{fa(enabled)} رویداد فعال از {fa(events.length)}</strong>
        <p className="muted">ارسال برای مشتری به شمارهٔ تأییدشده و اجازهٔ اطلاع‌رسانی او وابسته است. {fa(verified)} کاربر این شرایط را دارند.</p>
        <button type="button" className="btn btn-ghost" onClick={() => onTab('events')}>مدیریت رویدادها</button>
      </article>
      <article className="card sms-overview-card">
        <h2>ورود و ارسال‌های اخیر</h2>
        <dl className="sms-facts">
          <div><dt>ورود پیامکی</dt><dd>{config.otpReady ? 'آماده' : config.otpLogin ? 'اتصال ناقص' : 'خاموش'}</dd></div>
          <div><dt>پذیرش پنل در ۳۰ روز</dt><dd>{fa(stats.SENT || 0)}</dd></div>
          <div><dt>ناموفق در ۳۰ روز</dt><dd>{fa(stats.FAILED || 0)}</dd></div>
        </dl>
        <button type="button" className="btn btn-ghost" onClick={() => onTab('log')}>گزارش ارسال</button>
      </article>
    </div>
    <section className="card sms-overview-card" aria-labelledby="sms-queue-title">
      <div className="sms-heading-row">
        <div><h2 id="sms-queue-title">صف پیامک و زمان‌بند</h2><p className="muted">پس از بررسی نوبت ارسال، نتیجهٔ پذیرش، رد یا عبور از ارسال در گزارش ثبت می‌شود.</p></div>
        <button type="button" className="btn btn-ghost" disabled={loading} onClick={onReload}>بازخوانی وضعیت</button>
      </div>
      {queue && diagnostics ? <dl className="sms-facts sms-queue-facts">
        <div><dt>در انتظار</dt><dd>{fa(queue.pending)}</dd></div>
        <div><dt>کار ناموفق</dt><dd>{fa(queue.failed)}</dd></div>
        <div><dt>قدیمی‌ترین کار در انتظار</dt><dd>{smsDate(queue.oldestPendingAt)}</dd></div>
        <div><dt>پیکربندی زمان‌بند</dt><dd>{runtimeLabels[diagnostics.runtime.status]}</dd></div>
        <div><dt>آخرین دریافت نوبت اجرای صف</dt><dd>{smsDate(diagnostics.runtime.lastQueueClaimAt)}</dd></div>
      </dl> : <p className="muted">گزارش صف در دسترس نیست.</p>}
      <p className="muted">دریافت نوبت صف فقط شروع پردازش را نشان می‌دهد. نتیجهٔ پیام را در گزارش ارسال ببینید.</p>
      <Link href="/admin/monitoring" className="btn btn-ghost">پایش صف کارها</Link>
    </section>
  </section>
}
