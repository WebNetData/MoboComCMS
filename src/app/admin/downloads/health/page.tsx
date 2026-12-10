'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { DeskFilters, DeskSelect } from '@/components/admin/DeskFilters'
import { Pager, useJson } from '../../store/shared'
import styles from './health.module.css'
type Settings = { enabled: boolean; hosts: string[]; intervalHours: number; batchSize: number }
type Health = { id: number; title: string; sourceKey: string; status: string; detail: string; failureCount: number; checkedAt: string | null; lastSuccessAt: string | null; nextCheckAt: string; editHref: string }
const formatter = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const date = (value: string | null) => value ? formatter.format(new Date(value)) : '—'
const statuses: Record<string, string> = { PENDING: 'در انتظار بررسی', OK: 'پاسخ موفق', FAILED: 'نیازمند رسیدگی', SKIPPED: 'خارج از میزبان‌های مجاز' }
type ObservationPage = { links: Health[]; total: number; page: number; pages: number }
export default function LinkHealthPage() {
  const [settings, setSettings] = useState<Settings | null>(null), [revision, setRevision] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState({ status: '', source: '', timing: '', failures: '', sort: '', page: '1' })
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const observations = useJson<ObservationPage>('/api/admin/downloads/health?' + new URLSearchParams({ view: 'observations', ...filters }))
  const results = observations.error || observations.loading ? null : observations.data
  useEffect(() => { const controller = new AbortController(); fetch('/api/admin/downloads/health?view=settings', { cache: 'no-store', signal: controller.signal }).then(async response => { const body = await response.json(); if (!response.ok) throw Error(body.error); if (!controller.signal.aborted) { setSettings(body.settings); setRevision(body.settingsRevision) } }).catch(cause => { if (!controller.signal.aborted) setError(cause.message) }); return () => controller.abort() }, [attempt])
  async function send(action: string) {
    setBusy(true); setError(''); setNotice('')
    try { const response = await fetch('/api/admin/downloads/health', { method: 'POST', headers: { 'content-type': 'application/json', 'if-match': revision }, body: JSON.stringify({ action, settings }) }), data = await response.json(); if (!response.ok) throw Error(data.error); if (data.settingsRevision) setRevision(data.settingsRevision); setNotice(action === 'save' ? 'تنظیمات ذخیره شد' : 'فهرست منابع تازه شد؛ بررسی در صف موجود اجرا می‌شود'); setAttempt(value => value + 1); void observations.reload() } catch (cause) { setError(cause instanceof Error ? cause.message : 'انجام نشد') } finally { setBusy(false) }
  }
  return <section className={styles.page} aria-label="پایش سلامت لینک‌ها"><header><h1>سلامت لینک‌های دانلود و پخش</h1><p>بررسی پاسخ سرور با بودجهٔ محدود؛ پاسخ موفق به معنی تأیید محتوای فایل یا پخش کامل نیست.</p><Link href="/admin/downloads">صف گزارش‌ها و تنظیمات دانلود</Link> · <Link href="/admin/monitoring">وضعیت اجرای کارها</Link></header>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}<button type="button" className="btn" onClick={() => { setError(''); if (!settings || error) setAttempt(value => value + 1); void observations.reload() }} disabled={busy}>تازه‌سازی وضعیت</button>
    {settings ? <form className={styles.card} onSubmit={event => { event.preventDefault(); void send('save') }}><h2>برنامهٔ پایش</h2><label className={styles.toggle}><input type="checkbox" checked={settings.enabled} onChange={event => setSettings({ ...settings, enabled: event.target.checked })} /> پایش دوره‌ای فعال باشد</label>
      <label>میزبان‌های مجاز، هر نام در یک خط<textarea className="input" rows={3} value={settings.hosts.join('\n')} onChange={event => setSettings({ ...settings, hosts: event.target.value.split('\n') })} placeholder="files.example.com" /></label><small>فقط نام دقیق میزبان عمومی؛ تغییر مسیر نیز باید در همین فهرست باشد. شبکهٔ داخلی و نشانی دارای رمز بررسی نمی‌شوند.</small>
      <label>فاصلهٔ بررسی، ساعت<input type="number" min={6} max={168} className="input" value={settings.intervalHours} onChange={event => setSettings({ ...settings, intervalHours: Number(event.target.value) })} /></label><label>حداکثر لینک در هر نوبت<input type="number" min={1} max={3} className="input" value={settings.batchSize} onChange={event => setSettings({ ...settings, batchSize: Number(event.target.value) })} /></label>
      <div className={styles.actions}><button type="submit" className="btn btn-primary" disabled={busy}>ذخیرهٔ برنامه</button><button type="button" className="btn" disabled={busy} onClick={() => void send('refresh')}>افزودن منابع تازه به فهرست بررسی</button></div></form> : !error && <p role="status">در حال دریافت…</p>}
    <section className={styles.card}>
      <h2>آخرین نتیجهٔ منابع</h2>
      <p>پس از دو خطای متوالیِ لینک فایل، یک گزارش در صف دانلودها ثبت می‌شود. خطای موسیقی را از همین فهرست پیگیری کنید.</p>
      <DeskFilters label="فیلترهای پایش لینک">
        <DeskSelect label="نتیجهٔ پایش" value={filters.status} onChange={status => filter({ status })} options={[['', 'همه'], ...Object.entries(statuses)]} />
        <DeskSelect label="نوع منبع" value={filters.source} onChange={source => filter({ source })} options={[['', 'همه'], ['link', 'لینک‌های محتوا'], ['track', 'آهنگ‌ها']]} />
        <DeskSelect label="زمان‌بندی بررسی" value={filters.timing} onChange={timing => filter({ timing })} options={[['', 'همه'], ['due', 'موعد رسیده'], ['upcoming', 'موعد آینده'], ['never', 'بررسی‌نشده']]} />
        <DeskSelect label="خطاهای متوالی" value={filters.failures} onChange={failures => filter({ failures })} options={[['', 'همه'], ['repeat', 'دست‌کم دو خطا']]} />
        <DeskSelect label="ترتیب نتایج" value={filters.sort} onChange={sort => filter({ sort })} options={[['', 'آخرین بررسی'], ['due', 'نزدیک‌ترین موعد']]} />
        {results && <small role="status">{results.total.toLocaleString('fa-IR')} منبع</small>}
      </DeskFilters>
      {observations.error && <p role="alert">{observations.error} <button type="button" className="btn btn-secondary btn-sm" onClick={() => void observations.reload()}>تلاش دوباره</button></p>}
      {!results && !observations.error && <p role="status">در حال دریافت نتایج…</p>}
      {results && !results.links.length && <p>منبعی با این فیلترها پیدا نشد.</p>}
      {!!results?.links.length && <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="فهرست نتایج پایش؛ برای دیدن همهٔ ستون‌ها پیمایش کنید">
        <table className={styles.table}><thead><tr><th scope="col">محتوا</th><th scope="col">نتیجه</th><th scope="col">زمان‌ها</th><th scope="col">اقدام</th></tr></thead>
          <tbody>{results.links.map(row => <tr key={row.id}>
            <td>{row.title}<small><bdi>{row.sourceKey}</bdi></small></td>
            <td>{statuses[row.status] || row.status}<p>{row.detail}</p><small>{row.failureCount.toLocaleString('fa-IR')} خطای متوالی</small></td>
            <td><p>بررسی {date(row.checkedAt)}</p><p>موفقیت {date(row.lastSuccessAt)}</p><p>موعد {date(row.nextCheckAt)}</p></td>
            <td>{row.editHref && <Link className="btn btn-ghost" href={row.editHref}>اصلاح یا انتخاب لینک جایگزین</Link>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {results && <Pager page={results.page} pages={results.pages} onPage={page => filter({ page: String(page) })} />}
    </section>
  </section>
}
