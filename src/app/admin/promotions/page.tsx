'use client'
import './promotions.css'

import { useState } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import { BASE_CURRENCY } from '@/shared/money/client'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import { localDateTime } from '@/shared/time/jalali'
import { Notice, Pager, useJson } from '../store/shared'

type Promotion = { salesChannel: 'ONLINE' | 'COUNTER' | 'BOTH'; membershipPlanId?: number | null; id: number; code: string; active: boolean; membersOnly?: boolean; kind: 'PERCENT' | 'FIXED'; value: number; currency: string; planId: number | null; minSubtotal: number; maxUses: number; perUserLimit: number; reservedCount: number; startsAt: string | null; endsAt: string | null }
type Form = Omit<Promotion, 'id' | 'reservedCount'>
type Listing = {
  promotions: (Promotion & { timing: string })[]; plans: { id: number; name: string; nameEn: string }[]
  vipPlans: { id: number; name: string }[]; page: number; pages: number; total: number
}
const blank: Form = { salesChannel: 'ONLINE', code: '', active: true, membersOnly: false, kind: 'PERCENT', value: 10, currency: BASE_CURRENCY, planId: null, membershipPlanId: null, minSubtotal: 0, maxUses: 0, perUserLimit: 1, startsAt: null, endsAt: null }

export default function AdminPromotionsPage() {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = (en: string, persian: string) => fa ? persian : en
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ q: '', timing: '', channel: '', kind: '', page: '1' })
  const { data, error, loading, reload } = useJson<Listing>(`/api/admin/promotions?${new URLSearchParams(filters)}`)
  const { promotions: rows = [], plans = [], vipPlans = [] } = data ?? {}
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const timingLabels: Record<string, string> = { OFF: L('Off', 'خاموش'), SCHEDULED: L('Scheduled', 'زمان‌بندی‌شده'), CURRENT: L('Within dates', 'در بازهٔ اعتبار'), ENDED: L('Expired', 'منقضی') }
  const [selected, setSelected] = useState<number | null>(null)
  const [form, setForm] = useState<Form>(blank)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  function edit(row: Promotion) { setSelected(row.id); setForm({ salesChannel: row.salesChannel || 'ONLINE', code: row.code, active: row.active, membersOnly: row.membersOnly === true, kind: row.kind, value: row.value, currency: row.currency, planId: row.planId, membershipPlanId: row.membershipPlanId ?? null, minSubtotal: row.minSubtotal, maxUses: row.maxUses, perUserLimit: row.perUserLimit, startsAt: row.startsAt, endsAt: row.endsAt }); setMessage('') }
  async function save() {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/admin/promotions', { method: selected ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, id: selected }) })
      const data = await response.json()
      if (!response.ok) throw Error(data.error || '')
      await reload(); setSelected(null); setForm(blank); setMessage(L('Discount saved.', 'کد تخفیف ذخیره شد.'))
    } catch (error) { setMessage(error instanceof Error && error.message ? error.message : L('Could not save discount.', 'ذخیرهٔ کد ناموفق بود.')) }
    finally { setBusy(false) }
  }
  const queue = <section className="card" aria-label={L('Discount list', 'فهرست کدهای تخفیف')}>
    <div className="flex justify-between items-center mb-4"><h2 className="h3">{L('Codes', 'کدها')}</h2><button type="button" className="btn btn-ghost" onClick={() => { setSelected(null); setForm(blank) }}>{L('New code', 'کد جدید')}</button></div>
    <form className="sa-toolbar" role="search" aria-label={L('Discount filters', 'فیلترهای کد تخفیف')} onSubmit={(event) => { event.preventDefault(); filter({ q: search.trim() }) }}>
      <label className="sa-field"><span>{L('Find code', 'جست‌وجوی کد')}</span><input type="search" className="input" dir="ltr" maxLength={32} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">{L('Search', 'جست‌وجو')}</button>
      <label className="sa-field"><span>{L('Validity', 'بازهٔ اعتبار')}</span><select className="select" value={filters.timing} onChange={(event) => filter({ timing: event.target.value })}><option value="">{L('All', 'همه')}</option>{Object.entries(timingLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="sa-field"><span>{L('Configured channel', 'کانال ثبت‌شده')}</span><select className="select" value={filters.channel} onChange={(event) => filter({ channel: event.target.value })}><option value="">{L('All', 'همه')}</option><option value="ONLINE">{L('Website', 'سایت')}</option><option value="COUNTER">{L('Shop counter', 'مغازه')}</option><option value="BOTH">{L('Both', 'هر دو')}</option></select></label>
      <label className="sa-field"><span>{L('Discount type', 'نوع تخفیف')}</span><select className="select" value={filters.kind} onChange={(event) => filter({ kind: event.target.value })}><option value="">{L('All', 'همه')}</option><option value="PERCENT">{L('Percentage', 'درصدی')}</option><option value="FIXED">{L('Fixed amount', 'مبلغ ثابت')}</option></select></label>
      {data && <small className="muted" role="status">{data.total.toLocaleString(fa ? 'fa-IR' : 'en')} {L('codes', 'کد')}</small>}
    </form>
    {error && <Notice tone="error">{error}</Notice>}
    <div aria-busy={loading}>
      {rows.map(row => <button type="button" key={row.id} className="ticket-ops-row" style={{ width: '100%' }} onClick={() => edit(row)}>
        <div className="ticket-ops-row-top"><bdi>{row.code}</bdi><span>{row.membersOnly && <span className="badge badge-purple">VIP</span>} <span className={row.timing === 'CURRENT' ? 'badge badge-green' : 'badge'}>{timingLabels[row.timing]}</span></span></div>
        <strong>{row.kind === 'PERCENT' ? `${row.value}%` : `${row.value} ${row.currency}`}</strong>
        <small>{row.reservedCount} / {row.maxUses || '∞'} {L('reserved or used', 'مصرف یا رزرو')}</small>
      </button>)}
      {data && !rows.length && <p className="muted">{L('No matching codes.', 'کدی با این فیلترها پیدا نشد.')}</p>}
    </div>
    {data && <Pager page={data.page} pages={data.pages} onPage={(page) => filter({ page: String(page) })} />}
  </section>
  return <section className="ticket-ops store-promotions"><header className="ticket-ops-header"><div><span className="ticket-eyebrow">رشد و بازاریابی</span><h1>{L('Discount codes', 'کدهای تخفیف')}</h1><p>{L('Control eligibility, dates and redemption limits.', 'شرایط استفاده، زمان اعتبار و سقف مصرف را مدیریت کنید.')}</p></div></header><div className="ticket-dept-grid">{queue}<div className="card"><h2 className="h3 mb-5">{selected ? L('Edit code', 'ویرایش کد') : L('New code', 'کد جدید')}</h2><div className="ticket-form-grid"><label className="ticket-field">{L('Code', 'کد')}<input className="input" dir="ltr" maxLength={32} value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></label><label className="ticket-field">{L('Type', 'نوع')}<select className="input" value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as Form['kind'] })}><option value="PERCENT">{L('Percentage', 'درصدی')}</option><option value="FIXED">{L('Fixed amount', 'مبلغ ثابت')}</option></select></label><label className="ticket-field">{form.kind === 'PERCENT' ? L('Percent', 'درصد') : L('Amount', 'مبلغ')}<input className="input" type="number" min={0} step={0.01} value={form.value} onChange={e => setForm({ ...form, value: Number(e.target.value) })} /></label><label className="ticket-field">{L('Currency', 'ارز')}<select className="input" value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value })}><option value="USD">{L('US dollar (USD)', 'دلار آمریکا (USD)')}</option><option value="IRT">تومان ایران (IRT)</option><option value="TMN">تومان ایران — نگارش قدیمی (TMN)</option><option value="IRR">ریال ایران (IRR)</option></select></label><label className="ticket-field">{L('Sales channel', 'کانال فروش')}<select className="input" value={form.salesChannel} onChange={e => setForm({ ...form, salesChannel: e.target.value as Form['salesChannel'] })}><option value="ONLINE">{L('Website', 'سایت')}</option><option value="COUNTER">{L('Shop counter', 'مغازه')}</option><option value="BOTH">{L('Both', 'هر دو')}</option></select></label><label className="ticket-field">{L('Plan scope', 'پلن مجاز')}<select className="input" value={form.planId || ''} onChange={e => setForm({ ...form, planId: e.target.value ? Number(e.target.value) : null })}><option value="">{L('All plans and products', 'همهٔ پلن‌ها و محصولات')}</option>{plans.map(plan => <option key={plan.id} value={plan.id}>{fa ? plan.name : plan.nameEn || plan.name}</option>)}</select></label>
<label>{L('VIP plan', 'پلن اشتراک ویژه')}<select className="input" value={form.membershipPlanId || ''} onChange={e => setForm({ ...form, membershipPlanId: e.target.value ? Number(e.target.value) : null })}><option value="">{L('All VIP plans', 'همهٔ پلن‌های ویژه')}</option>{vipPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select></label><label className="ticket-field">{L('Minimum subtotal', 'حداقل مبلغ سفارش')}<input className="input" type="number" min={0} step={0.01} value={form.minSubtotal} onChange={e => setForm({ ...form, minSubtotal: Number(e.target.value) })} /></label><label className="ticket-field">{L('Maximum uses · 0 = unlimited', 'سقف استفاده · صفر = نامحدود')}<input className="input" type="number" min={0} value={form.maxUses} onChange={e => setForm({ ...form, maxUses: Number(e.target.value) })} /></label><label className="ticket-field">{L('Uses per customer', 'سقف هر کاربر')}<input className="input" type="number" min={1} max={10} value={form.perUserLimit} onChange={e => setForm({ ...form, perUserLimit: Number(e.target.value) })} /></label><label className="ticket-field">{L('Starts', 'شروع')}<JalaliDateInput withTime className="input" value={localDateTime(form.startsAt)} onChange={(value) => setForm({ ...form, startsAt: value ? new Date(value).toISOString() : null })} /></label><label className="ticket-field">{L('Expires', 'پایان')}<JalaliDateInput withTime className="input" value={localDateTime(form.endsAt)} onChange={(value) => setForm({ ...form, endsAt: value ? new Date(value).toISOString() : null })} /></label></div><label className="ticket-dept-check"><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> {L('Active', 'فعال')}</label><label data-vip="" className="ticket-dept-check"><input type="checkbox" checked={form.membersOnly === true} onChange={e => setForm({ ...form, membersOnly: e.target.checked })} /> {L('VIP members only', 'فقط برای اعضای ویژه (VIP)')}</label><button className="btn btn-primary mt-5" disabled={busy} onClick={save}>{busy ? L('Saving…', 'در حال ذخیره…') : L('Save code', 'ذخیرهٔ کد')}</button>{message && <p className="mt-3" role="status">{message}</p>}</div></div></section>
}
