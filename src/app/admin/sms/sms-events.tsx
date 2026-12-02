import { useId, useState } from 'react'
import Link from '@/components/AppLink'
import { normalizeMobile, SMS_GROUPS, renderTemplate } from '@/modules/sms/domain/sms'
import { SMS_READY_TEMPLATES } from '@/modules/sms/domain/templates'
import {
  fa, maxPatternParams, paramNameValid, savedEventReadiness, smsSources, smsStatuses,
  type Config, type EventDef, type EventSetting, type MappingDrafts, type MappingRow, type RunSmsAction,
} from './sms-ui'

const sample: Record<string, string> = {
  name: 'مشتری نمونه', brand: 'موبوکام', title: 'وضعیت سفارش شما تغییر کرد',
  body: 'سفارش برای تحویل آماده شد.', link: 'https://example.com/dashboard',
  form: 'درخواست تعمیر', stage: 'آمادهٔ تحویل', message: 'جزئیات را در درخواست‌های من ببینید.',
  invoice: '۱۲۳۴', order: '۱۲۳۴', amount: '۵۰۰٬۰۰۰ تومان', hours: '۲۴',
  subject: 'پیگیری سفارش', kind: 'درخواست مرجوعی',
}
const variables: Record<string, string> = {
  name: 'نام مشتری', brand: 'نام برند', title: 'عنوان', body: 'شرح', link: 'پیوند',
  form: 'نام فرم', stage: 'مرحلهٔ کار', message: 'پیام مرحله', invoice: 'شماره فاکتور',
  order: 'شماره سفارش', amount: 'مبلغ', hours: 'ساعت', subject: 'موضوع', kind: 'نوع درخواست',
}
type Inspection = { code: string; status: string; parameters: string[] }
type TestResult = { sent: boolean; status: string; logId: number | null }

function EventPrerequisites({ event }: { event: EventDef }) {
  if (event.id === 'FORM_STAGE') return <p className="sms-prerequisite">
    در <Link href="/admin/forms">فرم‌ها و پاسخ‌ها</Link>، پیام مرحلهٔ کار را بنویسید و ارسال پیامک آن مرحله را فعال کنید. اطلاع‌رسانی اینجا قالب مشترک را تعیین می‌کند.
  </p>
  if (event.id === 'CRM_BIRTHDAY') return <p className="sms-prerequisite">
    در <Link href="/admin/crm/engagement">ارتباط با مشتری</Link> سفر تولد را فعال کنید. تاریخ تولد، رضایت بازاریابی و شمارهٔ تأییدشدهٔ مشتری برای ارسال لازم‌اند.
  </p>
  return null
}

function ParamsEditor({ event, rows, disabled, onChange }: {
  event: EventDef
  rows: MappingRow[] | null
  disabled: boolean
  onChange: (rows: MappingRow[] | null) => void
}) {
  const fieldId = useId()
  const sources = smsSources(event)
  function addRow() {
    if (!rows || rows.length >= maxPatternParams) return
    let index = 0
    while (rows.some(row => row.key === `new-${index}`)) index++
    onChange([...rows, { key: `new-${index}`, name: '', source: '' }])
  }
  return <fieldset className="sms-inset" disabled={disabled}>
    <legend>پارامترهای الگو</legend>
    {!rows ? <>
      <p className="sms-prerequisite">روش قدیمی همهٔ متغیرهای رویداد را به پنل می‌فرستد. برای الگوی تأییدشده، تنها نام‌هایی را ثبت کنید که پنل می‌پذیرد.</p>
      <button type="button" className="btn btn-ghost" onClick={() => onChange([])}>تعریف پارامترهای دقیق</button>
    </> : <>
      <p className="muted" id={fieldId}>نام پارامتر را از IPPanel بگیرید و مقدار آن را از داده‌های همین رویداد انتخاب کنید.</p>
      {!rows.length && <p className="sms-prerequisite">نگاشت خالی ذخیره می‌شود. از این حالت برای الگوی بدون پارامتر استفاده کنید.</p>}
      {rows.map((row, index) => {
        const name = row.name.trim()
        const badName = !paramNameValid(name) || rows.some(item => item.key !== row.key && item.name.trim() === name)
        const change = (patch: Partial<MappingRow>) => onChange(rows.map(item => item.key === row.key ? { ...item, ...patch } : item))
        return <div key={row.key} className="sms-param-row">
          <label className="studio-field">
            <span>نام پارامتر در IPPanel</span>
            <input className="input" dir="ltr" value={row.name} maxLength={50} required
              aria-invalid={badName} aria-describedby={fieldId}
              onChange={event => change({ name: event.target.value })} placeholder="customer_name" />
          </label>
          <label className="studio-field">
            <span>منبع مقدار</span>
            <select className="input" value={row.source} required aria-invalid={!sources.includes(row.source)}
              onChange={event => change({ source: event.target.value })}>
              <option value="">منبع را انتخاب کنید</option>
              {sources.map(source => <option key={source} value={source}>{variables[source] || source} ({source})</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-ghost" aria-label={`حذف پارامتر ${fa(index + 1)}`}
            onClick={() => onChange(rows.filter(item => item.key !== row.key))}>حذف</button>
        </div>
      })}
      <div className="sms-inline-actions">
        <button type="button" className="btn btn-ghost" disabled={rows.length >= maxPatternParams} onClick={addRow}>افزودن پارامتر</button>
        <button type="button" className="btn btn-ghost" onClick={() => onChange(null)}>بازگشت به روش قدیمی</button>
      </div>
    </>}
  </fieldset>
}

function EventCard({ event, setting, saved, dirty, mapDraft, busy, onEdit, onMap, run, onLog }: {
  event: EventDef
  setting: EventSetting
  saved: Config
  dirty: boolean
  mapDraft: MappingRow[] | null | undefined
  busy: string
  onEdit: (patch: Partial<EventSetting>) => void
  onMap: (rows: MappingRow[] | null) => void
  run: RunSmsAction
  onLog: (event: string) => void
}) {
  const [phone, setPhone] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [unanswered, setUnanswered] = useState<{ phone: string; revision: string; attemptId: string } | null>(null)
  const [notice, setNotice] = useState<{ text: string; error: boolean; logId?: number } | null>(null)
  const [inspected, setInspected] = useState<{ revision: string; pattern: Inspection } | null>(null)
  const zones = useId()
  const savedSetting = saved.events[event.id]
  const patternMode = !!setting.pattern.trim()
  const inspection = inspected?.revision === saved.revision && inspected.pattern.code === setting.pattern.trim()
    ? inspected.pattern : null
  const rows = mapDraft !== undefined ? mapDraft : setting.params === undefined ? null
    : Object.entries(setting.params).map(([name, source]) => ({ key: `stored-${name}`, name, source }))
  const readiness = savedEventReadiness(saved, event, savedSetting)
  const mappingMismatch = inspection && rows && (
    rows.length !== inspection.parameters.length || inspection.parameters.some(name => !rows.some(row => row.name.trim() === name))
  )

  async function inspect() {
    setNotice(null)
    const result = await run<{ pattern: Inspection }>('inspect-pattern', { event: event.id, revision: saved.revision }, `inspect-${event.id}`)
    if (!result.ok) { setNotice({ text: result.error, error: true }); return }
    setInspected({ revision: saved.revision, pattern: result.data.pattern })
  }

  function importNames(pattern: Inspection) {
    const sources = smsSources(event)
    onMap(pattern.parameters.map(name => ({
      key: `from-pattern-${name}`, name,
      source: rows?.find(row => row.name === name)?.source || (sources.includes(name) ? name : ''),
    })))
    setNotice({ text: 'پارامترها وارد فرم شدند. منبع مقدار هر پارامتر را بررسی کنید و تغییرات را ذخیره کنید.', error: false })
  }

  async function testEvent(retry = false) {
    const recipient = normalizeMobile(phone)
    const sameAttempt = unanswered?.phone === recipient && unanswered.revision === saved.revision ? unanswered : null
    if (dirty || busy || !recipient || !saved.ready || !savedSetting?.enabled || (retry ? !sameAttempt : !confirmed)) return
    const attempt = retry && sameAttempt ? sameAttempt : { phone: recipient, revision: saved.revision, attemptId: crypto.randomUUID() }
    setNotice(null)
    setConfirmed(false)
    setUnanswered(null)
    const result = await run<TestResult>('event-test', { event: event.id, ...attempt, confirm: true }, `test-${event.id}`)
    if (!result.ok) {
      const uncertain = result.status === 0 || result.status >= 500
      if (uncertain) setUnanswered(attempt)
      setNotice({ text: uncertain ? 'نتیجهٔ درخواست مشخص نشد. گزارش ارسال را بررسی کنید یا همان درخواست را دوباره پیگیری کنید.' : result.error, error: true })
      return
    }
    const { sent, status, logId } = result.data
    const text = sent && status === 'SENT' ? 'پیامک نمونه در پنل IPPanel پذیرفته شد.'
      : status === 'UNKNOWN' ? 'نتیجهٔ پذیرش مشخص نیست. پیش از تلاش دوباره گزارش را بررسی کنید.'
      : `نتیجهٔ آزمایش: ${smsStatuses[status] || 'پذیرش تأیید نشد'}`
    setNotice({ text, error: !sent || status !== 'SENT', ...(logId && { logId }) })
  }

  return <article className={`card sms-event${setting.enabled ? ' is-on' : ''}`}>
    <div className="sms-heading-row">
      <h3>{event.label}</h3>
      <label className="studio-switch"><input type="checkbox" checked={setting.enabled} disabled={!!busy} aria-label={`فعال باشد: ${event.label}`}
        onChange={value => onEdit({ enabled: value.target.checked })} />فعال</label>
    </div>
    <dl className="sms-facts sms-event-facts">
      <div><dt>روش ارسال</dt><dd>{patternMode ? 'الگوی IPPanel' : 'متن آزاد'}</dd></div>
      <div><dt>گیرنده</dt><dd>{event.id === 'FORM_STAGE' ? 'شمارهٔ ثبت‌شده در درخواست؛ برای حساب متصل با اجازهٔ اطلاع‌رسانی' : event.audience === 'user' ? 'مشتری با شمارهٔ تأییدشده و اجازهٔ اطلاع‌رسانی' : 'شماره‌های مدیران در تنظیمات اتصال'}</dd></div>
      <div><dt>وضعیت ذخیره‌شده</dt><dd>{readiness}</dd></div>
    </dl>
    <details className="sms-event-details">
      <summary aria-label={`ویرایش و آزمایش ${event.label}`}>ویرایش و آزمایش</summary>
      <div className="sms-event-edit">
        <EventPrerequisites event={event} />
        <label className="studio-field">
          <span>کد الگوی تأییدشده در IPPanel</span>
          <input className="input" dir="ltr" value={setting.pattern} maxLength={60}
            disabled={!!busy} onChange={value => onEdit({ pattern: value.target.value })}
            aria-describedby={`${zones}-method`} placeholder="خالی برای ارسال متن آزاد" />
        </label>
        <small id={`${zones}-method`}>وقتی کد الگو ثبت باشد، متن و قالب پیام را پنل IPPanel تعیین می‌کند.</small>
        {patternMode ? <>
          <div className="sms-inline-actions">
            <button type="button" className="btn btn-ghost" disabled={!!busy || dirty || !saved.hasKey || !savedSetting?.pattern}
              onClick={() => void inspect()}>{busy === `inspect-${event.id}` ? 'در حال خواندن الگو…' : 'خواندن پارامترها از IPPanel'}</button>
            <small>این بررسی از الگوی ذخیره‌شده می‌خواند و پیامکی نمی‌فرستد.</small>
          </div>
          {inspection && <div className="sms-inset" role="status">
            <b>الگوی <bdi>{inspection.code}</bdi></b>
            <p className="muted">وضعیت در IPPanel: {inspection.status.toLowerCase() === 'active' ? 'فعال' : <bdi>{inspection.status}</bdi>}</p>
            <p>{inspection.parameters.length ? <>پارامترهای پنل <bdi>{inspection.parameters.join(', ')}</bdi></> : 'این الگو پارامتری ندارد.'}</p>
            {mappingMismatch && <p className="sms-prerequisite">نام‌های تنظیم‌شده با پارامترهای پنل یکسان نیستند.</p>}
            <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => importNames(inspection)}>افزودن پارامترها به فرم</button>
          </div>}
          <ParamsEditor event={event} rows={rows} disabled={!!busy} onChange={onMap} />
        </> : <>
          <label className="studio-field">
            <span>متن پیامک</span>
            <textarea className="input" rows={3} value={setting.text} maxLength={500}
              disabled={!!busy} onChange={value => onEdit({ text: value.target.value })} />
            <small>متغیرهای قابل استفاده <bdi>{smsSources(event).map(name => `{${name}}`).join(' ')}</bdi></small>
          </label>
          <div className="sms-inline-actions">
            {SMS_READY_TEMPLATES.filter(item => 'event' in item && item.event === event.id).map(item =>
              <button key={item.id} type="button" className="btn btn-ghost" disabled={!!busy}
                onClick={() => onEdit({ text: item.text })}>متن آمادهٔ {item.label}</button>)}
          </div>
          <div className="sms-preview"><b>پیش‌نمایش با دادهٔ نمونه</b><p>{renderTemplate(setting.text, sample)}</p></div>
        </>}
        <fieldset className="sms-inset" disabled={!!busy}>
          <legend>آزمایش با تنظیمات ذخیره‌شده</legend>
          {dirty ? <p className="sms-prerequisite">برای آزمایش یا خواندن الگو، تغییرات فرم را ذخیره کنید.</p>
            : !saved.ready || !savedSetting?.enabled ? <p className="sms-prerequisite">{readiness}. اتصال و رویداد را فعال و ذخیره کنید.</p>
            : <p className="muted">داده‌های نمونه به یک شماره ارسال می‌شوند و هزینهٔ یک ارسال واقعی دارند.</p>}
          <label className="studio-field">
            <span>گیرندهٔ پیامک آزمایشی</span>
            <input className="input" type="tel" inputMode="tel" dir="ltr" value={phone} maxLength={24}
              onChange={value => { setPhone(value.target.value); setConfirmed(false); setUnanswered(null); setNotice(null) }} placeholder="09121234567" />
          </label>
          <label className="studio-switch"><input type="checkbox" checked={confirmed} disabled={!normalizeMobile(phone) || dirty}
            onChange={value => setConfirmed(value.target.checked)} />ارسال یک پیامک واقعی به همین شماره را تأیید می‌کنم</label>
          <button type="button" className="btn btn-primary" disabled={dirty || !saved.ready || !savedSetting?.enabled || !confirmed || !normalizeMobile(phone)}
            onClick={() => void testEvent()}>{busy === `test-${event.id}` ? 'در حال ارسال نمونه…' : 'ارسال پیامک آزمایشی'}</button>
          {unanswered?.revision === saved.revision && <button type="button" className="btn btn-ghost" disabled={dirty}
            onClick={() => void testEvent(true)}>پیگیری همان درخواست آزمایشی</button>}
        </fieldset>
        {notice && <div className={`xm-notice${notice.error ? ' is-error' : ''}`} role={notice.error ? 'alert' : 'status'}>
          {notice.text} {notice.logId && <>شمارهٔ گزارش {fa(notice.logId)}. <button className="btn btn-ghost" type="button" onClick={() => onLog(`TEST_${event.id}`)}>گزارش ارسال</button></>}
        </div>}
      </div>
    </details>
  </article>
}

export default function SmsEvents({ config, saved, events, mappings, dirty, canSave, busy, onEdit, onMap, onSave, run, onLog }: {
  config: Config
  saved: Config
  events: EventDef[]
  mappings: MappingDrafts
  dirty: boolean
  canSave: boolean
  busy: string
  onEdit: (id: string, patch: Partial<EventSetting>) => void
  onMap: (id: string, rows: MappingRow[] | null) => void
  onSave: () => void
  run: RunSmsAction
  onLog: (event: string) => void
}) {
  const [search, setSearch] = useState('')
  const [onlyEnabled, setOnlyEnabled] = useState(false)
  const filter = search.trim().toLowerCase()
  const visible = events.filter(event => (!onlyEnabled || config.events[event.id]?.enabled) &&
    (event.label + ' ' + event.id).toLowerCase().includes(filter))
  return <section className="sms-events" aria-label="تنظیم اطلاع‌رسانی رویدادها">
    <div className="sms-tools card">
      <label className="studio-field"><span>جستجوی رویداد</span><input className="input" type="search" value={search} disabled={!!busy} onChange={event => setSearch(event.target.value)} /></label>
      <label className="studio-switch"><input type="checkbox" checked={onlyEnabled} disabled={!!busy} onChange={event => setOnlyEnabled(event.target.checked)} />فقط فعال‌ها</label>
      <button type="button" className="btn btn-primary" disabled={!!busy || !canSave} onClick={onSave}>ذخیرهٔ رویدادها</button>
    </div>
    {dirty && <p className="sms-prerequisite" role="status">ویرایش‌های فرم هنوز ذخیره نشده‌اند.</p>}
    {!visible.length && <p role="status" className="muted">رویدادی با این جستجو پیدا نشد.</p>}
    {SMS_GROUPS.map(({ id, label }) => {
      const group = visible.filter(event => event.group === id)
      return group.length > 0 && <section key={id} className="sms-event-group" aria-labelledby={`sms-group-${id}`}>
        <h2 id={`sms-group-${id}`}>{label}</h2>
        {group.map(event => <EventCard key={event.id} event={event}
          setting={config.events[event.id] || { enabled: false, text: event.template, pattern: '' }}
          saved={saved} dirty={dirty} busy={busy} mapDraft={mappings[event.id]}
          onEdit={patch => onEdit(event.id, patch)} onMap={rows => onMap(event.id, rows)} run={run} onLog={onLog} />)}
      </section>
    })}
  </section>
}
