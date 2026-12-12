'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, json, money } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import SmsForwarderGuide from './sms-forwarder-guide'
import SmsForwarderTest from './sms-forwarder-test'
import { parseSmsAmount } from '@/modules/billing/domain/pay-sms-template'
import { smsFormatHints } from '../sms-labels'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import d from './AdminSettings.module.css'
import SettingsImpact from './settings-impact'
import SmsAccountConnections from './sms-account-connections'

type Template = { bankCode: string; sender: string; creditTemplate: string; debitTemplate: string; unit: 'IRR' | 'IRT'; calendar: 'JALALI' | 'GREGORIAN' }
type Format = 'FORWARDER_V1' | 'EXTENDED_V1'
type Source = { id: string; version: number; label: string; bankCode: string; bankAccountId: number; template: Template | null; format: Format | null; verified: boolean; active: boolean; canEdit: boolean }
type SavedSource = Pick<Source, 'id' | 'bankCode'> & { format: Format }
type Bank = { id: number; title?: string; bankName: string; active: boolean; collectionUse: string; cardNumber?: string }
const blank: Template = { bankCode: '', sender: '', creditTemplate: '', debitTemplate: '', unit: 'IRR', calendar: 'JALALI' }

const bankNames: Record<string, string> = {
  bankmellat: 'ملت', bankmehriran: 'مهر ایران', bankmeli: 'ملی ایران', bankrefah: 'رفاه کارگران',
}

function SmsTemplateTest({ template }: { template: Template }) {
  const [sample, setSample] = useState('')
  const [checked, setChecked] = useState(false)
  const result = checked ? parseSmsAmount(template, sample) : null
  return <details className={`${s.stack} ${d.test}`}>
    <summary>آزمون قالب پیامک</summary>
    <Field label="متن نمونهٔ پیامک"><textarea rows={3} maxLength={4096} value={sample} onChange={event => { setSample(event.target.value); setChecked(false) }} /></Field>
    <p className={s.muted}>این آزمون در مرورگر انجام می‌شود و پرداختی ثبت نمی‌کند.</p>
    <div><button type="button" className={s.secondary} disabled={!sample.trim()} onClick={() => setChecked(true)}>بررسی قالب</button></div>
    {result && <p className={s.notice} role="status">{result.ok
      ? result.direction === 'CREDIT' ? `واریز شناسایی شد · ${money(result.amountRial)}` : 'برداشت شناسایی شد'
      : smsFormatHints[result.code] ?? 'متن با قالب واریز یا برداشت مطابقت ندارد. واحد مبلغ، قالب و کد بانک را بررسی کنید.'}</p>}
  </details>
}

export default function SmsSources({ bankAccounts, savedAccountIds = [], accountFilter, embedded = false }: { bankAccounts: Bank[]; savedAccountIds?: number[]; accountFilter: string | null; embedded?: boolean }) {
  const [items, setItems] = useState<Source[]>([]), [presets, setPresets] = useState<Template[]>([]), [selected, setSelected] = useState<Source | null>(null)
  const [label, setLabel] = useState(''), [bankAccountId, setBankAccountId] = useState(''), [template, setTemplate] = useState<Template>(blank), [verified, setVerified] = useState(false), [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [setup, setSetup] = useState<{ source: SavedSource; secret: string } | null>(null)
  const [format, setFormat] = useState<Format>('FORWARDER_V1')
  const [origin, setOrigin] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const [saveStatus, setSaveStatus] = useState('')
  const editorTitle = useRef<HTMLHeadingElement>(null)
  const accountLinkApplied = useRef(false)
  const [loaded, setLoaded] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const availableBanks = bankAccounts.filter(account => !accountFilter || String(account.id) === accountFilter)
  const canCreate = availableBanks.some(account => account.active)
  const load = useCallback(async () => { try { const result = await api<{ items: Source[]; presets: Template[]; truncated: boolean }>('/api/admin/mobocom-pay/sms-sources' + (accountFilter ? '?' + new URLSearchParams({ bankAccountId: accountFilter }) : '')); setItems(result.items); setPresets(result.presets); setTruncated(result.truncated); setLoaded(true); setError('') } catch (e) { setError(e instanceof Error ? e.message : 'دریافت منابع پیامک ناموفق بود') } }, [accountFilter])
  useEffect(() => { void load() }, [load])
  useEffect(() => { if (window.location.protocol === 'https:') setOrigin(window.location.origin) }, [])
  function reset() { setSelected(null); setLabel(''); setBankAccountId(accountFilter ?? ''); setTemplate(blank); setVerified(false); setActive(false); setFormat('FORWARDER_V1'); setSetup(null); setCopyStatus(''); setSaveStatus(''); setError('') }
  const edit = useCallback((item: Source) => { editorTitle.current?.focus(); setSelected(item); setLabel(item.label); setBankAccountId(String(item.bankAccountId)); setTemplate(item.template ?? { ...blank, bankCode: item.bankCode }); setVerified(item.verified); setActive(item.active); setFormat(item.format ?? 'FORWARDER_V1'); setSetup(null); setCopyStatus(''); setSaveStatus(''); setError('') }, [])
  useEffect(() => {
    if (accountLinkApplied.current || !loaded) return
    accountLinkApplied.current = true
    const id = accountFilter
    if (!id) return
    const linked = items.filter(item => String(item.bankAccountId) === id && item.canEdit)
    if (linked.length === 1) edit(linked[0])
    else if (bankAccounts.some(bank => String(bank.id) === id && bank.active)) setBankAccountId(id)
  }, [bankAccounts, items, loaded, edit, accountFilter])
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setSaveStatus('')
    try {
      const result = await api<{ source: Source; secret?: string }>('/api/admin/mobocom-pay/sms-sources', json(selected ? 'PATCH' : 'POST', {
        ...(selected ? { id: selected.id, version: selected.version } : {}), label, bankAccountId: Number(bankAccountId), template, format, verified, active,
      }))
      setItems(rows => [result.source, ...rows.filter(row => row.id !== result.source.id)])
      setSelected(result.source)
      setLabel(result.source.label)
      if (result.source.template) setTemplate(result.source.template)
      const savedFormat = result.source.format
      if (savedFormat) {
        setSetup(previous => {
          const secret = result.secret ?? (previous?.source.id === result.source.id ? previous.secret : null)
          return secret ? { source: { ...result.source, format: savedFormat }, secret } : null
        })
      }
      setSaveStatus(`منبع «${result.source.label}» ذخیره شد.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ذخیرهٔ منبع انجام نشد')
    } finally { setBusy(false) }
  }
  function endpoint(source: { id: string; format: Format | null }) { return `/api/payment/mobocom-pay/${source.format === 'FORWARDER_V1' ? 'sms-forwarder' : 'sms'}/${source.id}` }
  function fullEndpoint(source: { id: string; format: Format | null }) { return origin ? `${origin}${endpoint(source)}` : '' }
  async function copy(value: string, description: string) {
    try {
      if (!value) throw new Error('HTTPS required')
      await navigator.clipboard.writeText(value)
      setCopyStatus(`${description} کپی شد`)
    } catch { setCopyStatus(`کپی ${description} انجام نشد؛ مقدار را دستی انتخاب و کپی کنید`) }
  }
  return <section className={`${s.card} ${d.section}`} aria-labelledby="sms-sources-title">
    <div className={d.title}><span className={d.icon}><Icon name="phone" size={19} /></span><div><h2 id="sms-sources-title">اتصال پیامک به حساب مقصد</h2><p>هر منبع، اتصال یک گوشی یا فرستنده به یک حساب بانکی مشخص است. منابع پیامک جدا از تنظیمات مشترک بالا ذخیره می‌شوند.</p></div></div>
    <ErrorNotice error={error} />
    {error && <button type="button" className={s.secondary} disabled={busy} onClick={() => void load()}>تازه‌کردن فهرست منابع</button>}
    {!embedded && accountFilter && <p className={s.notice}>نمایش اتصال‌های حساب با شناسهٔ <bdi>{accountFilter}</bdi>. <Link href="/admin/mobocom-pay/settings#pay-sms-sources">نمایش همهٔ حساب‌ها</Link></p>}
    {!embedded && loaded && <SmsAccountConnections banks={accountFilter ? bankAccounts.filter(bank => String(bank.id) === accountFilter) : bankAccounts} sources={items} truncated={truncated} savedAccountIds={savedAccountIds} />}
    {setup && <div className={`${s.notice} ${s.stack}`}>
      <p role="status">توکن و بدنه فقط این بار نمایش داده می‌شوند؛ پیش از خروج آن‌ها را در تنظیمات امن برنامه ثبت کنید</p>
      <Field label="کد بانک"><input dir="ltr" readOnly value={setup.source.bankCode} /></Field>
      <Field label="نشانی کامل HTTPS"><input dir="ltr" readOnly value={fullEndpoint(setup.source) || endpoint(setup.source)} /></Field>
      {!fullEndpoint(setup.source) && <p>برای نشانی کامل از دامنهٔ HTTPS سرور استفاده کنید</p>}
      <div><button type="button" className={s.secondary} disabled={!fullEndpoint(setup.source)} onClick={() => void copy(fullEndpoint(setup.source), 'نشانی')}>کپی نشانی HTTPS</button></div>
      <Field label="توکن تولیدشده"><input dir="ltr" readOnly value={setup.secret} /></Field>
      <div><button type="button" className={s.secondary} onClick={() => void copy(setup.secret, 'توکن')}>کپی توکن</button></div>
      {setup.source.format === 'FORWARDER_V1' && <><Field label="بدنه JSON"><textarea dir="ltr" readOnly rows={4} value={JSON.stringify({ sms: '{msg}', bank: setup.source.bankCode, token: setup.secret }, null, 2)} /></Field><div><button type="button" className={s.secondary} onClick={() => void copy(JSON.stringify({ sms: '{msg}', bank: setup.source.bankCode, token: setup.secret }, null, 2), 'بدنه JSON')}>کپی بدنه JSON</button></div><p>برای این قالب، سربرگ Bearer لازم نیست</p></>}
    </div>}
    <div className={d.smsColumns}>
    <section className={d.smsList} aria-labelledby="pay-sms-list-title">
    <h3 id="pay-sms-list-title">{accountFilter ? 'منابع همین حساب' : 'منابع ثبت‌شده'}</h3>
    {truncated && <p className={s.notice}>{accountFilter ? '۱۰۰ منبع اخیر همین حساب نمایش داده می‌شود؛ منابع قدیمی‌تر در این فهرست نیستند.' : '۱۰۰ منبع اخیر نمایش داده می‌شود. از «اتصال پیامک» در صفحهٔ حساب‌های بانکی، فهرست را به همان حساب محدود کنید.'}</p>}
    {!loaded && !error && <p className={d.empty} role="status">در حال دریافت منابع پیامک…</p>}
    {loaded && !items.length && <p className={d.empty}>منبع پیامکی ثبت نشده است.</p>}
    {items.map(item => <article className={`${s.card} ${s.stack} ${d.sourceCard}`} data-selected={selected?.id === item.id} key={item.id}>
      <div>
        <span><strong>{item.label}</strong><small><bdi>{item.bankCode}</bdi> · {item.active ? 'منبع فعال' : 'منبع غیرفعال'} · {item.verified ? 'قالب بررسی‌شده' : 'قالب بررسی‌نشده'}</small><small>حساب مقصد: {bankAccounts.find(bank => bank.id === item.bankAccountId)?.bankName ?? 'خارج از فهرست فعلی'} · کد داخلی <bdi>{item.bankAccountId}</bdi></small></span>
        {item.canEdit && <button type="button" className={s.secondary} disabled={busy} onClick={() => edit(item)}>ویرایش</button>}
      </div>
      {item.format ? <>
        <span className={s.muted}>مسیر دریافت روی دامنهٔ HTTPS سرور:</span><code dir="ltr">{endpoint(item)}</code>
        <div><button type="button" className={s.secondary} disabled={!fullEndpoint(item)} onClick={() => void copy(fullEndpoint(item), 'نشانی HTTPS')}>کپی نشانی کامل HTTPS</button></div>
      </> : <p className={s.notice}>قالب ذخیره‌شده به اصلاح نیاز دارد.</p>}
    </article>)}
    <p role="status" aria-live="polite" className={d.feedback}>{copyStatus}</p>
    </section>
    <form className={d.smsEditor} onSubmit={save} aria-labelledby="pay-sms-editor-title"><h3 id="pay-sms-editor-title" ref={editorTitle} tabIndex={-1}>{selected ? 'ویرایش منبع' : 'منبع جدید'}</h3>
      {!selected && bankAccountId && items.some(item => String(item.bankAccountId) === bankAccountId) && <p className={s.notice}>برای این حساب منبع ثبت شده است. برای تغییر اتصال قبلی، «ویرایش» همان منبع را از فهرست انتخاب کنید. ثبت منبع تازه، اتصال جداگانه می‌سازد.</p>}
      <fieldset className={d.group}><legend>حساب مقصد و روش دریافت</legend>
      <Field label="قالب دریافت"><select value={format} onChange={e => setFormat(e.target.value as Format)}><option value="FORWARDER_V1">SMS Forwarder سه‌فیلدی</option><option value="EXTENDED_V1">چهار‌فیلدی با زمان/شناسه</option></select></Field>
      {format === 'FORWARDER_V1' && <p className={s.muted}>فرستندهٔ بانک را در برنامه فیلتر کنید و فقط پیام‌های تازه را بفرستید. برای خرید USDT با نرخ قفل‌شده، قالب زمان‌دار یا بررسی دستی رسید لازم است. <a href="https://play.google.com/store/apps/details?id=com.frzinapps.smsforward" target="_blank" rel="noreferrer">دریافت SMS Forwarder از Google Play</a></p>}
      <Field label="نام منبع"><input required maxLength={80} value={label} onChange={e => setLabel(e.target.value)} /></Field>
      <Field label="کارت یا حساب مقصد پیامک"><select required disabled={!!selected} value={bankAccountId} onChange={e => setBankAccountId(e.target.value)}><option value="">انتخاب حساب</option>{availableBanks.filter(a => a.active || String(a.id) === bankAccountId).map(a => <option key={a.id} value={a.id} disabled={!a.active}>{a.title && a.title !== a.bankName ? `${a.title} · ` : ''}{a.bankName} · {a.cardNumber ? `کارت …${a.cardNumber.slice(-4)}` : `حساب ${a.id}`}{!a.active && ' (غیرفعال)'}</option>)}</select></Field>
      {!canCreate && !selected && <p className={s.notice}>برای ثبت منبع، یک حساب فعال در <Link href="/admin/bank-accounts">حساب‌های بانکی</Link> ثبت کنید.</p>}
      {bankAccounts.some(account => String(account.id) === bankAccountId && account.collectionUse === 'GENERAL') && <p className={s.muted}>شمارهٔ حساب بانکی را در رکورد همین کارت ثبت کنید. قالب واریز کارت عمومی باید از <code>{'{account}'}</code> برای تشخیص حساب استفاده کند.</p>}
      </fieldset>
      <fieldset className={d.group}><legend>قالب پیام بانکی</legend>
      <Field label="نمونهٔ قالب"><select value={presets.find(p => p.bankCode === template.bankCode && p.creditTemplate === template.creditTemplate && !template.debitTemplate && p.unit === template.unit && p.calendar === template.calendar)?.bankCode ?? ''} onChange={event => {
        const preset = presets.find(p => p.bankCode === event.target.value)
        if (preset) { setTemplate({ ...preset }); setVerified(false); setActive(false) }
      }}>
        <option value="" disabled>انتخاب نمونه</option>
        {presets.map(p => <option key={p.bankCode} value={p.bankCode}>{bankNames[p.bankCode] ?? p.bankCode} · {p.bankCode}</option>)}
      </select></Field>
      <p className={s.muted}>با انتخاب نمونه، قالب و فرستنده جایگزین می‌شوند. پس از آزمون، تأیید و پردازش را دوباره انتخاب کنید.</p>
      {template.bankCode === 'bankrefah' && <p className={s.notice}>نمونهٔ رفاه آزمایشی است. پیش از فعال‌سازی، متن یک واریز واقعی همین حساب را در «آزمون قالب پیامک» بررسی کنید و مبلغ را با پیام بانک تطبیق دهید.</p>}
      {([['bankCode', 'شناسهٔ بانک'], ['sender', 'فرستندهٔ دقیق'], ['creditTemplate', 'قالب واریز'], ['debitTemplate', 'قالب برداشت (اختیاری)']] as const).map(([key, title]) => <Field key={key} label={title}><input required={key !== 'debitTemplate'} value={template[key]} onChange={e => setTemplate({ ...template, [key]: e.target.value })} /></Field>)}
      <p className={s.muted}>در قالب از {'{amount}'} و در صورت نیاز {'{account}'}، {'{reference}'}، {'{date}'}، {'{time}'} و {'{ignore}'} استفاده کنید. نمونه‌ها پیش از فعال‌سازی باید بررسی شوند.</p>
      <div className={d.fields}>
      <Field label="واحد مبلغ"><select value={template.unit} onChange={e => setTemplate({ ...template, unit: e.target.value as Template['unit'] })}><option value="IRR">ریال</option><option value="IRT">تومان</option></select></Field>
      <Field label="تقویم"><select value={template.calendar} onChange={e => setTemplate({ ...template, calendar: e.target.value as Template['calendar'] })}><option value="JALALI">شمسی</option><option value="GREGORIAN">میلادی</option></select></Field>
      </div>
      <SmsTemplateTest key={selected?.id ?? 'new'} template={template} />
      </fieldset>
      <fieldset className={d.group}><legend>اجازهٔ پردازش پیامک این حساب</legend>
      <p className={s.muted}>ابتدا قالب را با پیام واقعی بانک آزمایش کنید، سپس فیلتر گوشی را تنظیم کنید. این تأیید، اعلام بررسی شماست؛ دریافت موفق و تأیید پرداخت از پایش بانکی مشخص می‌شود.</p>
      <label className={s.check}><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} /> قالب، فیلتر فرستنده و ارسال پیام‌های تازه را بررسی کرده‌ام</label><label className={s.check}><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> پردازش پیامک این منبع فعال باشد</label>
      </fieldset>
      {selected?.canEdit && <SettingsImpact revision={selected.version} url={'/api/admin/mobocom-pay/settings-impact?' + new URLSearchParams({ kind: 'sms', id: selected.id })} />}
      <div className={s.actions}><button className={s.button} type="submit" disabled={busy || !selected && !canCreate}>{busy ? 'در حال ذخیره…' : 'ذخیره منبع'}</button>{selected && <button type="button" className={s.secondary} onClick={reset} disabled={busy}>منبع جدید</button>}</div>
      {saveStatus && <p role="status" className={s.notice}>{saveStatus}</p>}
    </form>
    </div>
    <SmsForwarderGuide key={setup?.source.id ?? "existing"} sources={items.flatMap(item => item.format ? [{ ...item, format: item.format }] : [])} origin={origin} setup={setup} />
    <SmsForwarderTest sources={items.filter(item => item.canEdit && item.format === 'FORWARDER_V1')} />
  </section>
}
