'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import {
  ACCOUNT_OWNERSHIPS, ACCOUNT_PERMISSIONS, EMPTY_PURCHASE_INFO, MAX_ACTIVATION_GUIDES,
  MAX_ACTIVATION_STEPS, PURCHASE_FORMATS, readPurchaseInfo,
  type AccountPermission, type AccountTerms, type ActivationGuide, type PurchaseFormat, type PurchaseInfo,
} from '@/modules/store/domain/purchase-info'

type Form = Record<string, any>
const FORMAT_LABEL: Record<PurchaseFormat, string> = { AUTO: 'تشخیص از تنظیمات محصول', FILE: 'فایل دیجیتال', ACCOUNT: 'حساب کاربری', CODE: 'کد دیجیتال', SERVICE: 'خدمت', PHYSICAL: 'کالای فیزیکی', MIXED: 'ترکیبی' }

const OWNERSHIP_LABEL = { DEDICATED: 'اختصاصی', SHARED: 'اشتراکی' }
const PERMISSION_LABEL = { ALLOWED: 'مجاز', RESTRICTED: 'غیرمجاز' }
const PERMISSION_FIELDS = [
  ['changeEmail', 'تغییر ایمیل'],
  ['changePassword', 'تغییر رمز عبور'],
  ['transfer', 'واگذاری حساب'],
] as const
const COUNT_FIELDS = [
  ['simultaneousUsers', 'سقف کاربران هم‌زمان'],
  ['devices', 'سقف دستگاه‌ها'],
] as const

function AccountTermsEditor({ terms, onChange }: { terms: AccountTerms; onChange: (terms: AccountTerms) => void }) {
  return <fieldset className="sa-field">
    <legend>مالکیت و شرایط استفاده از حساب</legend>
    <p className="sa-sub">شرایط اعلام‌شده در صفحه محصول نمایش داده می‌شود. هیچ اطلاعات ورود یا رمز عبوری وارد نکنید.</p>
    <div className="sa-grid">
      <label className="sa-field">
        <span>نوع حساب</span>
        <select className="select" value={terms.ownership ?? ''} onChange={event => {
          const value = ACCOUNT_OWNERSHIPS.find(option => option === event.target.value)
          onChange({ ...terms, ownership: value })
        }}>
          <option value="">اعلام نشده</option>
          {ACCOUNT_OWNERSHIPS.map(value => <option key={value} value={value}>{OWNERSHIP_LABEL[value]}</option>)}
        </select>
      </label>
      {COUNT_FIELDS.map(([key, label]) => <label className="sa-field" key={key}>
        <span>{label}</span>
        <input className="input" type="number" inputMode="numeric" min={1} max={10000} step={1} placeholder="اعلام نشده"
          value={terms[key] ?? ''} onChange={event => onChange({ ...terms, [key]: event.target.value === '' ? undefined : event.target.valueAsNumber })} />
      </label>)}
      {PERMISSION_FIELDS.map(([key, label]) => <label className="sa-field" key={key}>
        <span>{label}</span>
        <select className="select" value={terms[key] ?? ''} onChange={event => onChange({ ...terms, [key]: (event.target.value || undefined) as AccountPermission | undefined })}>
          <option value="">اعلام نشده</option>
          {ACCOUNT_PERMISSIONS.map(value => <option key={value} value={value}>{PERMISSION_LABEL[value]}</option>)}
        </select>
      </label>)}
    </div>
  </fieldset>
}

function ActivationGuidesEditor({ guides, plans, onChange }: { guides: ActivationGuide[]; plans: string[]; onChange: (guides: ActivationGuide[]) => void }) {
  const updateGuide = (index: number, patch: Partial<ActivationGuide>) =>
    onChange(guides.map((guide, at) => at === index ? { ...guide, ...patch } : guide))

  return <fieldset className="sa-field">
    <legend>راهنماهای فعال‌سازی</legend>
    <p className="sa-sub">نام طرح را مطابق نام گزینهٔ فروش بنویسید. هر مرحله را در یک خط جداگانه بیاورید. منطقه و طرح خالی یعنی راهنمای عمومی.</p>
    {plans.length > 0 && <datalist id="sa-activation-guide-plans">{plans.map(plan => <option key={plan} value={plan} />)}</datalist>}
    {guides.map((guide, index) => <fieldset className="sa-field" key={index}>
      <legend>راهنمای {index + 1}</legend>
      <div className="sa-grid">
        <label className="sa-field"><span>منطقه</span><input className="input" dir="auto" maxLength={80} value={guide.region} onChange={event => updateGuide(index, { region: event.target.value })} /></label>
        <label className="sa-field"><span>نام طرح</span><input className="input" dir="auto" list={plans.length > 0 ? 'sa-activation-guide-plans' : undefined} maxLength={120} value={guide.plan} onChange={event => updateGuide(index, { plan: event.target.value })} /></label>
      </div>
      <label className="sa-field">
        <span>مراحل فعال‌سازی (حداکثر {MAX_ACTIVATION_STEPS} مرحله)</span>
        <textarea className="input" dir="auto" rows={4} maxLength={MAX_ACTIVATION_STEPS * 601 - 1} value={guide.steps.join('\n')}
          onChange={event => updateGuide(index, { steps: event.target.value.split('\n') })} />
      </label>
      <button type="button" className="sa-link is-danger" aria-label={`حذف راهنمای ${index + 1}`}
        onClick={() => onChange(guides.filter((_, at) => at !== index))}>حذف راهنما</button>
    </fieldset>)}
    <button type="button" className="btn btn-ghost" disabled={guides.length >= MAX_ACTIVATION_GUIDES}
      onClick={() => onChange([...guides, { region: '', plan: '', steps: [''] }])}>افزودن راهنما</button>
  </fieldset>
}

export default function PurchaseInfoEditor({ form, update }: { form: Form; update: (key: string, value: unknown) => void }) {
  // Keep the controlled draft as typed. The Catalog write validates and normalizes it on save.
  const draft = form.purchaseInfo && typeof form.purchaseInfo === 'object' && !Array.isArray(form.purchaseInfo)
    ? form.purchaseInfo as Partial<PurchaseInfo>
    : readPurchaseInfo(form.purchaseInfo)
  const info = { ...EMPTY_PURCHASE_INFO, ...draft }
  const variants = Array.isArray(form.variants) ? form.variants as { name?: string; active?: boolean }[] : []
  const plans = [...new Set(variants.flatMap(variant => variant.active !== false && variant.name?.trim() ? [variant.name.trim()] : []))]
  const patch = (values: Partial<typeof info>) => update('purchaseInfo', { ...info, ...values })
  return <section id="sa-purchase-info" className="sa-card" aria-labelledby="sa-purchase-info-title">
    <header className="sa-card-head"><h2 id="sa-purchase-info-title">آنچه خریدار دریافت می‌کند</h2><span className="sa-tag">پیش از خرید</span></header>
    <p className="sa-hint">فقط مواردی را بنویسید که برای همین محصول تأیید شده‌اند. «تشخیص از تنظیمات محصول» نوع واقعی تحویل و اطلاعاتی را که همین محصول درخواست می‌کند نمایش می‌دهد.</p>
    <div className="sa-grid">
      <label className="sa-field"><span>نوع دریافت</span><select className="select" value={info.format} onChange={event => patch({ format: event.target.value as PurchaseFormat })}>{PURCHASE_FORMATS.map(format => <option key={format} value={format}>{FORMAT_LABEL[format]}</option>)}</select></label>
      <label className="sa-field"><span>زمان آماده‌سازی اعلام‌شده (ساعت؛ صفر یعنی اعلام نشده)</span><input className="input" type="number" min={0} max={8760} step={1} value={info.preparationHours} onChange={event => patch({ preparationHours: event.target.value === '' ? 0 : Number(event.target.value) })} /></label>
      <label className="sa-field"><span>مدت اعتبار (روز؛ صفر یعنی اعلام نشده)</span><input className="input" type="number" min={0} max={3650} step={1} value={info.validityDays} onChange={event => patch({ validityDays: event.target.value === '' ? 0 : Number(event.target.value) })} /></label>
    </div>
    <fieldset className="sa-field"><legend>مواردی که شامل خرید هستند <small className="sa-sub">حداکثر ۱۲ مورد، هرکدام تا ۱۶۰ نویسه</small></legend>
      <div className="sa-grid">{info.includes.map((item, index) => <div className="sa-field" key={index}><label><span>مورد {index + 1}</span><input className="input" maxLength={160} value={item} onChange={event => patch({ includes: info.includes.map((entry, at) => at === index ? event.target.value : entry) })} /></label><button type="button" className="sa-link is-danger" aria-label={`حذف مورد ${index + 1}`} onClick={() => patch({ includes: info.includes.filter((_, at) => at !== index) })}>حذف مورد</button></div>)}</div>
      <button type="button" className="btn btn-ghost" disabled={info.includes.length >= 12} onClick={() => patch({ includes: [...info.includes, ''] })}>افزودن مورد</button>
    </fieldset>
    <label className="sa-field"><span>پیش‌نیازها و اطلاعات لازم</span><textarea className="input" rows={3} maxLength={1200} value={info.requirements} onChange={event => patch({ requirements: event.target.value })} /><small className="sa-sub">از جمله اطلاعاتی که برای انجام سفارش نیاز است؛ فیلدهای فرم سفارش نیز جداگانه نمایش داده می‌شوند.</small></label>
    <label className="sa-field"><span>پشتیبانی</span><textarea className="input" rows={3} maxLength={1200} value={info.support} onChange={event => patch({ support: event.target.value })} /></label>
    <label className="sa-field"><span>راهنمای استفاده (اختیاری)</span><textarea className="input" rows={4} maxLength={2000} value={info.instructions} onChange={event => patch({ instructions: event.target.value })} /></label>
    <fieldset className="sa-form">
      <legend>پیش‌سفارش</legend>
      <label className="sa-row"><input type="checkbox" checked={!!info.preorder} onChange={event => patch({
        preorder: event.target.checked ? { expectedOn: '', delayPolicy: '' } : undefined,
      })} />دریافت پیش‌سفارش</label>
      {info.preorder && <>
        <label className="sa-field"><span>تاریخ برآورد آماده‌سازی</span><JalaliDateInput aria-label="تاریخ برآورد آماده‌سازی" value={info.preorder.expectedOn} required
          onChange={expectedOn => patch({ preorder: { ...info.preorder!, expectedOn } })} /></label>
        <label className="sa-field"><span>شرایط تأخیر و انصراف</span><textarea className="input" rows={3} maxLength={800} required value={info.preorder.delayPolicy}
          onChange={event => patch({ preorder: { ...info.preorder!, delayPolicy: event.target.value } })} /></label>
        <p className="sa-hint">موجودی قابل فروش را برابر تعداد قابل پذیرش تنظیم کنید. مبلغ سفارش طبق روش پرداخت انتخابی در تکمیل خرید محاسبه می‌شود.</p>
      </>}
    </fieldset>
    <AccountTermsEditor terms={info.accountTerms ?? {}} onChange={accountTerms => patch({ accountTerms })} />
    <ActivationGuidesEditor guides={info.activationGuides ?? []} plans={plans} onChange={activationGuides => patch({ activationGuides })} />
  </section>
}
