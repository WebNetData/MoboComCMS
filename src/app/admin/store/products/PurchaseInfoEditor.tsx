'use client'

import { EMPTY_PURCHASE_INFO, PURCHASE_FORMATS, readPurchaseInfo, type PurchaseFormat } from '@/modules/store/domain/purchase-info'

type Form = Record<string, any>
const FORMAT_LABEL: Record<PurchaseFormat, string> = { AUTO: 'تشخیص از تنظیمات محصول', FILE: 'فایل دیجیتال', ACCOUNT: 'حساب کاربری', CODE: 'کد دیجیتال', SERVICE: 'خدمت', PHYSICAL: 'کالای فیزیکی', MIXED: 'ترکیبی' }

export default function PurchaseInfoEditor({ form, update }: { form: Form; update: (key: string, value: unknown) => void }) {
  const stored = form.purchaseInfo === undefined ? EMPTY_PURCHASE_INFO : readPurchaseInfo(form.purchaseInfo)
  // An empty row is a valid editing draft; normalization removes it only when saving.
  const draftRows = form.purchaseInfo && typeof form.purchaseInfo === 'object' && Array.isArray(form.purchaseInfo.includes) ? form.purchaseInfo.includes as string[] : null
  const info = draftRows ? { ...stored, includes: draftRows } : stored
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
  </section>
}
