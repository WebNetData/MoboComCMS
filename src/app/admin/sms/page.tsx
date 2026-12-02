'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { OTP_GROUPS, SMS_READY_TEMPLATES, type OtpGroup, type OtpTemplate } from '@/modules/sms/domain/templates'
import { latinDigits } from '@/shared/text/digits'
import './sms.css'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import SmsEvents from './sms-events'
import SmsOverview from './sms-overview'
import { smsStatuses as STATUS, validMapping, type ActionResult, type Config, type Diagnostics, type EventDef, type EventSetting, type Log, type MappingDrafts, type MappingRow, type Tab } from './sms-ui'

/** IPPanel SMS: connection, OTP login, per-event alerts, manual messages and the send log. */
export default function SmsPage() {
  const formsOn = useModuleEnabled('forms'), instoreOn = useModuleEnabled('instore')
  const otpGroups = OTP_GROUPS.filter(group => group.id !== 'repair' || formsOn).filter(group => group.id !== 'counter' || instoreOn)
  const [selectedOtpGroup, setOtpGroup] = useState<OtpGroup>('login')
  const otpGroup = otpGroups.some(group => group.id === selectedOtpGroup) ? selectedOtpGroup : 'login'
  const [filters, setFilters] = useState({ status: '', event: '', phone: '', days: '30', page: 1 })
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 1 })
  const [conflict, setConflict] = useState(false)
  const [tab, setTab] = useState<Tab>('overview')
  const [config, setConfig] = useState<Config | null>(null)
  const [savedConfig, setSavedConfig] = useState<Config | null>(null)
  const [mappings, setMappings] = useState<MappingDrafts>({})
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null)
  const [events, setEvents] = useState<EventDef[]>([])
  const [log, setLog] = useState<Log[]>([])
  const [stats, setStats] = useState<Record<string, number>>({})
  const [verified, setVerified] = useState(0)
  const [apiKey, setApiKey] = useState('')
  const [send, setSend] = useState({ to: 'phone', phone: '', text: '' })
  const [busy, setBusy] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const draftVersion = useRef(0)
  const loaded = useRef(false)
  const requestVersion = useRef(0)
  const mutating = useRef(false)
  const [hasDraft, setHasDraft] = useState(false)
  function markDraft() { draftVersion.current++; setHasDraft(true) }
  const editConfig = (next: Config) => { markDraft(); setConfig(next) }
  const editApiKey = (next: string) => { markDraft(); setApiKey(next) }
  const editMapping = (id: string, rows: MappingRow[] | null) => { markDraft(); setMappings(previous => ({ ...previous, [id]: rows })) }

  const load = useCallback(async (preserveDraft = false) => {
    const version = draftVersion.current
    const request = ++requestVersion.current
    if (filters.phone && filters.phone.length < 4) { setLoading(false); return false }
    setLoading(true)
    const query = new URLSearchParams({ ...filters, page: String(filters.page), pageSize: '30' })
    const response = await fetch('/api/admin/sms?' + query, { cache: 'no-store' }).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (request !== requestVersion.current) return false
    setLoading(false)
    if (!response?.ok) { setMessage({ text: data?.error || 'دریافت اطلاعات ناموفق بود', error: true }); return false }
    if (!preserveDraft && version === draftVersion.current) {
      setConfig(data.config); setMappings({}); setHasDraft(false); loaded.current = true
    }
    setSavedConfig(data.config); setDiagnostics(data.diagnostics ?? null)
    setEvents(data.events); setLog(data.log); setStats(data.stats); setVerified(data.verifiedUsers); setPagination(data.pagination)
    return true
  }, [filters])
  useEffect(() => { void load(loaded.current) }, [load])

  async function runAction<T>(action: string, body: Record<string, unknown>, busyKey = action): Promise<ActionResult<T>> {
    if (mutating.current) return { ok: false, error: 'درخواست دیگری در حال انجام است.', status: 409 }
    mutating.current = true
    setBusy(busyKey); setMessage(null)
    const response = await fetch('/api/admin/sms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(''); mutating.current = false
    if (response?.status === 409 || action === 'event-test') void load(true)
    if (!response?.ok || !data) return { ok: false, error: data?.error || 'انجام درخواست ممکن نشد.', status: response?.ok && !data ? 0 : response?.status || 0 }
    return { ok: true, data }
  }

  async function post(action: string, body: Record<string, unknown>, label: string) {
    const result = await runAction<{ queued?: number; truncated?: boolean; sent?: number | boolean; total?: number; credit?: number; unknown?: number }>(action, body)
    if (!result.ok) { setMessage({ text: result.error, error: true }); void load(true); return }
    const { data } = result
    const resultText = data?.queued !== undefined ? `${Number(data.queued).toLocaleString('fa-IR')} پیامک وارد صف شد؛ نتیجهٔ پذیرش پنل در گزارش ثبت می‌شود.${data.truncated ? ' این نوبت به ۵۰۰ گیرنده محدود شد؛ بقیهٔ گروه وارد صف نشده‌اند.' : ''}` : label.replace('{n}', String(data?.sent ?? '')).replace('{total}', String(data?.total ?? '')).replace('{credit}', Math.floor(Number(data?.credit || 0)).toLocaleString('fa-IR'))
    setMessage({ text: resultText + (Number(data?.unknown) > 0 ? ` نتیجهٔ ${Number(data.unknown).toLocaleString('fa-IR')} ارسال نامشخص است؛ پیش از ارسال مجدد گزارش را بررسی کنید.` : ''), error: Number(data?.unknown) > 0 })
    void load(true)
    return data
  }

  async function save() {
    if (!config || mutating.current) return
    const eventChanges: Record<string, Omit<EventSetting, 'params'> & { params?: Record<string, string> | null }> = { ...config.events }
    for (const [id, rows] of Object.entries(mappings)) {
      const event = events.find(candidate => candidate.id === id)
      if (rows && (!event || !validMapping(event, rows))) {
        setMessage({ text: `پارامترهای «${event?.label || id}» را بررسی کنید. نام‌ها باید یکتا باشند و برای هر نام، منبع مقدار تعیین شود.`, error: true })
        setTab('events')
        return
      }
      eventChanges[id] = { ...eventChanges[id], params: rows === null ? null : Object.fromEntries(rows.map(row => [row.name.trim(), row.source])) }
    }
    mutating.current = true
    const version = draftVersion.current
    setBusy('save'); setMessage(null)
    const response = await fetch('/api/admin/sms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...config, events: eventChanges, apiKey: apiKey || config.apiKey }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(''); mutating.current = false
    if (!response?.ok) { if (response?.status === 409) setConflict(true); setMessage({ text: response?.status === 409 ? 'تنظیمات تغییر کرده است؛ ویرایش‌های شما حفظ شده‌اند.' : data?.error || 'ذخیره نشد', error: true }); return }
    setConflict(false)
    requestVersion.current++
    setLoading(false)
    setSavedConfig(data.config)
    const unchanged = version === draftVersion.current
    if (unchanged) { setConfig(data.config); setApiKey(''); setMappings({}); setHasDraft(false) }
    else setConfig(current => current && ({ ...current, revision: data.config.revision }))
    setMessage({ text: unchanged ? 'تنظیمات پیامک ذخیره شد' : 'تنظیمات پیامک ذخیره شد؛ تغییرات جدید فرم هنوز ذخیره نشده‌اند', error: false })
  }

  if (!config || !savedConfig) return <div className="xm-page" dir="rtl">{message ? <div className="xm-notice is-error" role="alert">{message.text}<button type="button" className="btn btn-ghost" onClick={() => void load()}>تلاش دوباره</button></div> : <div className="tb-empty" role="status">در حال بارگذاری…</div>}</div>
  const revisionChanged = config.revision !== savedConfig.revision
  const dirty = hasDraft || conflict || revisionChanged
  const canSave = hasDraft && !conflict && !revisionChanged
  const setOtpTemplate = (patch: Partial<OtpTemplate>) => editConfig({ ...config, otpTemplates: { ...config.otpTemplates, [otpGroup]: { ...config.otpTemplates[otpGroup], ...patch } } })
  const setEvent = (id: string, patch: Partial<EventSetting>) => editConfig({ ...config, events: { ...config.events, [id]: { ...config.events[id], ...patch } } })
  async function reloadConfig() {
    if (hasDraft && !window.confirm('ویرایش‌های ذخیره‌نشده کنار گذاشته شوند؟')) return
    const version = draftVersion.current
    if (await load() && version === draftVersion.current) {
      setApiKey(''); setConflict(false); setMessage(null)
    }
  }

  return <div className="xm-page ai-page sms-page" dir="rtl">
    <header className="tb-hero"><div><span className="tb-eyebrow">IPPanel</span><h1>پنل پیامک</h1><p>اتصال، ورود پیامکی، الگوی رویدادها و گزارش ارسال را مدیریت کنید.</p></div>
    </header>
    {(conflict || revisionChanged) ? <div className="xm-notice is-error" role="alert">
      تنظیمات ذخیره‌شده تغییر کرده است. پیش از ادامه، نسخهٔ تازه را دریافت کنید.
      <button type="button" className="btn btn-ghost" disabled={loading || !!busy} onClick={() => void reloadConfig()}>دریافت تنظیمات تازه</button>
    </div> : message && <div className={`xm-notice${message.error ? ' is-error' : ''}`} role={message.error ? 'alert' : 'status'}>{message.text}</div>}
    <nav className="md-chips seo-filter ai-tabs" aria-label="بخش‌های پیامک">{([['overview', 'نمای کلی'], ['settings', 'اتصال و ورود پیامکی'], ['events', 'اطلاع‌رسانی رویدادها'], ['send', 'ارسال دستی'], ['log', 'گزارش ارسال']] as [Tab, string][]).map(([id, label]) => <button key={id} type="button" className={tab === id ? 'is-active' : ''} aria-pressed={tab === id} disabled={!!busy} onClick={() => setTab(id)}>{label}</button>)}</nav>

    {tab === 'overview' && <SmsOverview config={savedConfig} events={events} verified={verified} diagnostics={diagnostics} stats={stats}
      loading={loading} onReload={() => void load(true)} onTab={setTab} />}

    {tab === 'settings' && <section className="card seo-form">
      <h3 className="seo-wide">تنظیمات ارسال</h3>{config.problems?.length > 0 && <ul className="seo-wide">{config.problems.map(problem => <li key={problem}>{problem}</li>)}</ul>}
      <label className="studio-switch seo-wide"><input type="checkbox" checked={config.enabled} onChange={(e) => editConfig({ ...config, enabled: e.target.checked })} />ارسال پیامک فعال باشد</label>
      <label className="studio-field"><span>کلید API (پنل IPPanel ← توسعه‌دهندگان ← کلیدهای دسترسی) {config.hasKey ? `— ذخیره‌شده: ${config.apiKey}` : ''}</span><input className="input" type="password" dir="ltr" autoComplete="off" value={apiKey} onChange={(e) => editApiKey(e.target.value)} placeholder={config.hasKey ? 'برای تغییر، کلید جدید را وارد کنید' : 'API key'} /></label>
      <label className="studio-field"><span>شمارهٔ خط ارسال</span><input className="input" dir="ltr" value={config.fromNumber} onChange={(e) => editConfig({ ...config, fromNumber: e.target.value })} placeholder="+983000505" /></label>
      <label className="studio-field seo-wide"><span>شماره‌های مدیران برای هشدارها (با ویرگول یا فاصله)</span><input className="input" dir="ltr" value={config.adminPhones.join(', ')} onChange={(e) => editConfig({ ...config, adminPhones: e.target.value.split(/[,،\s]+/).filter(Boolean) })} placeholder="09121234567, 09351234567" /></label>
      <h3 className="seo-wide">ورود با کد پیامکی (OTP) — {config.otpReady ? 'آماده' : 'آماده نیست'}</h3>
      <label className="studio-switch seo-wide"><input type="checkbox" checked={config.otpLogin} onChange={(e) => editConfig({ ...config, otpLogin: e.target.checked })} />ورود و ثبت‌نام با شمارهٔ موبایل در صفحهٔ ورود</label>
      <label className="studio-field"><span>کد پترن OTP (پیشنهادی — سریع و بدون صف بررسی)</span><input className="input" dir="ltr" value={config.otpPattern} onChange={(e) => editConfig({ ...config, otpPattern: e.target.value })} placeholder="کد پترن تأییدشده در IPPanel" /></label>
      <label className="studio-field"><span>نام متغیر کد در پترن</span><input className="input" dir="ltr" value={config.otpParam} onChange={(e) => editConfig({ ...config, otpParam: e.target.value })} placeholder="code" /></label>
      <label className="studio-field seo-wide"><span>متن پیامک OTP (وقتی پترن ندارید) — متغیرها: {'{code}'} و {'{brand}'}</span><textarea className="input" rows={2} value={config.otpText} onChange={(e) => editConfig({ ...config, otpText: e.target.value })} /></label>
      <div className="sms-otp-templates seo-wide">
        <h3>متن اختصاصی کد تأیید</h3>
        <p className="muted">هر کاربرد می‌تواند متن و پترن خود را داشته باشد. تا زمان انتخاب متن اختصاصی، تنظیمات عمومی بالا استفاده می‌شود.</p>
        <label className="studio-field"><span>کاربرد کد</span><select className="input" value={otpGroup} onChange={e => setOtpGroup(e.target.value as OtpGroup)}>{otpGroups.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}</select></label>
        <label className="studio-switch"><input type="checkbox" checked={config.otpTemplateOverrides[otpGroup]} onChange={e => editConfig({ ...config, otpTemplateOverrides: { ...config.otpTemplateOverrides, [otpGroup]: e.target.checked } })} />استفاده از تنظیمات اختصاصی برای این کاربرد</label>
        {config.otpTemplateOverrides[otpGroup] && <>
          <label className="studio-field"><span>متن پیامک — {'{code}'}، {'{brand}'} و {'{service}'}</span><textarea className="input" rows={3} value={config.otpTemplates[otpGroup].text} onChange={e => setOtpTemplate({ text: e.target.value })} /></label>
          <button type="button" className="btn btn-ghost" onClick={() => { const preset = SMS_READY_TEMPLATES.find(item => 'group' in item && item.group === otpGroup); if (preset) setOtpTemplate({ text: preset.text }) }}>اعمال متن آماده</button>
          <div className="sms-preview"><b>پیش‌نمایش با دادهٔ نمونه</b><p>{config.otpTemplates[otpGroup].text.replace(/\{(\w+)\}/g, (_match, key: string) => ({ code: '۱۲۳۴۵۶', brand: 'موبوکام', service: 'تعمیر دستگاه' } as Record<string, string>)[key] || '')}</p></div>
          <label className="studio-field"><span>کد پترن تأییدشده در IPPanel</span><input className="input" dir="ltr" value={config.otpTemplates[otpGroup].pattern} onChange={e => setOtpTemplate({ pattern: e.target.value })} /></label>
          <label className="studio-field"><span>نام متغیر کد در پترن</span><input className="input" dir="ltr" value={config.otpTemplates[otpGroup].param} onChange={e => setOtpTemplate({ param: e.target.value })} /></label>
          <small>متن پترن در پنل IPPanel مدیریت می‌شود؛ متن آماده فقط متن آزاد این فرم را تغییر می‌دهد. ذخیره با دکمهٔ پایین انجام می‌شود.</small>
        </>}
      </div>
      <div className="seo-actions seo-wide">
        <button type="button" className="btn btn-primary" disabled={!!busy || !canSave} onClick={() => void save()}>ذخیرهٔ تنظیمات</button>
        <button type="button" className="btn btn-ghost" disabled={!!busy || !config.hasKey} onClick={() => void post('credit', {}, 'اتصال برقرار است. اعتبار پنل: {credit} ریال')}>{busy === 'credit' ? 'در حال بررسی…' : 'بررسی اتصال و اعتبار'}</button>
      </div>
      <p className="muted seo-wide">تیک فعال‌بودن و شمارهٔ خط با «ذخیرهٔ تنظیمات» اعمال می‌شوند؛ بررسی اعتبار جای ذخیره را نمی‌گیرد. پس از ذخیره، کادر کلید خالی و نشان «ذخیره‌شده» نمایش داده می‌شود. کلید با کلید رمزنگاری سرور ذخیره می‌شود و به مرورگر برنمی‌گردد. پیامک رویدادها فقط برای شماره‌هایی ارسال می‌شود که کاربر با کد تأیید کرده و اطلاع‌رسانی پیامکی را خاموش نکرده باشد ({verified.toLocaleString('fa-IR')} کاربر).</p>
    </section>}

    {tab === 'events' && <SmsEvents config={config} saved={savedConfig} events={events} mappings={mappings}
      dirty={dirty} canSave={canSave} busy={busy} onEdit={setEvent} onMap={editMapping} onSave={() => void save()} run={runAction}
      onLog={event => { setFilters({ status: '', event, phone: '', days: '30', page: 1 }); setTab('log') }} />}

    {tab === 'send' && <section className="card seo-form">
      <label className="studio-field"><span>گیرنده</span><select className="input" value={send.to} onChange={(e) => setSend({ ...send, to: e.target.value })}><option value="phone">یک شماره</option><option value="verified">همهٔ کاربران تأییدشده ({verified.toLocaleString('fa-IR')})</option><option value="vip">اعضای فعال VIP</option></select></label>
      {send.to === 'phone' && <label className="studio-field"><span>شمارهٔ موبایل</span><input className="input" dir="ltr" value={send.phone} onChange={(e) => setSend({ ...send, phone: e.target.value })} placeholder="09121234567" /></label>}
      <label className="studio-field seo-wide"><span>متن پیامک ({send.text.length.toLocaleString('fa-IR')} حرف — هر ۷۰ حرف فارسی یک پیامک)</span><textarea className="input" rows={4} value={send.text} onChange={(e) => setSend({ ...send, text: e.target.value })} maxLength={700} /></label>
      <div className="seo-actions seo-wide"><button type="button" className="btn btn-primary" disabled={!!busy || send.text.trim().length < 2} onClick={() => { if (send.to === 'phone') void post('broadcast', send, 'پذیرفته‌شده در پنل: {n} از {total} گیرنده'); else if (window.confirm('حداکثر ۵۰۰ گیرنده از این گروه وارد صف پیامک شوند؟ این اقدام هزینهٔ ارسال دارد.')) void post('broadcast', { ...send, confirm: true }, 'پذیرفته‌شده در پنل: {n} از {total} گیرنده') }}>{busy === 'broadcast' ? 'در حال ارسال…' : send.to === 'phone' ? 'ارسال' : 'افزودن به صف ارسال'}</button></div>
      {send.to !== 'phone' && <p className="muted seo-wide">هر نوبت حداکثر ۵۰۰ گیرنده وارد صف می‌شود. تکرار این اقدام، درخواست ارسال تازه برای همین گروه است.</p>}
      <p className="muted seo-wide">پیامک گروهی فقط به کاربرانی می‌رسد که شماره را تأیید کرده‌اند و اطلاع‌رسانی را خاموش نکرده‌اند. برای پیام تبلیغاتی از خط تبلیغاتی استفاده کنید؛ مخابرات گزینهٔ «لغو۱۱» را خودکار اضافه می‌کند.</p>
    </section>}

    {tab === 'log' && <section className="sms-report" aria-busy={loading}><div className="sms-tools card">
      <label className="studio-field"><span>وضعیت</span><select className="input" value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value, page: 1 })}><option value="">همه</option>{Object.entries(STATUS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label className="studio-field"><span>رویداد</span><select className="input" value={filters.event} onChange={e => setFilters({ ...filters, event: e.target.value, page: 1 })}><option value="">همه</option>{events.map(event => <option key={event.id} value={event.id}>{event.label}</option>)}
        <optgroup label="پیامک آزمایشی رویدادها">{events.map(event => <option key={event.id} value={`TEST_${event.id}`}>آزمایش {event.label}</option>)}</optgroup>
      </select></label>
      <label className="studio-field"><span>شماره گیرنده</span><input className="input" dir="ltr" inputMode="numeric" value={filters.phone} onChange={e => setFilters({ ...filters, phone: latinDigits(e.target.value).replace(/[^0-9]/g, ''), page: 1 })} /><small>حداقل چهار رقم؛ ارقام فارسی هم پذیرفته می‌شوند.</small></label>
      <label className="studio-field"><span>بازه</span><select className="input" value={filters.days} onChange={e => setFilters({ ...filters, days: e.target.value, page: 1 })}><option value="7">۷ روز</option><option value="30">۳۰ روز</option><option value="90">۹۰ روز</option></select></label>
    </div><p className="muted">پذیرفته‌شدن در پنل به معنی تحویل به گوشی نیست. نتیجهٔ نامشخص را در پنل بررسی کنید.</p><div className="table-wrap card" tabIndex={0} role="region" aria-label="جدول گزارش پیامک؛ برای دیدن ستون‌ها پیمایش کنید"><table className="table"><thead><tr><th>زمان</th><th>گیرنده</th><th>رویداد</th><th>متن</th><th>وضعیت</th></tr></thead><tbody>
      {log.map((row) => <tr key={row.id}>
        <td className="num">{new Date(row.createdAt).toLocaleString('fa-IR')}</td>
        <td dir="ltr" className="num">{row.phone.replace(/^\+98/, '0')}</td>
        <td><small><bdi>{row.event}</bdi></small><br /><small className="muted">گزارش {row.id.toLocaleString('fa-IR')}</small></td>
        <td className="sms-log-body">{row.body}</td>
        <td><span className={`badge${row.status === 'SENT' ? ' badge-green' : row.status === 'FAILED' ? ' badge-red' : ''}`}>{STATUS[row.status] || row.status}</span>{row.error && <><br /><small className="muted">{row.error}</small></>}{row.providerId && <><br /><small dir="ltr">{row.providerId}</small></>}</td>
      </tr>)}
      {!log.length && <tr><td colSpan={5} className="muted">هنوز پیامکی ارسال نشده است.</td></tr>}
    </tbody></table></div><div className="sms-pagination"><button type="button" className="btn btn-ghost" disabled={pagination.page <= 1} onClick={() => setFilters({ ...filters, page: pagination.page - 1 })}>صفحهٔ قبل</button><span>صفحهٔ {pagination.page.toLocaleString('fa-IR')} از {Math.max(1, pagination.pages).toLocaleString('fa-IR')} · {pagination.total.toLocaleString('fa-IR')} مورد</span><button type="button" className="btn btn-ghost" disabled={pagination.page >= pagination.pages} onClick={() => setFilters({ ...filters, page: pagination.page + 1 })}>صفحهٔ بعد</button></div></section>}
  </div>
}
