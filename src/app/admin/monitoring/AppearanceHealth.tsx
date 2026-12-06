import Link from '@/components/AppLink'
import { sectionThemeLabels, type SectionThemeHealth, type SectionThemeStatus, type ThemeRuntimeEvent } from '@/themes/section-status'
import styles from './appearance-health.module.css'

const number = new Intl.NumberFormat('fa-IR')
const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' })
const states = {
  fallback: { label: 'بازگشت به ظاهر والد', order: 0 },
  unavailable: { label: 'بررسی ناموفق', order: 1 },
  available: { label: 'قالب مستقل در دسترس', order: 2 },
  inherited: { label: 'ظاهر والد', order: 3 },
} satisfies Record<SectionThemeStatus['state'], { label: string; order: number }>
const summaryStates = ['available', 'inherited', 'fallback', 'unavailable'] as const

const runtimeCopy = {
  server: {
    title: 'رخدادهای زمان اجرای ظاهر',
    empty: 'در گزارش اخیر این نمونهٔ سرور رخدادی ثبت نشده است.',
    detail: 'نمایش با ظاهر والد ادامه یافت.',
    packages: 'نمایش با پوستهٔ اصلی ادامه یافت.',
  },
  browser: {
    title: 'گزارش‌های مرورگر از بارگیری ظاهر',
    empty: 'این نمونهٔ سرور گزارش تازه‌ای از مرورگر دریافت نکرده است.',
    detail: 'مرورگر اعمال نشدن استایل درون‌خطی قالب را گزارش کرد.',
    packages: 'مرورگر به شیوه‌نامهٔ نمایشی بسته‌ها دسترسی نداشت.',
  },
}

function RuntimeReports({ events, source }: { events?: ThemeRuntimeEvent[]; source: keyof typeof runtimeCopy }) {
  const copy = runtimeCopy[source]
  const titleId = source === 'server' ? 'appearance-runtime-title' : 'appearance-browser-title'
  return <section className={styles.runtime} aria-labelledby={titleId}>
    <h3 id={titleId}>{copy.title}</h3>
    {events === undefined ? <p>گزارش رخدادها در دسترس نیست.</p> : events.length === 0
      ? <p>{copy.empty}</p>
      : <ul>
        {events.map(item => <li key={`${item.scope}-${item.at}`}>
          <div>
            <strong>{item.scope === 'package-layer' ? 'لایهٔ نمایشی بسته‌ها' : sectionThemeLabels[item.scope]}</strong>
            <p>{item.scope === 'package-layer' ? copy.packages : copy.detail}</p>
          </div>
          <time dateTime={item.at}>{time.format(new Date(item.at))}</time>
        </li>)}
      </ul>}
  </section>
}

export default function AppearanceHealth({ appearance, runtime, browser }: {
  appearance: SectionThemeHealth
  runtime?: ThemeRuntimeEvent[]
  browser?: ThemeRuntimeEvent[]
}) {
  const sections = appearance && [...appearance].sort((left, right) => states[left.state].order - states[right.state].order)
  return <section className={`sa-card ${styles.panel}`} aria-labelledby="monitoring-appearance">
    <header className={styles.header}>
      <div>
        <h2 id="monitoring-appearance">وضعیت قالب‌های بخش‌ها</h2>
        <p>تخصیص قالب با رجیستری و مجوز همان بخش بررسی می‌شود.</p>
      </div>
      <Link href="/admin/studio?tab=themes" className="btn btn-ghost">قالب‌ها در استودیو</Link>
    </header>
    {sections ? <>
      <dl className={styles.summary}>
        {summaryStates.map(state => <div key={state} data-state={state}>
          <dt>{states[state].label}</dt>
          <dd>{number.format(sections.filter(item => item.state === state).length)}</dd>
        </div>)}
      </dl>
      <details className={styles.details}>
        <summary>جزئیات {number.format(sections.length)} بخش</summary>
        <ul className={styles.sections}>
          {sections.map(item => <li key={item.target} data-state={item.state}>
            <div className={styles.sectionHeading}>
              <strong>{sectionThemeLabels[item.target]}</strong>
              <span className={styles.status}>{states[item.state].label}</span>
            </div>
            {item.state === 'available' && <p className={styles.selection}>
              <bdi>{item.name}</bdi> <span>نسخهٔ <bdi dir="ltr">{item.version}</bdi></span>
            </p>}
            {(item.state === 'fallback' || item.state === 'unavailable') && <p className={styles.selection}>
              قالب انتخاب‌شده <bdi dir="ltr">{item.id}</bdi>
            </p>}
          </li>)}
        </ul>
      </details>
    </> : <p className={styles.notice}>خواندن تنظیمات قالب ممکن نشد. در به‌روزرسانی بعدی دوباره بررسی می‌شود.</p>}
    <RuntimeReports events={runtime} source="server" />
    <RuntimeReports events={browser} source="browser" />
  </section>
}
