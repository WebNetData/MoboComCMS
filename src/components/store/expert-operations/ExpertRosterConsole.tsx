'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { MAX_EXPERT_CAPACITY, MAX_EXPERT_STEPS, MAX_EXPERT_TEMPLATES, type ExpertOperationsPolicy, type ExpertPresence, type ExpertStep, type ExpertTemplate } from '@/modules/store/domain/expert-operations'
import s from './expert-operations.module.css'
import { minorToDecimal, normalizeCurrency, toMinor } from '@/shared/money'

type Profile = { presence: ExpertPresence; availableUntil: string | null; capacity: number; skills: string[]; productIds: number[]; updatedAt?: string }
type Expert = { userId: number; name: string; role?: string; profile: Profile | null }
type Product = { id: number; name?: string; title?: string; currency: string; digitalMode: string; sellerId: number | null }
type Snapshot = { policy: ExpertOperationsPolicy; revision: number | string; experts: Expert[]; products: Product[]; manager: boolean }
const endpoint = '/api/admin/store/expert-operations'

async function call<T>(method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const response = await fetch(endpoint, { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'تنظیم کارشناسان دریافت نشد.')
  return result as T
}
const productName = (product: Product) => product.name || product.title || `محصول ${product.id.toLocaleString('fa-IR')}`
const localInput = (iso?: string | null) => {
  if (!iso) return ''
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function ProfileRow({ expert, products, manager, revision, busy, onSave }: { expert: Expert; products: Product[]; manager: boolean; revision: number | string; busy: boolean; onSave: (event: FormEvent<HTMLFormElement>, expert: Expert) => void }) {
  const profile = expert.profile
  return <li className={s.expert}>
    <div className={s.expertHeader}><div><b>{expert.name}</b><p>{expert.role || `شناسه ${expert.userId.toLocaleString('fa-IR')}`}</p></div><span className="sa-tag">{profile?.presence === 'AVAILABLE' ? 'در دسترس' : profile?.presence === 'BUSY' ? 'مشغول' : 'آفلاین'}</span></div>
    <form className={s.profileForm} onSubmit={event => onSave(event, expert)}>
      <input type="hidden" name="userId" value={expert.userId} /><input type="hidden" name="revision" value={revision} />
      <div className={s.profileGrid}>
        <label><span>وضعیت حضور</span><select className="input" name="presence" defaultValue={profile?.presence || 'OFFLINE'} disabled={busy}><option value="AVAILABLE">در دسترس</option><option value="BUSY">مشغول</option><option value="OFFLINE">آفلاین</option></select></label>
        <label><span>تا چه زمانی در دسترس هستید؟</span><JalaliDateInput aria-label="تا چه زمانی در دسترس هستید؟" withTime name="availableUntil" defaultValue={localInput(profile?.availableUntil)} disabled={busy} /></label>
        {manager && <><label><span>ظرفیت کار باز (۱ تا {MAX_EXPERT_CAPACITY})</span><input className="input" type="number" name="capacity" min={1} max={MAX_EXPERT_CAPACITY} defaultValue={profile?.capacity || 3} required disabled={busy} /></label><label><span>مهارت‌ها (با ویرگول جدا کنید)</span><input className="input" name="skills" defaultValue={profile?.skills.join(', ')} maxLength={4000} placeholder="پرداخت، راه‌اندازی" disabled={busy} /></label></>}
      </div>
      {manager && <fieldset className={s.section}><legend>محصولاتی که کارشناس می‌تواند بپذیرد</legend><small>اگر هیچ محصولی انتخاب نشود، همهٔ محصولات مجاز است.</small><ul className={s.productList}>{products.map(product => <li key={product.id}><label><input type="checkbox" name="productIds" value={product.id} defaultChecked={!!profile?.productIds.includes(product.id)} disabled={busy} /><span>{productName(product)}</span></label></li>)}</ul></fieldset>}
      {!manager && <small>برای انتخاب زمان حضور، حداکثر تا ۲۴ ساعت آینده برنامه‌ریزی کنید.</small>}
      <button className="btn btn-ghost" type="submit" disabled={busy}>ذخیرهٔ وضعیت کارشناس</button>
    </form>
  </li>
}

function TemplateEditor({ template, products, busy, onSave, onDelete }: { template: ExpertTemplate; products: Product[]; busy: boolean; onSave: (next: ExpertTemplate) => void; onDelete: () => void }) {
  const [draft, setDraft] = useState(template)
  const [expressAmount, setExpressAmount] = useState(() => template.express ? minorToDecimal(BigInt(template.express.surchargeMinor), template.express.currency) : '')
  const [expressError, setExpressError] = useState('')
  useEffect(() => {
    setDraft(template)
    setExpressAmount(template.express ? minorToDecimal(BigInt(template.express.surchargeMinor), template.express.currency) : '')
  }, [template])
  const product = products.find(item => item.id === draft.productId)
  const canConfigureExpress = product?.digitalMode === 'MANUAL' && product.sellerId === null
  const currency = normalizeCurrency(product?.currency || draft.express?.currency || 'IRT')
  const patchExpress = (patch: Partial<NonNullable<ExpertTemplate['express']>>) => {
    setDraft(current => ({ ...current, express: current.express ? { ...current.express, ...patch } : undefined }))
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setExpressError('')
    if (!draft.express) { onSave(draft); return }
    try {
      const surchargeMinor = toMinor(expressAmount, currency)
      if (surchargeMinor <= 0n || surchargeMinor > 999_999_999_999n) throw Error()
      onSave({ ...draft, express: { ...draft.express, currency, surchargeMinor: surchargeMinor.toString() } })
    } catch { setExpressError('هزینهٔ سرویس فوری را با مبلغ مثبت و اعشار مجاز وارد کنید.') }
  }
  const patchStep = (index: number, patch: Partial<ExpertStep>) => setDraft(current => ({ ...current, steps: current.steps.map((step, at) => at === index ? { ...step, ...patch } : step) }))
  return <form className={s.section} onSubmit={submit}>
    <div className={s.expertHeader}><b>{products.find(item => item.id === draft.productId) ? productName(products.find(item => item.id === draft.productId)!) : `محصول ${draft.productId.toLocaleString('fa-IR')}`}</b><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onDelete}>حذف روند</button></div>
    <label className={s.field}><span>شرایط ضمانت</span><textarea className="input" rows={2} maxLength={4000} value={draft.warrantyTerms} onChange={event => setDraft(value => ({ ...value, warrantyTerms: event.target.value }))} disabled={busy} /></label>
    <div className={s.twoCol}><label><span>مدت ضمانت (روز؛ صفر یعنی بدون ضمانت)</span><input className="input" type="number" min={0} max={3650} value={draft.warrantyDays} onChange={event => setDraft(value => ({ ...value, warrantyDays: Number(event.target.value) }))} disabled={busy} /></label><span className={s.hint}>ضمانت فقط پس از تکمیل سفارش آغاز می‌شود.</span></div>
    <div className={s.stepEditor}><b>مراحل کار</b>{draft.steps.map((step, index) => <div className={s.stepRow} key={`${index}-${step.key}`}><label><span>نام مرحله</span><input className="input" value={step.label} maxLength={120} onChange={event => patchStep(index, { label: event.target.value })} disabled={busy} /></label><label><span>مهارت لازم</span><input className="input" value={step.skill} maxLength={64} onChange={event => patchStep(index, { skill: event.target.value })} disabled={busy} /></label><button className="btn btn-ghost" type="button" aria-label="حذف مرحله" disabled={busy} onClick={() => setDraft(value => ({ ...value, steps: value.steps.filter((_, at) => at !== index) }))}>حذف مرحله</button></div>)}
      {draft.steps.length < MAX_EXPERT_STEPS && <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => setDraft(value => ({ ...value, steps: [...value.steps, { key: `step-${crypto.randomUUID().slice(0, 8)}`, label: '', skill: '' }] }))}>افزودن مرحله</button>}
    </div>
    <label className="sh-check"><input type="checkbox" checked={draft.showCapacity === true} onChange={event => setDraft(value => ({
      ...value, showCapacity: event.target.checked ? true : undefined,
    }))} disabled={busy} />نمایش وضعیت پذیرش در صفحهٔ محصول</label>
    {(canConfigureExpress || draft.express) && <fieldset className={s.section}>
      <legend>سرویس فوری</legend>
      <label className="sh-check"><input type="checkbox" checked={!!draft.express} disabled={busy || (!canConfigureExpress && !draft.express)} onChange={event => {
        const enabled = event.target.checked
        setDraft(current => ({ ...current, express: enabled ? { currency, surchargeMinor: '1', startWithinMinutes: 60, requirements: '' } : undefined }))
      }} />فعال‌کردن خرید فوری با ظرفیت کارشناس</label>
      {draft.express && <>
        <div className={s.twoCol}>
          <label><span>هزینهٔ اضافه ({currency === 'IRT' ? 'تومان' : currency})</span><input className="input" type="text" inputMode="decimal" dir="ltr" value={expressAmount} maxLength={20} onChange={event => setExpressAmount(event.target.value)} required disabled={busy} /></label>
          <label><span>مهلت شروع پس از پرداخت (دقیقه)</span><input className="input" type="number" min={15} max={1440} required disabled={busy} value={draft.express.startWithinMinutes || ''} onChange={event => patchExpress({ startWithinMinutes: Number(event.target.value) })} /></label>
        </div>
        <label className={s.field}><span>پیش‌نیازهای شروع برای خریدار</span><textarea className="input" rows={2} maxLength={700} required value={draft.express.requirements} onChange={event => patchExpress({ requirements: event.target.value })} disabled={busy} /></label>
        <p className={s.hint}>پرداخت از کیف پول انجام می‌شود. در صورت تأخیر در شروع، هزینهٔ سرویس فوری به کیف پول خریدار برمی‌گردد.</p>
        {expressError && <p className="sa-notice is-error" role="alert">{expressError}</p>}
      </>}
    </fieldset>}
    <button className="btn btn-primary" type="submit" disabled={busy || draft.steps.some(step => !step.label.trim() || !step.skill.trim()) || (draft.express && (!canConfigureExpress || !draft.steps.length)) || !draft.steps.length && !draft.warrantyDays && !draft.warrantyTerms.trim()}>ذخیرهٔ روند محصول</button>
  </form>
}

export default function ExpertRosterConsole() {
  const [data, setData] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [newProduct, setNewProduct] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setData(await call<Snapshot>('GET')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'دریافت کارشناسان ممکن نشد.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function saveProfile(event: FormEvent<HTMLFormElement>, expert: Expert) {
    event.preventDefault(); if (!data) return
    const form = new FormData(event.currentTarget)
    const presence = String(form.get('presence')) as ExpertPresence
    const rawUntil = String(form.get('availableUntil') || '')
    const availableUntil = presence === 'AVAILABLE' ? new Date(rawUntil || Date.now() + 8 * 60 * 60_000).toISOString() : null
    setBusy(true); setError(''); setNotice('')
    try {
      await call('POST', { action: 'profile', userId: expert.userId, revision: expert.profile?.updatedAt || null, presence, availableUntil, ...(data.manager ? { capacity: Number(form.get('capacity')), skills: String(form.get('skills') || '').split(/[,،]/).map(value => value.trim()).filter(Boolean), productIds: form.getAll('productIds').map(Number) } : {}) })
      setNotice('وضعیت و ظرفیت کارشناس ذخیره شد.'); await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیرهٔ کارشناس انجام نشد.') }
    finally { setBusy(false) }
  }

  async function savePolicy(policy: ExpertOperationsPolicy) {
    if (!data) return
    setBusy(true); setError(''); setNotice('')
    try { await call('POST', { action: 'policy', policy, revision: data.revision }); setNotice('روند و سیاست واگذاری ذخیره شد.'); await load() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیرهٔ روند انجام نشد.') }
    finally { setBusy(false) }
  }

  function profileSubmit(event: FormEvent<HTMLFormElement>, expert: Expert) { void saveProfile(event, expert) }
  function saveTemplate(next: ExpertTemplate) {
    if (!data) return
    const templates = data.policy.templates.some(item => item.productId === next.productId) ? data.policy.templates.map(item => item.productId === next.productId ? next : item) : [...data.policy.templates, next]
    void savePolicy({ ...data.policy, templates })
  }
  const setPolicyTemplates = (templates: ExpertTemplate[]) => { if (data) void savePolicy({ ...data.policy, templates }) }
  if (loading && !data) return <section className={`sa-card ${s.panel}`} aria-busy="true"><p role="status">در حال دریافت کارشناسان و روندها…</p></section>
  return <details className={`sa-card ${s.manager}`}>
    <summary>کارشناسان، ظرفیت و مراحل خدمت</summary>
    {error && <p className="sa-notice is-error" role="alert">{error}</p>}{notice && <p className="sa-notice is-ok" role="status">{notice}</p>}
    {!data && <button className="btn btn-ghost" type="button" onClick={() => void load()}>تلاش دوباره</button>}
    {data && <>
      <section className={s.section}><h3>حضور و ظرفیت کارشناسان</h3><p>{data.manager ? 'حضور، مهارت و ظرفیت را برای واگذاری کار به‌روز کنید.' : 'زمان حضور خود را تعیین کنید؛ مدیر سفارش‌ها مهارت و ظرفیت را مدیریت می‌کند.'}</p><ul className={s.expertList}>{data.experts.map(expert => <ProfileRow key={expert.userId} expert={expert} products={data.products} manager={data.manager} revision={data.revision} busy={busy} onSave={profileSubmit} />)}</ul></section>
      {data.manager && <>
        <PolicyEditor data={data} busy={busy} onSave={savePolicy} />
    <section className={s.section}><h3>روند هر سفارش</h3><p>برای واگذاری خودکار، محصول باید مرحلهٔ شروع و کارشناس واجد شرایط داشته باشد.</p><form className={s.twoCol} onSubmit={event => { event.preventDefault(); const id = Number(newProduct); if (id > 0) { const product = data.products.find(item => item.id === id); if (product && !data.policy.templates.some(item => item.productId === id)) saveTemplate({ productId: id, steps: [{ key: 'review', label: 'بررسی سفارش', skill: 'general' }], warrantyDays: 0, warrantyTerms: '' }); setNewProduct('') } }}><label><span>افزودن روند برای محصول</span><select className="input" value={newProduct} onChange={event => setNewProduct(event.target.value)}><option value="">انتخاب محصول</option>{data.products.filter(item => !data.policy.templates.some(template => template.productId === item.id)).map(item => <option key={item.id} value={item.id}>{productName(item)}</option>)}</select></label><button className="btn btn-secondary" type="submit" disabled={busy || !newProduct || data.policy.templates.length >= MAX_EXPERT_TEMPLATES}>افزودن روند</button></form>{data.policy.templates.map(template => <TemplateEditor key={template.productId} template={template} products={data.products} busy={busy} onSave={saveTemplate} onDelete={() => setPolicyTemplates(data.policy.templates.filter(item => item.productId !== template.productId))} />)}</section>
      </>}
    </>}
  </details>
}

function PolicyEditor({ data, busy, onSave }: { data: Snapshot; busy: boolean; onSave: (policy: ExpertOperationsPolicy) => void }) {
  return <section className={s.section}><h3>واگذاری خودکار</h3><label className={s.checkbox}><input type="checkbox" checked={data.policy.autoAssign} disabled={busy} onChange={event => onSave({ ...data.policy, autoAssign: event.target.checked })} /><span>سفارش‌های واجد شرایط به کارشناس در دسترس و دارای مهارت سپرده شوند.</span></label><small>ظرفیت باز، مهارت، محصول مجاز و زمان حضور در انتخاب کارشناس لحاظ می‌شود.</small></section>
}
