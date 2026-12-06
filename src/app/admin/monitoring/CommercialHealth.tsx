import Link from '@/components/AppLink'
import type { UpdateHealth } from '@/modules/updater/server/service'
import type { RepositoryLicenseHealth } from '@/modules/repository/server/client/license-health'
import s from './commercial-health.module.css'

const dates = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium', timeStyle: 'short' })
const count = new Intl.NumberFormat('fa-IR')
const updateState = {
  available: { title: 'نسخهٔ جدید ثبت شده', tone: 'accent' },
  'none-found': { title: 'نسخهٔ جدیدی در بررسی ثبت نشد', tone: 'neutral' },
  stale: { title: 'نتیجهٔ بررسی قدیمی است', tone: 'warning' },
  failed: { title: 'آخرین بررسی ناموفق بود', tone: 'warning' },
  unchecked: { title: 'هنوز نتیجه‌ای ثبت نشده است', tone: 'neutral' },
  unavailable: { title: 'وضعیت بررسی در دسترس نیست', tone: 'warning' },
} as const satisfies Record<UpdateHealth['state'], { title: string; tone: string }>
const licenseState = {
  connected: 'مجوزهای همین سایت',
  disabled: 'مخزن غیرفعال است',
  disconnected: 'اتصالی برای مخزن ثبت نشده است',
  unavailable: 'وضعیت مجوزها در دسترس نیست',
} as const satisfies Record<RepositoryLicenseHealth['state'], string>
const licenseCounts = {
  valid: 'گواهی معتبر',
  expired: 'منقضی',
  revoked: 'لغوشده',
  invalid: 'نامعتبر',
} as const

function RecordedTime({ at }: { at?: string | null }) {
  return at ? <time dateTime={at}>{dates.format(new Date(at))}</time> : <span>ثبت نشده</span>
}

export default function CommercialHealth({ update, licenses }: {
  update?: UpdateHealth | null
  licenses?: RepositoryLicenseHealth | null
}) {
  const release = updateState[update?.state ?? 'unavailable']
  const repository = licenses?.state ?? 'unavailable'
  return <section className={`sa-card ${s.panel}`} aria-labelledby="commercial-health-title">
    <header>
      <h2 id="commercial-health-title">به‌روزرسانی و مجوزها</h2>
      <p>بر پایهٔ آخرین اطلاعات ثبت‌شده در این سایت</p>
    </header>
    <div className={s.cards}>
      <section className={s.card} aria-labelledby="update-health-title">
        <h3 id="update-health-title">نسخهٔ نرم‌افزار</h3>
        <p className={s.state} data-tone={release.tone}>{release.title}</p>
        <dl className={s.facts}>
          <div><dt>نسخهٔ نصب‌شده</dt><dd>{update?.current ? <bdi dir="ltr">{update.current}</bdi> : 'نامشخص'}</dd></div>
          {update?.latest && <div><dt>نسخهٔ جدید در سوابق</dt><dd><bdi dir="ltr">{update.latest}</bdi></dd></div>}
          <div><dt>زمان آخرین تلاش</dt><dd><RecordedTime at={update?.checkedAt} /></dd></div>
        </dl>
        <Link href="/admin/updates" className="btn btn-ghost">صفحهٔ به‌روزرسانی</Link>
      </section>
      <section className={s.card} aria-labelledby="license-health-title">
        <h3 id="license-health-title">مجوزهای مخزن</h3>
        <p className={s.state} data-tone={repository === 'unavailable' ? 'warning' : 'neutral'}>{licenseState[repository]}</p>
        {licenses?.state === 'connected' && (licenses.total > 0 ? <>
          <dl className={s.counts}>
            {Object.entries(licenseCounts).map(([key, label]) => {
              const value = licenses[key as keyof typeof licenseCounts]
              return <div key={key} data-attention={key !== 'valid' && value > 0 ? '' : undefined}>
                <dt>{label}</dt><dd>{count.format(value)}</dd>
              </div>
            })}
          </dl>
          {licenses.checked < licenses.total && <p className={s.hint}>{count.format(licenses.checked)} از {count.format(licenses.total)} مجوز بررسی شد.</p>}
          {licenses.unreachable > 0 && <p className={s.hint}>آخرین بررسی {count.format(licenses.unreachable)} مجوز کامل نشد.</p>}
          <dl className={s.facts}>
            <div><dt>آخرین تلاش ثبت‌شده</dt><dd><RecordedTime at={licenses.lastAttempt} /></dd></div>
          </dl>
        </> : <p className={s.hint}>مجوزی برای این سایت ثبت نشده است.</p>)}
        {repository !== 'disabled' && <Link href="/admin/repository" className="btn btn-ghost">مخزن و مجوزهای سایت</Link>}
      </section>
    </div>
  </section>
}
