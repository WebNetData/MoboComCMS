import Link from '@/components/AppLink'
import d from './ReceivingSetup.module.css'

type Step = 'account' | 'gateway' | 'sms'
const steps: { id: Step; title: string; href: string; description: string }[] = [
  { id: 'account', title: 'حساب مقصد', href: '/admin/bank-accounts', description: 'وجه به کدام کارت یا حساب واریز شود؟ مشخصات و کاربرد حساب را ثبت کنید.' },
  { id: 'gateway', title: 'روش پرداخت و مقصد', href: '/admin/gateways', description: 'مشتری چگونه پرداخت کند؟ درگاه را فعال و حساب ثابت یا فهرست مشترک را انتخاب کنید.' },
  { id: 'sms', title: 'اتصال پیامک و آزمون', href: '/admin/mobocom-pay/settings#pay-sms-sources', description: 'واریز چگونه تشخیص داده شود؟ پیامک همان حساب را متصل کنید و نتیجهٔ تحلیل و تطبیق را بررسی کنید.' },
]

/** Navigation explains the existing owners; it never infers checkout eligibility. */
export default function ReceivingSetupGuide({ current, payEnabled = true }: { current: Step; payEnabled?: boolean }) {
  return <section className={d.guide} aria-labelledby="receiving-setup-title">
    <div className={d.heading}>
      <h2 id="receiving-setup-title">راه‌اندازی دریافت بانکی</h2>
      <p>حساب، مقصد پول است؛ درگاه، روش پرداخت مشتری؛ منبع پیامک، اتصال تشخیص واریز به همان حساب.</p>
    </div>
    <ol className={d.steps}>
      {steps.filter(step => payEnabled || step.id !== 'sms').map((step, index) => <li key={step.id} data-current={step.id === current}>
        <span className={d.number} aria-hidden="true">{(index + 1).toLocaleString('fa-IR')}</span>
        <div><Link href={step.href} aria-current={step.id === current ? 'step' : undefined}>{step.title}</Link><p>{step.description}</p></div>
      </li>)}
    </ol>
    {payEnabled && <Link href="/admin/mobocom-pay/settings#pay-receiving-readiness">بررسی آمادگی حساب، درگاه و پایانه</Link>}
    {payEnabled && <details className={d.details}>
      <summary>پایانهٔ پذیرنده چه نقشی دارد؟</summary>
      <p>پایانه، اتصال وب‌سایت، ربات یا لینک پرداخت یک پذیرنده است. مجوز درگاه‌های پذیرنده و پایانه تعیین می‌کند کدام روش به مشتری ارائه شود. کارتِ تعیین‌شده برای پایانه باید با حساب‌های مجاز همان درگاه سازگار باشد؛ با انتخاب کارت، منبع پیامک خودکار ساخته نمی‌شود.</p>
      <Link href="/admin/mobocom-pay/merchants">بررسی پذیرنده، پایانه و کارت مقصد</Link>
    </details>}
    <p className={d.note}>{payEnabled
      ? 'فعال بودن حساب یا دریافت پاسخ موفق از SMS Forwarder، به معنی تأیید پرداخت نیست. نتیجهٔ مالی هر پیام در پایش بانکی مشخص می‌شود.'
      : 'موبوکام‌پی غیرفعال است. برای دریافت دستی، حساب عمومی و درگاه کارت‌به‌کارت را تنظیم کنید و رسید را بررسی کنید.'}</p>
  </section>
}
