'use client'
import '@/app/formbuilder.css'
import '@/app/forms-pro.css'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import DeviceLockInput from '@/components/forms/DeviceLockInput'
import { useFormPreview } from '@/components/forms/PreviewScope'
import { checkoutDestination, checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'

import { useHumanCheck } from '@/components/HumanCheck'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import CheckoutError from '@/components/CheckoutError'
import { fetchCheckoutGateways, startCheckout } from '@/modules/checkout/ui/client'
import { JalaliDatePicker, Repeater, SignaturePad, SlotPicker } from '@/components/site/FormFieldsPro'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { DEFAULT_STYLE, checkSubmission, visibleFields, type Answer, type FormDefinition, type FormField, type FormState } from '@/modules/forms/domain/forms'
import { formValidationText } from '@/modules/forms/domain/validation-copy'
import { publicFormPages } from '@/modules/forms/domain/public-pages'
import { useFormDraft, useFormQuote, type Bill } from './form-request'

type Pay = Bill & { submissionId: number; label: string }
const toman = (n: number) => Math.round(n).toLocaleString('fa-IR')

/** The bill as the server priced it: one line per cost, and the total. */
function BillBox({ bill, note, title }: { bill: Bill | null; note: string; title: string }) {
  return <div className="pf-bill pf-full" role="status" aria-live="polite">
    <span className="pf-bill-title">{title}</span>
    {bill && bill.total > 0 ? <>
      {bill.lines.length > 1 && <ul>{bill.lines.map((line) => <li key={line.id}><span>{line.label}{line.detail && <small> · {line.detail}</small>}</span><b className="num">{toman(line.amount)}</b></li>)}</ul>}
      {bill.lines.length === 1 && bill.lines[0].detail && <small dir="auto">{bill.lines[0].detail}</small>}
      <strong><b className="num">{toman(bill.total)}</b> تومان</strong>
    </> : <span className="pf-bill-empty">{note || 'با تکمیل فیلدهای مبلغ، هزینه همین‌جا محاسبه می‌شود.'}</span>}
  </div>
}

type Uploaded = { id: string; name: string; size: number }
const MB = 1024 * 1024
const kb = (size: number) => (size >= MB ? `${(size / MB).toLocaleString('fa-IR', { maximumFractionDigits: 1 })} مگابایت` : `${Math.max(1, Math.round(size / 1024)).toLocaleString('fa-IR')} کیلوبایت`)
const CLOSED: Record<Exclude<FormState, 'open'>, string> = { soon: 'این فرم هنوز باز نشده است.', closed: 'مهلت این فرم تمام شده است.', full: 'ظرفیت این فرم تکمیل شده است.' }
const NO_STEPS: NonNullable<FormDefinition['settings']>['steps'] = []

/**
 * A published form: steps with progress, fields that appear by condition, per-field errors,
 * file attachments and the anti-spam honeypot. Answers are checked here with the same rules the server applies.
 */
/**
 * `counter`: staff fill the form for a customer in the shop (forms/server/counter): it is sent to the desk's own
 * route, without the human check, and the caller is handed the new answer (its receipt and pickup code).
 */
export default function PublicForm(props: Parameters<typeof ActivePublicForm>[0]) {
  const enabled = useModuleEnabled('forms')
  const preview = useFormPreview() || !!props.preview
  return enabled ? <ActivePublicForm key={props.form.slug} {...props} preview={preview} /> : null
}

type FieldPresentation = { width?: FormField['width']; className: string }
type PublicFormProps = { fieldStyles?: Readonly<Record<string, FieldPresentation>>; surface?: CheckoutSurface; form: FormDefinition; state?: FormState; preview?: boolean; headingLevel?: 1 | 2; translatedCopy?: Record<string, string>; translationLocale?: TranslationLocale; counter?: { formId: number; storeWarrantyDeviceId?: number; onSaved: (saved: { id: number; pickupCode: string; receiptToken: string; smsQueued?: boolean }) => void } }

function formAppearance(settings: FormDefinition['settings']) {
  const style = settings?.style || DEFAULT_STYLE
  const look = `pf-theme-${style.theme} pf-r-${style.radius} pf-d-${style.density} pf-w-${style.width} pf-p-${style.progress}`
  const vars = (style.accent ? { '--pf-accent': style.accent } : undefined) as CSSProperties | undefined

  return { look, vars, conversational: style.layout === 'conversational' }
}

function useFormSession({ form, state = 'open', preview = false, counter, translatedCopy, translationLocale }: PublicFormProps) {
  const { locale } = useI18n()
  const human = useHumanCheck('form', locale)
  const uid = useId()
  const settings = form.settings
  const steps = settings?.steps ?? NO_STEPS
  const [uploads, setUploads] = useState<Record<string, Uploaded[]>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState('')
  const [message, setMessage] = useState('')
  const [loginPath, setLoginPath] = useState('')
  const [sent, setSent] = useState(false)
  const [pay, setPay] = useState<Pay | null>(null)
  const root = useRef<HTMLFormElement>(null)
  const { look, vars, conversational } = formAppearance(settings)
  const paid = !!settings?.payment?.enabled
  const { answers, setAnswers, restored, restart, dropDraft } = useFormDraft(form.slug, form.fields, !!settings?.saveDraft && !preview, sent)
  const quote = useFormQuote(form.slug, form.fields, answers, paid && state === 'open' && !preview && !sent && !pay)
  const shown = useMemo(() => visibleFields(form.fields, answers), [form.fields, answers])
  // Pages of the form: its steps — or, in the conversational layout, one question at a time (a heading or a note stays with the question after it).
  const pages = useMemo(() => publicFormPages(shown, steps, conversational), [conversational, shown, steps])
  const at = Math.min(step, pages.length - 1)
  const current = pages[at] || []
  const last = at >= pages.length - 1
  const [quiz, setQuiz] = useState<{ score: number; max: number; passed: boolean | null } | null>(null)
  // In the conversational layout the question that appears takes the cursor.
  useEffect(() => {
    if (conversational && at > 0) root.current?.querySelector<HTMLElement>('.pf-grid :is(input:not([type=hidden]),textarea,select,button)')?.focus()
  }, [conversational, at])

  function set(id: string, value: Answer) {
    setAnswers((a) => ({ ...a, [id]: value }))
    setErrors((e) => { if (!e[id]) return e; const { [id]: _drop, ...rest } = e; return rest })
  }

  function validate(fields: FormField[]) {
    const { errors: found } = checkSubmission(form.fields, answers, formValidationText(translatedCopy, translationLocale))
    const mine = Object.fromEntries(fields.filter((f) => found[f.id]).map((f) => [f.id, found[f.id]]))
    setErrors(mine)
    const first = fields.find((f) => mine[f.id])
    if (first) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-field="${first.id}"] :is(input,textarea,select,button)`)?.focus())
    return first
  }

  async function upload(f: FormField, file: File | undefined) {
    if (!file || preview) return
    setUploading(f.id); setErrors((e) => ({ ...e, [f.id]: '' }))
    const body = new FormData(); body.append('file', file, file.name)
    const response = await fetch(`/api/forms/${form.slug}/upload`, { method: 'POST', body }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setUploading('')
    if (!response?.ok) { setErrors((e) => ({ ...e, [f.id]: data?.error || 'بارگذاری فایل انجام نشد' })); return }
    setUploads((u) => ({ ...u, [f.id]: [...(u[f.id] || []), data] }))
    set(f.id, [...((answers[f.id] as string[]) || []), data.id])
  }
  function removeFile(f: FormField, id: string) {
    setUploads((u) => ({ ...u, [f.id]: (u[f.id] || []).filter((x) => x.id !== id) }))
    set(f.id, ((answers[f.id] as string[]) || []).filter((x) => x !== id))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!last) {
      if (!validate(current)) {
        setStep(at + 1)
        if (!conversational) root.current?.scrollIntoView({
          block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
      }
      return
    }
    if (preview) { setMessage('پیش‌نمایش: در این نما فرم ارسال نمی‌شود.'); return }
    const bad = validate(shown)
    if (bad) {
      // The problem may sit on an earlier step: go there.
      setStep(Math.max(0, pages.findIndex((page) => page.includes(bad))))
      return
    }
    if (busy || (!counter && !human.ready)) return
    setBusy(true); setMessage(''); setLoginPath('')
    const honeypot = new FormData(event.currentTarget).get('website')
    try {
      const res = counter
        ? await fetch('/api/admin/forms/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ formId: counter.formId, values: answers, ...(counter.storeWarrantyDeviceId ? { storeWarrantyDeviceId: counter.storeWarrantyDeviceId } : {}) }) })
        : await fetch(`/api/forms/${form.slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: answers, website: honeypot, humanCheck: human.token, locale: translationLocale }) })
      const result = await res.json()
      if (!res.ok) { if (res.status === 401) setLoginPath(window.location.pathname); throw new Error(result.error) }
      if (counter) { counter.onSaved(result); return }
      setMessage(result.message); setSent(true); dropDraft()
      if (result.quiz) setQuiz(result.quiz)
      if (result.pay) { setPay({ submissionId: result.pay.submissionId, lines: result.pay.lines || [], total: result.pay.amount, label: result.pay.label || '' }); return }
      if (result.redirect && !result.quiz) window.location.assign(result.redirect)
    } catch (e) { setMessage(e instanceof Error ? e.message : 'ارسال ناموفق؛ دوباره تلاش کنید') } finally { setBusy(false); human.reset() }
  }

  const fieldUpdates: FieldUpdates = {
    set, upload, removeFile,
    clearUpload: id => { setUploads(current => ({ ...current, [id]: [] })); set(id, []) },
  }

  function restartForm() {
    restart()
    setStep(0)
    setErrors({})
    setUploads({})
  }
  return {
    look, vars, conversational, settings, pay, sent, message, quiz, root, submit, restored, restartForm,
    at, step, pages, steps, current, uid, errors, answers, locale, quote, fieldUpdates, uploads, uploading,
    loginPath, human, setStep, last, busy, paid,
  }
}

function ActivePublicForm(props: PublicFormProps) {
  const { form, state = 'open', headingLevel = 2, surface = 'public' } = props
  const session = useFormSession(props)
  const { look, vars, settings, pay, sent, message, quiz } = session
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  const head = <><Heading>{form.title}</Heading>{form.description && <p className="muted">{form.description}</p>}</>
  if (state !== 'open') return <section className={`public-form card pf ${look}`} style={vars}>{head}<p className="pf-closed" role="status">{settings?.closedMessage || CLOSED[state]}</p></section>
  if (pay) return <FormPayment pay={pay} surface={surface} look={look} vars={vars} head={head} />
  if (sent) return <FormReceipt look={look} vars={vars} head={head} message={message} quiz={quiz} />

  return <OpenForm props={props} session={session} head={head} />
}

function OpenForm({ props, session, head }: { props: PublicFormProps; session: ReturnType<typeof useFormSession>; head: React.ReactNode }) {
  const { form, preview = false, counter, translatedCopy } = props
  const {
    root, submit, look, vars, conversational, restored, restartForm, at, step, pages, steps, current, uid,
    errors, answers, locale, quote, fieldUpdates, uploads, uploading, message, loginPath, human, setStep,
    last, busy, settings, paid,
  } = session
  return <form ref={root} onSubmit={submit} className={`public-form card pf ${look}${conversational ? ' pf-conv' : ''}`} style={vars} translate="no" noValidate>
    {head}
    {restored && <p className="pf-draft" role="status">پیش‌نویس قبلی شما بازیابی شد. <button type="button" className="text-link" onClick={restartForm}>از نو شروع کن</button></p>}
    <FormProgress conversational={conversational} at={at} step={step} pageCount={pages.length} steps={steps} />
    <div className="form-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    <div className="pf-grid" data-step-parity={pages.length > 1 ? at % 2 : undefined} key={conversational ? at : 'all'}>
      {current.map((field) => <PublicFormField key={field.id} f={field} uid={uid} errors={errors} answers={answers}
        presentation={props.fieldStyles?.[field.id]}
        slug={form.slug} preview={preview} locale={locale} translatedCopy={translatedCopy} bill={quote?.bill ?? null}
        note={quote?.note || ''} updates={fieldUpdates} conversational={conversational} uploads={uploads} uploading={uploading} />)}
    </div>
    <FormMessage preview={preview} message={message} loginPath={loginPath} />
    {!preview && !counter && <div className="pf-full">{human.widget}</div>}
    <FormActions canGoBack={pages.length > 1 && at > 0} onBack={() => setStep(at - 1)}
      last={last} conversational={conversational} busy={busy} uploading={uploading}
      requiresChallenge={!preview && !counter && last && !human.ready}
      submitLabel={settings?.submitLabel} paid={paid} locale={locale} />
  </form>
}

function FormMessage({ preview, message, loginPath }: { preview: boolean; message: string; loginPath: string }) {
  if (!message) return null
  return <p role={preview ? 'status' : 'alert'} className={preview ? 'muted' : 'error-text'}>{message} {loginPath && <Link href={`/login?next=${encodeURIComponent(loginPath)}`} className="text-link">ورود به حساب</Link>}</p>
}

type FieldUpdates = {
  set: (id: string, value: Answer) => void
  upload: (field: FormField, file: File | undefined) => Promise<void>
  removeFile: (field: FormField, id: string) => void
  clearUpload: (id: string) => void
}

function PublicFormField({
  f, uid, errors, answers, slug, preview, locale, translatedCopy, bill, note, updates,
  conversational, uploads, uploading, presentation,
}: {
  presentation?: FieldPresentation
  f: FormField; uid: string; errors: Record<string, string>; answers: Record<string, Answer>;
  slug: string; preview: boolean; locale: string; translatedCopy?: Record<string, string>;
  bill: Parameters<typeof BillBox>[0]['bill']; note: string; updates: FieldUpdates; conversational: boolean;
  uploads: Record<string, Uploaded[]>; uploading: string;
}) {
  const { set } = updates
  const id = `${uid}-${f.id}`
  const error = errors[f.id]
  const describedBy = [f.help ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ') || undefined
  const common = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, 'aria-required': f.required || undefined }
  const value = answers[f.id]
  if (f.type === 'heading') return <h3 key={f.id} className="pf-heading pf-full">{f.label}</h3>
  if (f.type === 'paragraph') return <p key={f.id} className="pf-paragraph pf-full">{f.help}</p>
  if (f.type === 'hidden') return null
  if (f.type === 'price') return <div key={f.id} className="pf-cost pf-full"><span>{f.label}{f.help && <small>{f.help}</small>}</span><b className="num">{toman(f.amount || 0)} <small>تومان</small></b></div>
  if (f.type === 'total') return <BillBox key={f.id} bill={bill} note={preview ? 'در پیش‌نمایش محاسبه نمی‌شود؛ پس از انتشار با نرخ روز حساب می‌شود.' : note} title={f.label} />
  const Control = FIELD_CONTROLS[f.type] ?? TextControl
  return <FieldFrame f={f} id={id} error={error} conversational={conversational} presentation={presentation}>
    <Control f={f} value={value} common={common} set={set} slug={slug} preview={preview} locale={locale}
      translatedCopy={translatedCopy} uploads={uploads} uploading={uploading} updates={updates} />
  </FieldFrame>
}

function FieldFrame({ f, id, error, conversational, children, presentation }: {
  presentation?: FieldPresentation
  f: FormField; id: string; error?: string; conversational: boolean; children: React.ReactNode;
}) {
  const boxed = f.type === 'checkbox'
  const width = presentation?.width ?? f.width
  const column = conversational || !width || width === 'full' ? 'pf-full' : `pf-col pf-col-${width}`
  return <div key={f.id} data-field={f.id} className={`studio-field pf-field ${column} ${error ? 'has-error' : ''} ${presentation?.className || ''}`}>
    {!boxed && <span id={`${id}-l`} className="pf-label">{['radio', 'checkboxes', 'rating', 'fxamount', 'slot', 'repeater', 'signature'].includes(f.type) ? f.label : <label htmlFor={id}>{f.label}</label>}{f.required ? <b aria-hidden="true"> *</b> : null}</span>}
    {children}
    {f.help && <small id={`${id}-h`} className="pf-help">{f.help}</small>}
    {error && <small id={`${id}-e`} className="error-text" role="alert">{error}</small>}
  </div>
}

type FieldControlProps = {
  f: FormField
  value: Answer | undefined
  common: React.AriaAttributes & { id: string }
  set: FieldUpdates['set']
  slug: string
  preview: boolean
  locale: string
  translatedCopy?: Record<string, string>
  uploads: Record<string, Uploaded[]>
  uploading: string
  updates: FieldUpdates
}
const FIELD_CONTROLS: Partial<Record<FormField['type'], (props: FieldControlProps) => React.ReactNode>> = {
  textarea: TextareaControl,
  select: ChoiceControl,
  radio: ChoiceControl,
  checkboxes: ChoiceControl,
  checkbox: ChoiceControl,
  rating: ChoiceControl,
  jdate: DateControl,
  slot: SlotControl,
  repeater: RepeaterControl,
  devicelock: DeviceLockControl,
  signature: SignatureControl,
  file: FileControl,
  slider: SliderControl,
  fxamount: CurrencyAmountControl,
}

function TextareaControl({ f, value, common, set }: FieldControlProps) {
  return <textarea className="input" {...common} rows={4} maxLength={5000} placeholder={f.placeholder} value={(value as string) || ''} onChange={(e) => set(f.id, e.target.value)} />
}

function DateControl({ f, value, common, set }: FieldControlProps) {
  const { id, 'aria-invalid': error, 'aria-describedby': describedBy } = common
  return <JalaliDatePicker id={id} value={(value as string) || ''} onChange={(next) => set(f.id, next)} invalid={!!error} describedBy={describedBy} />
}

function SlotControl({ f, value, slug, preview, set }: FieldControlProps) {
  return <SlotPicker slug={slug} field={f} value={(value as string) || ''} onChange={(next) => set(f.id, next)} preview={preview} />
}

function RepeaterControl({ f, value, set }: FieldControlProps) {
  return <Repeater field={f} value={(value as string[]) || []} onChange={(rows) => set(f.id, rows)} />
}

function DeviceLockControl({ f, value, common, set }: FieldControlProps) {
  const { id, 'aria-invalid': error } = common
  return <DeviceLockInput id={id} value={(value as string) || ''} onChange={(next) => set(f.id, next)} invalid={!!error} />
}

function SignatureControl({ f, value, uploading, updates }: FieldControlProps) {
  const { upload, clearUpload } = updates
  return <SignaturePad signed={((value as string[]) || []).length > 0} busy={uploading === f.id} onSave={(file) => void upload(f, file)} onClear={() => clearUpload(f.id)} />
}

function FileControl({ f, common, uploads, uploading, updates }: FieldControlProps) {
  const { upload, removeFile } = updates
  const files = uploads[f.id] || []
  const cap = Math.min(f.max || 1, 5)
  return <div className="pf-files">
    {files.map((file) => <div key={file.id} className="pf-file"><span>{file.name} <small>{kb(file.size)}</small></span><button type="button" className="btn btn-ghost" onClick={() => removeFile(f, file.id)} aria-label={`حذف ${file.name}`}>حذف</button></div>)}
    {files.length < cap && <label className="btn btn-ghost pf-pick">{uploading === f.id ? 'در حال بارگذاری…' : 'انتخاب فایل'}<input {...common} type="file" hidden accept="application/pdf,image/png,image/jpeg,image/webp" disabled={uploading === f.id} onChange={(e) => { void upload(f, e.target.files?.[0]); e.target.value = '' }} /></label>}
  </div>
}

function SliderControl({ f, common, value, set }: FieldControlProps) {
  const low = f.min ?? 0, high = f.max ?? 100
  return <div className="pf-slider"><input {...common} type="range" min={low} max={high} value={value === undefined || value === '' ? low : Number(value)} onChange={(e) => set(f.id, e.target.value)} /><output className="num">{value === undefined || value === '' ? '—' : Number(value).toLocaleString('fa-IR')}</output></div>
}

function CurrencyAmountControl({ f, common, value, set }: FieldControlProps) {
  const codes = f.currencies?.length ? f.currencies : ['USD']
  const text = String(value || '')
  const at = text.lastIndexOf(' ')
  const amount = at >= 0 ? text.slice(0, at) : ''
  const code = at >= 0 && codes.includes(text.slice(at + 1)) ? text.slice(at + 1) : codes[0]
  const compose = (nextAmount: string, nextCode: string) => set(f.id, nextAmount.trim() ? `${nextAmount.trim()} ${nextCode}` : '')
  return <div className="pf-fx">
    <input className="input num" {...common} inputMode="decimal" dir="ltr" autoComplete="off" maxLength={12} placeholder={f.placeholder || '49.99'} value={amount} onChange={(e) => compose(e.target.value, code)} />
    {codes.length > 1 ? <select className="input" aria-label="واحد پول" value={code} onChange={(e) => compose(amount, e.target.value)}>{codes.map((item) => <option key={item}>{item}</option>)}</select> : <b>{code}</b>}
  </div>
}

function TextControl({ f, common, value, set }: FieldControlProps) {
  const type = f.type === 'secret' ? 'password' : ['number', 'mobile', 'national'].includes(f.type) ? 'text' : f.type
  return <input className="input" {...common} type={type} inputMode={f.type === 'number' ? 'decimal' : f.type === 'tel' || f.type === 'mobile' ? 'tel' : f.type === 'national' ? 'numeric' : undefined} autoComplete={f.type === 'secret' ? 'new-password' : undefined} dir={['email', 'tel', 'url', 'number', 'mobile', 'national', 'secret', 'time'].includes(f.type) ? 'ltr' : undefined} maxLength={500} placeholder={f.placeholder} value={(value as string) || ''} onChange={(e) => set(f.id, e.target.value)} />
}

function FormProgress({ conversational, at, step, pageCount, steps }: {
  conversational: boolean; at: number; step: number; pageCount: number; steps: typeof NO_STEPS;
}) {
  return <>
    {conversational && pageCount > 1 && <div className="pf-conv-progress" role="progressbar" aria-valuemin={1} aria-valuemax={pageCount} aria-valuenow={at + 1} aria-label="پیشرفت"><i style={{ width: `${((at + 1) / pageCount) * 100}%` }} /><span className="num">{(at + 1).toLocaleString('fa-IR')} / {pageCount.toLocaleString('fa-IR')}</span></div>}
    {!conversational && steps.length > 1 && <nav className="pf-steps" aria-label="مراحل فرم"><ol>{steps.map((s, i) => <li key={s.id} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}><span>{(i + 1).toLocaleString('fa-IR')}</span>{s.title}</li>)}</ol><div className="pf-bar" aria-hidden="true"><i style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div></nav>}
    {!conversational && steps.length > 0 && steps[step]?.description && <p className="muted pf-step-note">{steps[step].description}</p>}
  </>
}

function FormReceipt({ look, vars, head, message, quiz }: {
  look: string; vars?: CSSProperties; head: React.ReactNode; message: string;
  quiz: { score: number; max: number; passed: boolean | null } | null;
}) {
  return <section className={`public-form card pf ${look}`} style={vars}>{head}<div className="form-success" role="status">✓ {message}</div>
    {quiz && <div className={`pf-quiz${quiz.passed === true ? ' is-pass' : quiz.passed === false ? ' is-fail' : ''}`} role="status"><span>امتیاز شما</span><strong className="num">{quiz.score.toLocaleString('fa-IR')}<small> از {quiz.max.toLocaleString('fa-IR')}</small></strong>{quiz.passed !== null && <b>{quiz.passed ? 'قبول شدید' : 'به حد قبولی نرسید'}</b>}<i aria-hidden="true"><em style={{ width: `${quiz.max > 0 ? Math.max(0, Math.min(100, (quiz.score / quiz.max) * 100)) : 0}%` }} /></i></div>}
  </section>
}

function ChoiceControl({ f, value, common, locale, translatedCopy, set }: {
  f: FormField; value: Answer | undefined; common: React.AriaAttributes & { id: string };
  locale: string; translatedCopy?: Record<string, string>; set: FieldUpdates['set'];
}) {
  const { id } = common
  const optionText = (option: string, index: number) => translatedCopy?.[`field.${f.id}.option.${index}`] ?? option
  const priceOf = (option: string) => { const price = f.prices?.[f.options.indexOf(option)] || 0; return price > 0 ? <small className="pf-opt-price num">+{toman(price)} تومان</small> : null }
  switch (f.type) {
    case 'select': return <select className="input" {...common} value={(value as string) || ''} onChange={(e) => set(f.id, e.target.value)}><option value="">{locale === 'fa' ? 'انتخاب کنید' : 'Select an option'}</option>{f.options.map((o, index) => { const price = f.prices?.[index] || 0; const label = optionText(o, index); return <option key={o} value={o}>{price > 0 ? `${label} (+${toman(price)} تومان)` : label}</option> })}</select>
    case 'radio': return <div className="pf-choices" role="radiogroup" aria-labelledby={`${id}-l`}>{f.options.map((o, index) => <label key={o} className="pf-choice"><input type="radio" name={id} checked={value === o} onChange={() => set(f.id, o)} />{optionText(o, index)}{priceOf(o)}</label>)}</div>
    case 'checkboxes': return <div className="pf-choices" role="group" aria-labelledby={`${id}-l`}>{f.options.map((o, index) => { const list = (value as string[]) || []; return <label key={o} className="pf-choice"><input type="checkbox" checked={list.includes(o)} onChange={(e) => set(f.id, e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />{optionText(o, index)}{priceOf(o)}</label> })}</div>
    case 'checkbox': return <label className="pf-choice"><input type="checkbox" {...common} checked={value === true} onChange={(e) => set(f.id, e.target.checked)} />{f.placeholder || f.label}</label>
    case 'rating': {
      const top = Math.min(f.max || 5, 10)
      return <div className="pf-rating" role="radiogroup" aria-labelledby={`${id}-l`}>{Array.from({ length: top }, (_, i) => i + 1).map((n) => <button key={n} type="button" role="radio" aria-checked={Number(value) === n} aria-label={`${n.toLocaleString('fa-IR')} از ${top.toLocaleString('fa-IR')}`} className={`rv-step${Number(value) === n ? ' is-on' : Number(value) > n ? ' is-under' : ''}`} onClick={() => set(f.id, String(Number(value) === n ? 0 : n))}>{n.toLocaleString('fa-IR')}</button>)}</div>
    }
    default: return null
  }
}

function FormPayment({ pay, surface, look, vars, head }: {
  pay: Pay; surface: CheckoutSurface; look: string; vars?: CSSProperties; head: React.ReactNode;
}) {
  const [payBusy, setPayBusy] = useState(false)
  const [payError, setPayError] = useState<{ code: string; message: string; needed: number; currency?: string } | null>(null)

  async function payNow() {
    setPayBusy(true); setPayError(null)
    try {
      const gateways = await fetchCheckoutGateways('IRT')
      const gateway = gateways.find((row) => row.isDefault) || gateways[0]
      const result = await startCheckout({ surface: surface === 'dashboard' ? 'dashboard' : undefined, formSubmissionId: pay.submissionId, gatewayRef: gateway?.ref })
      if (result.ok) {
        if (surface === 'dashboard') { const destination = checkoutDestination(result, surface); if (destination) window.location.assign(destination) }
        else if (result.paid || result.invoiceUrl) window.location.assign(`/payment/result?invoice=${result.invoiceNumber}`)
        else if (result.paymentUrl) window.location.href = result.paymentUrl
        return
      }
      setPayError({ code: result.code, message: result.message, needed: result.needed, currency: result.currency })
    } catch { setPayError({ code: 'NETWORK_ERROR', message: 'ارتباط برقرار نشد؛ از «درخواست‌های من» دوباره پرداخت کنید.', needed: 0 }) } finally { setPayBusy(false) }
  }

  return <section className={`public-form card pf ${look}`} style={vars}>{head}
    <div className="pf-pay">
      <p className="pf-pay-note">اطلاعات شما ثبت شد. برای این‌که کارشناس کار را شروع کند، پرداخت را انجام دهید.</p>
      <BillBox bill={pay} note="" title="مبلغ قابل پرداخت" />
      <button type="button" className="btn btn-primary pf-pay-btn" disabled={payBusy} onClick={() => void payNow()}>{payBusy ? 'در حال انتقال…' : pay.label || 'پرداخت'}</button>
      {payError && <CheckoutError code={payError.code} message={payError.message} needed={payError.needed} currency={payError.currency || 'IRT'} />}
      <small className="pf-help">مبلغ نهایی هنگام پرداخت با نرخ همان لحظه حساب می‌شود. این درخواست در <Link href="/dashboard/requests" className="text-link">درخواست‌های من</Link> می‌ماند و از همان‌جا هم قابل پرداخت است.</small>
    </div>
  </section>
}

function submitText(last: boolean, conversational: boolean, submitLabel: string | undefined, paid: boolean, locale: string) {
  if (!last) return conversational ? 'ادامه' : 'مرحلهٔ بعد'
  if (submitLabel) return submitLabel
  if (paid) return 'تأیید و رفتن به پرداخت'
  return locale === 'fa' ? 'ارسال فرم' : 'Send message'
}

function FormActions({
  canGoBack, onBack, last, conversational, busy, uploading, requiresChallenge, submitLabel, paid, locale,
}: {
  canGoBack: boolean; onBack: () => void; last: boolean; conversational: boolean; busy: boolean;
  uploading: string; requiresChallenge: boolean; submitLabel?: string; paid: boolean; locale: string;
}) {
  return (
    <div className="pf-actions">
      {canGoBack && <button type="button" className="btn btn-ghost" onClick={onBack}>{conversational ? 'قبلی' : 'مرحلهٔ قبل'}</button>}
      <button type="submit" disabled={busy || !!uploading || requiresChallenge} className="btn btn-primary">{busy ? '…' : submitText(last, conversational, submitLabel, paid, locale)} <span aria-hidden="true">{last ? '↗' : '←'}</span></button>
    </div>
  )
}
