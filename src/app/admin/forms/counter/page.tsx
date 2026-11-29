'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import PublicForm from '@/components/site/PublicForm'
import { DEVICE_INTAKE_TEMPLATE, isDeviceReceiptForm, type FormDefinition } from '@/modules/forms/domain/forms'
import DoneMark from '../../store/DoneMark'
import '../../store/desk.css'
import styles from './counter.module.css'

type Saved = { id: number; pickupCode: string; receiptToken: string; smsQueued?: boolean }

/**
 * A customer in the shop (forms/server/counter): staff fill the form for them — the device, the problem, its lock —
 * and the answer is taken in at once at the step that issues the receipt. Then the two receipts are printed.
 */
export default function CounterPage() {
  const [forms, setForms] = useState<FormDefinition[]>([])
  const [canBuild, setCanBuild] = useState(false)
  const [formId, setFormId] = useState(0)
  const [storeWarrantyDeviceId, setStoreWarrantyDeviceId] = useState(0)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<Saved | null>(null)
  const savedPanel = useRef<HTMLElement>(null)
  const [round, setRound] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const id = Number(new URLSearchParams(window.location.search).get('form'))
    const rawWarrantyId = Number(new URLSearchParams(window.location.search).get('warrantyDevice'))
    const warrantyId = Number.isSafeInteger(rawWarrantyId) && rawWarrantyId > 0 ? rawWarrantyId : 0
    setLoading(true)
    setError('')
    setForms([])
    setFormId(0)
    setStoreWarrantyDeviceId(Number.isSafeInteger(warrantyId) && warrantyId > 0 ? warrantyId : 0)
    fetch('/api/admin/forms', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(body.error || 'فرم‌ها خوانده نشدند')
        setCanBuild(body.canBuild === true)
        const available: FormDefinition[] = body.forms || []
        const eligible = available.filter((item) => !item.settings?.payment.enabled && (!warrantyId || isDeviceReceiptForm(item.slug)))
        setForms(eligible)
        if (id) {
          const found = eligible.find((item) => item.id === id)
          if (!found) setError('این فرم پیدا نشد یا به شما سپرده نشده است')
          else if (found.settings?.payment.enabled) setError('فرم پرداختی را مشتری خودش در سایت ارسال و پرداخت می‌کند')
          else setFormId(id)
        } else {
          const preferred = eligible.find(item => item.slug === DEVICE_INTAKE_TEMPLATE)
          if (preferred?.id) setFormId(preferred.id)
          else if (eligible.length === 1) setFormId(eligible[0].id!)
          else if (warrantyId && !eligible.length) setError('فرم تعمیر غیرپرداختی برای پیوند دستگاه ضمانت در دسترس نیست')
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'فرم‌ها خوانده نشدند')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [attempt])
  useEffect(() => {
    if (!saved) return
    savedPanel.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [saved])
  const form = forms.find((item) => item.id === formId)
  const hasDeviceIntake = forms.some(item => item.slug === DEVICE_INTAKE_TEMPLATE)
  const deviceIntake = form?.slug === DEVICE_INTAKE_TEMPLATE

  return <div className="sa" dir="rtl">
    <header className="sa-head"><h1>ثبت حضوری{form ? ` — ${form.title}` : ''}</h1>{form && <div className="sa-head-actions"><Link className="btn btn-ghost" href={`/admin/forms?form=${form.id}&tab=inbox`}>میز کار این فرم</Link></div>}</header>
    {loading && <p className="sa-hint" role="status" aria-busy="true">در حال دریافت فرم‌ها…</p>}
    {error && <div className="sa-notice is-error" role="alert"><p>{error}</p><button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt((value) => value + 1)}>تلاش دوباره</button></div>}
    {!loading && !saved && (forms.length > 0 || canBuild) && <section className={`sa-card ${styles.picker}`} aria-labelledby="counter-form-heading">
      <div className={styles.pickerHeader}>
        <div><h2 id="counter-form-heading">فرم پذیرش</h2>
          {!forms.length && <p className="sa-hint">فرم پذیرش حضوری در دسترس نیست.</p>}
        </div>
        {canBuild && !hasDeviceIntake && <Link className="btn btn-ghost" href={`/admin/forms?template=${DEVICE_INTAKE_TEMPLATE}`}>آماده‌سازی فرم پذیرش دستگاه</Link>}
      </div>
      {forms.length > 0 && <div className={styles.field}>
        <label htmlFor="counter-form">انتخاب فرم</label>
        <select id="counter-form" className="input" value={formId} onChange={(event) => { setFormId(Number(event.target.value)); setError(''); setRound((value) => value + 1) }}>
          <option value={0}>فرم را انتخاب کنید</option>
          {forms.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </div>}
    </section>}
    {!loading && !error && !forms.length && !canBuild && <p className="sa-hint">مدیر فرم‌ها می‌تواند دسترسی پذیرش حضوری را به شما بدهد.</p>}
    {saved && <section ref={savedPanel} className="sa-card ct-saved cd-done" role="status" tabIndex={-1}>
      <span className="cd-done-mark" aria-hidden="true"><DoneMark size={28} /></span>
      <div className="cd-done-text"><h2>پذیرش شمارهٔ <bdi className="cd-num">{saved.id.toLocaleString('fa-IR', { useGrouping: false })}</bdi> ثبت شد</h2>
        {saved.pickupCode ? <p>کد تحویل مشتری <b dir="ltr" className="cd-pickup-code"><span className="cd-sr">{saved.pickupCode}</span>{saved.pickupCode.split('').map((digit, index) => <i key={index} aria-hidden="true">{digit}</i>)}</b></p> : <p>در میز کار این فرم قرار گرفت.</p>}
        {saved.pickupCode && <p className="sa-hint">کد روی رسید چاپ می‌شود و هنگام تحویل بررسی می‌شود.</p>}
        {saved.smsQueued && <p className={styles.sms}>پیامک پذیرش برای مشتری در صف ارسال است.</p>}
        {deviceIntake && saved.smsQueued === false && <p className={styles.sms}>ارسال پیامک پذیرش ثبت نشد. رسید چاپی را به مشتری بدهید.{canBuild && <Link className="sa-link" href="/admin/sms">تنظیمات پیامک</Link>}</p>}
      </div>
      <div className="cd-done-actions">
        {form?.settings?.receipt.enabled && saved.receiptToken && <>
          <a className="btn btn-primary" href={`/admin/forms/receipt/${saved.id}?copy=customer`} target="_blank" rel="noopener">چاپ رسید مشتری</a>
          <a className="btn btn-ghost" href={`/admin/forms/receipt/${saved.id}?copy=shop`} target="_blank" rel="noopener">چاپ رسید مغازه</a>
        </>}
        <button type="button" className="btn btn-ghost" onClick={() => { setSaved(null); setRound((value) => value + 1) }}>مشتری بعدی</button>
      </div>
    </section>}
    {form && !saved && <div className={deviceIntake ? styles.intake : undefined}><PublicForm key={round} form={{ ...form, description: deviceIntake ? form.description : 'اطلاعات مشتری و دستگاه را وارد کنید. قفل گوشی رمزنگاری می‌شود و یک هفته پس از پایان کار پاک می‌شود.', settings: form.settings && { ...form.settings, saveDraft: false } }} counter={{ formId: form.id!, ...(storeWarrantyDeviceId ? { storeWarrantyDeviceId } : {}), onSaved: setSaved }} /></div>}
  </div>
}
