import styles from './CloudAddress.module.css'
import Link from '@/components/AppLink'
import { CLOUD_ENTRIES } from '@/modules/site/domain/section-hosts'

type Props = {
  value: string
  saved: string
  busy: boolean
  invalid: boolean
  onChange: (value: string) => void
  onSave: () => void
}

export default function CloudAddress({ value, saved, busy, invalid, onChange, onSave }: Props) {
  const host = value.trim().toLowerCase()
  const example = 'cloud.mobocom.net'
  return <section className="sa-card" aria-labelledby="cloud-address-title">
    <header className="sa-card-head"><h2 id="cloud-address-title">آدرس ابر موبوکام</h2><small>یک زیردامنه برای همهٔ سرویس‌ها</small></header>
    <p className="sa-hint">ابتدا DNS و گواهی SSL را در <Link href="/admin/server/domains" className="sa-link">مدیریت دامنه‌ها</Link> تنظیم کنید. نشانی پنل ابر کاربر را برای ورود و ادامهٔ نشست به دامنهٔ اصلی هدایت می‌کند.</p>
    <label className="sa-field">
      <span>زیردامنهٔ ابر</span>
      <input className="input" dir="ltr" value={value} maxLength={253} autoComplete="off" spellCheck={false}
        placeholder={example} disabled={busy} aria-invalid={invalid} aria-describedby="cloud-host-help"
        onChange={event => onChange(event.target.value)} />
    </label>
    <p id="cloud-host-help" className={invalid ? 'ga-issues' : 'sa-sub'}>
      {invalid ? 'نام زیردامنه را بدون پروتکل، مسیر یا پورت وارد کنید.' : host ? 'پیش‌نمایش مسیرها پس از ذخیره' : 'نمونهٔ مسیرها با زیردامنهٔ ابر. با ذخیرهٔ فیلد خالی، لینک‌ها به دامنهٔ اصلی برمی‌گردند.'}
    </p>
    {!invalid && <dl className={styles.routes}>{CLOUD_ENTRIES.map(({ base, path, label }) =>
      <div key={base}><dt>{label}</dt><dd><bdi dir="ltr">{host || example}{path === '/' ? '' : path}</bdi></dd></div>
    )}
      <div><dt>پنل ابر</dt><dd><bdi dir="ltr">{host || example}/dashboard</bdi></dd></div>
    </dl>}
    <button type="button" className="btn btn-primary" disabled={busy || invalid || host === saved} onClick={onSave}>ذخیرهٔ زیردامنهٔ ابر</button>
  </section>
}
