'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import { transferDisplayDefaults, type TransferDisplay } from '@/modules/billing/domain/auto-transfer'
import PlatformBankAccounts from '@/components/pay/admin/platform-bank-accounts'
import setupStyles from '@/components/pay/admin/ReceivingSetup.module.css'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'

interface Gateway {
  id: number
  name: string
  provider: string
  providerLabel: string
  fiat: string
  currencies: string
  feePercent: number
  minAmount: number
  instructions: string
  active: boolean
  isDefault: boolean
  sortOrder: number
  apiKeyMasked: string
  secretMasked: string
  hasApiKey: boolean
  hasSecret: boolean
  accountUser?: string
  baseUrl?: string
  installments?: number
  hasPassword?: boolean
  usable: boolean
 autoVerify: boolean
 autoBankAccountId: number | null
 autoDisplay: TransferDisplay
}
type BankAccount = { id: number; bankName: string; holderName: string; collectionUse: string; active: boolean }

const INSTALLMENT = ['SNAPPPAY', 'DIGIPAY', 'AZKI']
const INSTALLMENT_NAME: Record<string, string> = { SNAPPPAY: 'خرید اقساطی با اسنپ‌پی', DIGIPAY: 'خرید اعتباری دیجی‌پی', AZKI: 'خرید اقساطی ازکی' }

interface Provider {
  key: string
  label: string
  labelFa: string
  hint: string
  hintFa: string
  needsApiKey: boolean
  needsSecret: boolean
}

const EMPTY = {
  name: 'درگاه پرداخت ارزی ریالی',
  provider: 'FRENZYEX',
  apiKey: '',
  secretKey: '',
  accountUser: '',
  password: '',
  baseUrl: '',
  installments: 4,
  fiat: 'TMN',
  currencies: '',
  feePercent: '',
  minAmount: '0',
  instructions: '',
  active: true,
  isDefault: false,
  sortOrder: 0,
 autoVerify: false,
 autoBankAccountId: null as number | null,
 autoDisplay: transferDisplayDefaults(),
}

export default function AdminGatewaysPage() {
  const search = useSearchParams()
  const payEnabled = useModuleEnabled('mobocom-pay')
  const [managePay, setManagePay] = useState(false)
  useEffect(() => {
    if (!payEnabled) return
    const controller = new AbortController()
    fetch('/api/me', { signal: controller.signal }).then(response => response.ok ? response.json() : null)
      .then(me => { if (!controller.signal.aborted) setManagePay(me?.role === 'ADMIN' && (me.roleId == null || me.permissions?.includes('mobocom-pay.manage'))) })
      .catch(() => undefined)
    return () => controller.abort()
  }, [payEnabled])
  const accounts = search.get('view') === 'accounts'
  const requested = Number(search.get('bankAccountId'))
  const bankAccountId = Number.isSafeInteger(requested) && requested > 0 ? requested : undefined
  return <>
    <nav className={setupStyles.platformNav} aria-label="مدیریت درگاه‌های پلتفرم">
      <Link aria-current={!accounts ? 'page' : undefined} href="/admin/gateways" className={`btn ${accounts ? 'btn-ghost' : 'btn-primary'}`}>درگاه‌های پلتفرم</Link>
      <Link aria-current={accounts ? 'page' : undefined} href="/admin/gateways?view=accounts" className={`btn ${accounts ? 'btn-primary' : 'btn-ghost'}`}>حساب‌ها و تأیید خودکار</Link>
      {payEnabled && managePay && <>
        <Link className="btn btn-ghost" href="/admin/mobocom-pay/merchants">پذیرندگان و کارت مقصد</Link>
        <Link className="btn btn-ghost" href="/admin/mobocom-pay/settings">کارمزد و تسویه</Link>
      </>}
    </nav>
    {accounts ? <PlatformBankAccounts key={bankAccountId ?? 'accounts'} initialSmsAccount={bankAccountId} /> : <GatewayList />}
  </>
}

function GatewayList() {
  const payEnabled = useModuleEnabled('mobocom-pay')
  const { t, locale } = useI18n()
  const isFa = locale === 'fa'
  const [gateways, setGateways] = useState<Gateway[]>([])
  const [providers, setProviders] = useState<Provider[]>([])
 const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([])
  const [form, setForm] = useState<any>(EMPTY)
  const [editId, setEditId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgOk, setMsgOk] = useState(false)
  const [testing, setTesting] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [working, setWorking] = useState(false)
  const pending = useRef(false)
  const request = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setLoadError('')
    try {
      const res = await fetch('/api/admin/gateways', { cache: 'no-store', signal: controller.signal })
      const data = await res.json()
 if (!res.ok || !Array.isArray(data.gateways) || !Array.isArray(data.providers) || !Array.isArray(data.bankAccounts)) throw new Error(data?.error || 'دریافت تنظیمات درگاه انجام نشد')
 if (!controller.signal.aborted) { setGateways(data.gateways); setProviders(data.providers); setBankAccounts(data.bankAccounts) }
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'ارتباط با سرور برقرار نشد')
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }, [])

  useEffect(() => {
    void load()
    return () => request.current?.abort()
  }, [load])

  const meta = (key: string) => providers.find((p) => p.key === key)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (pending.current || loading || loadError) return
    pending.current = true; setWorking(true)
    setMsg('')
    try {
    const res = await fetch('/api/admin/gateways', {
      method: editId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editId ? { ...form, id: editId } : form),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.id) {
      setMsgOk(false)
      setMsg(data?.error || t.errGeneric)
      return
    }
    setMsgOk(true)
    setMsg(t.saved)
    setEditId(null)
    setShowForm(false)
    setForm(EMPTY)
    await load()
    } catch { setMsgOk(false); setMsg('ارتباط قطع شد؛ نتیجهٔ ذخیره مشخص نیست. پیش از ثبت دوباره، فهرست درگاه‌ها را تازه‌سازی و بررسی کنید.') }
    finally { pending.current = false; setWorking(false) }
  }

  async function patch(id: number, body: Record<string, unknown>) {
    if (pending.current) return
    pending.current = true; setWorking(true)
    setMsg('')
    try {
    const res = await fetch('/api/admin/gateways', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...body }),
    })
    const data = await res.json().catch(() => null)
    setMsgOk(res.ok && !!data?.id)
    if (!res.ok || !data?.id) setMsg(data?.error || t.errGeneric)
    await load()
    } catch { setMsgOk(false); setMsg('ارتباط قطع شد؛ وضعیت درگاه را پیش از تغییر دوباره، تازه‌سازی کنید.') }
    finally { pending.current = false; setWorking(false) }
  }

  async function remove(id: number) {
    if (pending.current) return
    if (!confirm(t.confirmDelete)) return
    pending.current = true; setWorking(true)
    try {
    const res = await fetch(`/api/admin/gateways?id=${id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      setMsgOk(false)
      setMsg(data?.error || t.errGeneric)
    } else if (data?.deactivated) {
      setMsgOk(true)
      setMsg(t.gatewayDeactivatedInUse)
    }
    await load()
    } catch { setMsgOk(false); setMsg('ارتباط قطع شد؛ وضعیت حذف یا غیرفعال‌شدن درگاه را با تازه‌سازی فهرست بررسی کنید.') }
    finally { pending.current = false; setWorking(false) }
  }

  async function test(gw: Gateway) {
    if (pending.current) return
    pending.current = true; setWorking(true)
    setTesting(gw.id)
    setMsg('')
    try {
    const res = await fetch('/api/admin/gateways', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: gw.id }),
    })
    const data = await res.json().catch(() => null)
    setMsgOk(res.ok && Boolean(data?.ok))
    setMsg(res.ok && data?.ok ? `${t.gwConnected} ${data?.detail || ''}` : `${t.gwFailed} ${data?.message || ''}`)
    } catch { setMsgOk(false); setMsg('نتیجهٔ بررسی اتصال دریافت نشد؛ دوباره تلاش کنید.') }
    finally { pending.current = false; setWorking(false); setTesting(null) }
  }

  function edit(gw: Gateway) {
    setEditId(gw.id)
    setForm({
      name: gw.name,
      provider: gw.provider,
      apiKey: '',
      secretKey: '',
      accountUser: gw.accountUser || '',
      password: '',
      baseUrl: gw.baseUrl || '',
      installments: gw.installments || 4,
      fiat: gw.fiat,
      currencies: gw.currencies,
      feePercent: String(gw.feePercent),
      minAmount: String(gw.minAmount),
      instructions: gw.instructions,
      active: gw.active,
      isDefault: gw.isDefault,
      sortOrder: gw.sortOrder,
 autoVerify: gw.autoVerify ?? false,
 autoBankAccountId: gw.autoBankAccountId ?? null,
 autoDisplay: gw.autoDisplay ?? transferDisplayDefaults(),
    })
    setShowForm(true)
  }

  const selected = meta(form.provider)

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="h2">{t.gatewaysAdmin}</h1>
          <p className="muted">{isFa ? 'روش پرداخت مشتری را اینجا تعریف کنید. برای دریافت بانکی، حساب مقصد و اتصال پیامک را هم مشخص کنید.' : t.gatewaysHint}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/finance" className="btn btn-ghost">{t.financeAdmin}</Link>
          <button type="button" className="btn btn-ghost" disabled={working || loading} onClick={() => void load()}>تازه‌سازی فهرست</button>
          <button className="btn btn-primary" disabled={working || loading || !!loadError} onClick={() => { setEditId(null); setForm(EMPTY); setShowForm((v) => !v) }}>
            {showForm ? t.cancel : `+ ${t.addGateway}`}
          </button>
        </div>
      </div>

      {loadError && <div className="card mb-6" role="alert"><p>{loadError}</p><button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading || working}>تلاش دوباره</button></div>}
      {loading && <p role="status" aria-busy="true">در حال دریافت درگاه‌ها…</p>}
      {!loading && !loadError && !gateways.length && <p className="card mb-6">هنوز درگاهی ثبت نشده است؛ برای دریافت وجه آنلاین، روش پرداخت موردنظر را اضافه و تنظیم کنید.</p>}
      {msg && <p role="status" className={`${msgOk ? 'success-text' : 'error-text'} mb-4`}>{msg}</p>}
      <fieldset disabled={working || loading || !!loadError} className="gateway-controls">

      <div className="card mb-6">
        <b>{isFa ? 'چند درگاه هم‌زمان' : 'Multiple active gateways'}</b>
        <p className="muted text-sm mt-2">
          {isFa
            ? 'تمام درگاه‌های فعال و کامل به مشتری نمایش داده می‌شوند. «پیش‌فرض» فقط گزینه‌ای است که از قبل انتخاب می‌شود و جلوی فعال بودن بقیه درگاه‌ها را نمی‌گیرد.'
            : 'All active, complete gateways are offered to customers. “Default” only controls the preselected option; it does not disable the other gateways.'}
        </p>
      </div>

      {showForm && (
        <form onSubmit={save} className="card mb-6 grid-3 items-end">
          <div>
            <label className="label-field"><span className="label">{t.gatewayName}</span>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          </div>
          <div>
            <label className="label-field"><span className="label">{t.provider}</span>
            <select className="select" value={form.provider} onChange={(e) => { const provider = e.target.value; setForm({ ...form, provider, ...(provider === 'FRENZYEX' ? { name: form.name || 'درگاه پرداخت ارزی ریالی', fiat: 'TMN', currencies: '' } : provider === 'MOBOCOM_PAY' ? { name: form.name === 'درگاه پرداخت ارزی ریالی' || !form.name ? 'درگاه موبوکام' : form.name, fiat: 'IRR', currencies: '', apiKey: '', secretKey: '', accountUser: '' } : provider === 'CARD_TRANSFER' ? { name: form.name || 'کارت به کارت / انتقال بانکی', fiat: 'IRR', currencies: '' } : provider === 'MELLAT' ? { name: form.name && form.name !== 'درگاه پرداخت ارزی ریالی' ? form.name : 'پرداخت آنلاین (بانک ملت)', fiat: 'IRR', currencies: '' } : INSTALLMENT.includes(provider) ? { name: !form.name || form.name === 'درگاه پرداخت ارزی ریالی' || Object.values(INSTALLMENT_NAME).includes(form.name) ? INSTALLMENT_NAME[provider] : form.name, fiat: 'IRR', currencies: '' } : {}) }) }}>
              {providers.map((p) => (
                <option key={p.key} value={p.key}>{isFa ? p.labelFa : p.label}</option>
              ))}
            </select></label>
          </div>
          <div>
            <label className="label-field"><span className="label">{t.fiatCurrency}</span>
            <input className="input" dir="ltr" value={form.provider === 'FRENZYEX' ? 'TMN' : form.provider === 'MELLAT' || form.provider === 'MOBOCOM_PAY' || INSTALLMENT.includes(form.provider) ? 'IRR' : form.fiat} readOnly={form.provider === 'FRENZYEX' || form.provider === 'MELLAT' || form.provider === 'MOBOCOM_PAY' || INSTALLMENT.includes(form.provider)} onChange={(e) => setForm({ ...form, fiat: e.target.value })} /></label>
          </div>
          {(form.provider === 'SNAPPPAY' || form.provider === 'DIGIPAY') && <>
            <div>
              <label className="label-field"><span className="label">نام کاربری پذیرنده (Username)</span>
              <input className="input" dir="ltr" autoComplete="off" value={form.accountUser} onChange={(e) => setForm({ ...form, accountUser: e.target.value })} /></label>
            </div>
            <div>
              <label className="label-field"><span className="label">رمز پذیرنده (Password)</span>
              <input className="input" dir="ltr" type="password" autoComplete="new-password" value={form.password} placeholder={editId ? t.leaveEmptyNoChange : ''} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
            </div>
          </>}
          {INSTALLMENT.includes(form.provider) && <>
            <div>
              <label className="label-field"><span className="label">نشانی سرویس (خالی = پیش‌فرض؛ برای Sandbox تغییر دهید)</span>
              <input className="input" dir="ltr" placeholder="https://…" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} /></label>
            </div>
            <div>
              <label className="label-field"><span className="label">تعداد اقساط نمایشی در صفحهٔ محصول</span>
              <input className="input num" type="number" min={2} max={24} value={form.installments} onChange={(e) => setForm({ ...form, installments: Number(e.target.value) })} /></label>
            </div>
          </>}
          {form.provider === 'MELLAT' && (
            <div>
              <label className="label-field"><span className="label">نام کاربری پذیرنده (UserName)</span>
              <input className="input" dir="ltr" autoComplete="off" value={form.accountUser} onChange={(e) => setForm({ ...form, accountUser: e.target.value })} /></label>
            </div>
          )}
          {selected?.needsApiKey && (
            <div>
              <label className="label-field"><span className="label">{form.provider === 'MELLAT' ? 'شمارهٔ ترمینال (Terminal ID)' : form.provider === 'AZKI' ? 'شناسهٔ پذیرنده (Merchant ID)' : INSTALLMENT.includes(form.provider) ? 'Client ID' : t.apiKey}</span>
              <input
                className="input"
                dir="ltr"
                value={form.apiKey}
                placeholder={editId ? t.leaveEmptyNoChange : ''}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
              /></label>
            </div>
          )}
          {selected?.needsSecret && (
            <div>
              <label className="label-field"><span className="label">{form.provider === 'MELLAT' ? 'رمز عبور پذیرنده (Password)' : form.provider === 'AZKI' ? 'کلید API' : INSTALLMENT.includes(form.provider) ? 'Client Secret' : t.secretKey}</span>
              <input
                className="input"
                dir="ltr"
                type="password"
                value={form.secretKey}
                placeholder={editId ? t.leaveEmptyNoChange : ''}
                onChange={(e) => setForm({ ...form, secretKey: e.target.value })}
              /></label>
            </div>
          )}
          {form.provider === 'PLISIO' && (
            <div>
              <label className="label-field"><span className="label">{t.cryptoCurrencies}</span>
              <input className="input" dir="ltr" placeholder="BTC,ETH,USDT_TRX" value={form.currencies} onChange={(e) => setForm({ ...form, currencies: e.target.value })} /></label>
            </div>
          )}
 {['CARD_TRANSFER','MOBOCOM_PAY'].includes(form.provider) && <fieldset className={`grid-column-span-3 ${setupStyles.transferGroup}`}>
 <legend>مسیر دریافت این درگاه</legend>
 <label className="flex items-center gap-2 panel-toggle"><input type="checkbox" checked={form.autoVerify} onChange={(e) => setForm({ ...form, autoVerify: e.target.checked })} /> استفاده از تطبیق پیامکی در این درگاه</label>
 <p className="muted text-sm">اجازهٔ تأیید خودکار و آمادگی پیامک هر کارت در بخش «حساب‌ها و تأیید خودکار» مدیریت می‌شود.</p>
 {!form.autoVerify && <p className="muted text-sm">{form.provider === 'MOBOCOM_PAY' ? 'درگاه موبوکام‌پی برای ثبت به تأیید خودکار نیاز دارد. برای دریافت دستی، نوع «کارت به کارت / انتقال بانکی» را انتخاب کنید.' : 'با خاموش بودن این گزینه، رسید پرداخت دستی بررسی می‌شود.'}</p>}
 {form.autoVerify && <>
 <label className="label-field"><span className="label">حساب مقصد این درگاه</span><select className="select" aria-describedby="gateway-destination-help" value={form.autoBankAccountId ?? ''} onChange={(e) => setForm({ ...form, autoBankAccountId: e.target.value ? Number(e.target.value) : null })}><option value="">فهرست مشترک حساب‌ها</option>
 {form.autoBankAccountId && !bankAccounts.some(account => account.id === form.autoBankAccountId) &&
  <option disabled value={form.autoBankAccountId}>حساب قبلی در دسترس نیست. مقصد جدید انتخاب کنید.</option>}
 {bankAccounts.filter(a => a.active || a.id === form.autoBankAccountId).map(a => <option key={a.id} value={a.id} disabled={!a.active}>{a.bankName} · {a.holderName} · {a.collectionUse === 'MOBOCOM_PAY' ? 'اختصاصی' : 'عمومی'} · شناسه {a.id}{!a.active && ' (غیرفعال)'}</option>)}</select></label>
 <p id="gateway-destination-help" className="muted">یک حساب ثابت انتخاب کنید یا دریافت را به فهرست مشترک بسپارید. فاکتورهای عادی سایت برای دریافت خودکار از حساب اختصاصی استفاده می‌کنند. پرداخت پذیرنده می‌تواند به حساب عمومی هم واریز شود.</p>
 <Link href={`/admin/gateways?view=accounts${form.autoBankAccountId ? `&bankAccountId=${form.autoBankAccountId}` : ''}`} className="btn btn-ghost">باز کردن حساب‌های مقصد</Link>
 {!payEnabled && <p className="muted">موبوکام‌پی غیرفعال است؛ مسیر تأیید پیامکی در دسترس نیست.</p>}
 <fieldset className={setupStyles.transferGroup}><legend>اطلاعات مقصد در صفحهٔ پرداخت</legend><p className="muted text-sm">مبلغ همیشه نمایش داده می‌شود. فقط مبلغ و شماره کارت دکمهٔ کپی دارند. حداقل یک شمارهٔ مقصد را انتخاب کنید.</p>
 {([['cardNumber','شماره کارت'],['bankName','نام بانک'],['holderName','نام صاحب حساب'],['accountNumber','شماره حساب'],['iban','شماره شبا']] as const).map(([key,label]) => <label key={key} className="flex items-center gap-2 panel-toggle"><input type="checkbox" checked={form.autoDisplay[key]} onChange={event => setForm({ ...form, autoDisplay: { ...form.autoDisplay, [key]: event.target.checked } })} />{label}</label>)}
 </fieldset>
 </>}
 </fieldset>}
          <div>
            <label className="label-field"><span className="label">{t.feePercent}</span>
            <input className="input num" type="number" step="0.01" value={form.feePercent} onChange={(e) => setForm({ ...form, feePercent: e.target.value })} /></label>
          </div>
          <div>
            <label className="label-field"><span className="label">{t.minAmount}</span>
            <input className="input num" type="number" step="0.01" value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} /></label>
          </div>
          <div>
            <label className="label-field"><span className="label">{t.sortOrder}</span>
            <input className="input num" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></label>
          </div>
          <div className="grid-column-span-3">
            <label className="label-field"><span className="label">{form.provider === 'MANUAL' ? t.paymentInstructions : t.instructionsOptional}</span>
            <textarea
              className="textarea"
              rows={form.provider === 'MANUAL' ? 4 : 2}
              dir={form.provider === 'MANUAL' ? 'ltr' : undefined}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            /></label>
          </div>
          <div>
            <span className="label">{t.active}</span>
            <label className="flex items-center gap-2 panel-toggle">
              <input type="checkbox" checked={form.active !== false} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              <span className="text-sm">{t.active}</span>
            </label>
          </div>
          <div>
            <span className="label">{t.defaultGateway}</span>
            <label className="flex items-center gap-2 panel-toggle">
              <input type="checkbox" checked={form.isDefault === true} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />
              <span className="text-sm">{t.makeDefault}</span>
            </label>
          </div>
          <div className="flex gap-2">
 <button type="submit" className="btn btn-primary flex-1" disabled={!editId && form.provider === 'MOBOCOM_PAY' && !form.autoVerify}>{editId ? t.save : t.addGateway}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setShowForm(false); setEditId(null); setForm(EMPTY) }}>{t.cancel}</button>
          </div>
          {selected && <div className="grid-column-span-3 muted text-xs">{isFa ? selected.hintFa : selected.hint}</div>}
        </form>
      )}

      {gateways.length > 0 && !gateways.some((g) => g.active && g.usable) && (
        <div className="card mb-6" style={{ borderColor: 'var(--warning)' }}>
          <b>⚠ {t.gwNoneUsable}</b>
          <p className="muted mt-1">{t.gwNoneUsableHint}</p>
        </div>
      )}

      <div className="grid-2">
        {gateways.map((g) => (
          <div key={g.id} className={`card card-hover ${!g.active ? 'opacity-50' : ''}`}>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <div>
                <h3 className="font-bold flex items-center gap-2">
                  {g.provider === 'PLISIO' ? '🪙' : g.provider === 'FRENZYEX' || g.provider === 'CARD_TRANSFER' ? '🏦' : '💸'} {g.name}
                  <span className="badge badge-gray">{g.provider}</span>
                </h3>
                <div className="muted text-xs num" dir="ltr">
                  {g.fiat} {g.feePercent ? `· ${g.feePercent}% fee` : ''} {g.minAmount ? `· min ${g.minAmount} ${g.fiat}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {g.isDefault && <span className="badge badge-purple">{t.defaultGateway}</span>}
                {g.active && !g.usable && <span className="badge badge-amber">⚠ {t.gwIncomplete}</span>}
                <span className={`badge ${g.active ? 'badge-green' : 'badge-red'}`}>{g.active ? t.panelActive : t.panelInactive}</span>
              </div>
            </div>

            {['CARD_TRANSFER', 'MOBOCOM_PAY'].includes(g.provider) ? <>
              <dl className={setupStyles.facts}>
                <div><dt>روش تأیید تنظیم‌شده</dt><dd>{g.provider === 'MOBOCOM_PAY' || g.autoVerify ? 'تطبیق پیامک بانکی' : 'بررسی دستی رسید'}</dd></div>
                <div><dt>حساب مقصد تنظیم‌شده</dt><dd>{g.autoVerify || g.provider === 'MOBOCOM_PAY'
                  ? g.autoBankAccountId ? (bankAccounts.find(account => account.id === g.autoBankAccountId)?.bankName ?? 'حساب در دسترس نیست') + ' · شناسه ' + g.autoBankAccountId : 'فهرست مشترک موبوکام‌پی'
                  : 'حساب عمومی؛ تابع مسیر پرداخت'}</dd></div>
                <div><dt>آمادگی فاکتور عادی سایت</dt><dd>{!g.active ? 'درگاه غیرفعال است' : g.usable ? 'قابل ارائه طبق بررسی سرور' : 'تنظیمات کامل نیست'}</dd></div>
              </dl>
              <p className="muted text-sm">برای پذیرندگان، دسترسی درگاه و مقصد پایانه هم بررسی می‌شود. آزمون تنظیمات به معنی دریافت پیام یا تأیید مالی نیست.</p>
              {payEnabled ? <Link className="btn btn-ghost" href="/admin/gateways?view=accounts">بررسی اتصال پیامک حساب</Link> : <p className="muted text-sm">موبوکام‌پی غیرفعال است؛ مسیر تأیید پیامکی در دسترس نیست.</p>}
            </> : <><div className="credential-row">
              <span className="muted text-xs">{t.apiKey}</span>
              {g.hasApiKey ? <code dir="ltr">{g.apiKeyMasked}</code> : <span className="muted">{t.notSet}</span>}
            </div>
            <div className="credential-row">
              <span className="muted text-xs">{t.secretKey}</span>
              {g.hasSecret ? <code dir="ltr">{g.secretMasked}</code> : <span className="muted">{t.notSet}</span>}
            </div></>}
            {g.currencies && <div className="muted text-xs mt-2 num" dir="ltr">{t.cryptoCurrencies}: {g.currencies}</div>}

            <div className="flex gap-2 flex-wrap mt-4">
              <button className="btn btn-ghost imp-py-1-5" disabled={working} onClick={() => test(g)}>
                {testing === g.id ? t.testing : ['CARD_TRANSFER', 'MOBOCOM_PAY'].includes(g.provider) ? 'بررسی تنظیمات درگاه' : `🔌 ${t.testGateway}`}
              </button>
              <button className="btn btn-ghost imp-py-1-5" onClick={() => edit(g)}>✏️ {t.edit}</button>
              <button className="btn btn-ghost imp-py-1-5" onClick={() => patch(g.id, { active: !g.active })}>
                {g.active ? `⏸ ${t.deactivate}` : `▶ ${t.activatePanel}`}
              </button>
              {!g.isDefault && g.active && (
                <button className="btn btn-ghost imp-py-1-5" onClick={() => patch(g.id, { isDefault: true })}>⭐ {t.makeDefault}</button>
              )}
              <button className="btn btn-danger imp-py-1-5" onClick={() => remove(g.id)}>{t.delete}</button>
            </div>
          </div>
        ))}
      </div>
      </fieldset>
    </div>
  )
}
