'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { formatMoney, minorToDecimal, toMinor } from '@/shared/money'
import s from './expert-operations.module.css'
import styles from './OrderAlternatives.module.css'

type AlternativeStatus = 'OFFERED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED'
type Settlement = 'NONE' | 'PAYMENT_REQUIRED' | 'PAID' | 'WALLET_CREDIT' | 'CLOSED'
type AlternativeOption = {
  id: number
  version: number
  title: string
  description: string
  total: string
  difference: string
  currency: string
  status: AlternativeStatus
  canAccept?: boolean
  settlement: Settlement | null
  invoiceUrl: string | null
  expiresAt: string
  decidedAt: string | null
}

export type OrderAlternativesSnapshot = {
  eligible: boolean
  originalAmount: string
  originalTitle: string
  options: AlternativeOption[]
}

type Mutate = (body: Record<string, unknown>, notice: string) => Promise<boolean>
type Role = 'admin' | 'customer'
const statusLabel: Record<AlternativeStatus, string> = {
  OFFERED: 'منتظر انتخاب مشتری',
  ACCEPTED: 'انتخاب مشتری',
  REJECTED: 'رد شده',
  CANCELLED: 'لغو شده',
  EXPIRED: 'مهلت گذشته',
}
const settlementLabel: Record<Settlement, string> = {
  NONE: 'بدون اختلاف قیمت',
  PAYMENT_REQUIRED: 'در انتظار پرداخت اختلاف قیمت',
  PAID: 'اختلاف قیمت پرداخت شد',
  WALLET_CREDIT: 'اختلاف قیمت به کیف پول برگشت',
  CLOSED: 'فاکتور اختلاف قیمت بسته شد',
}
const dateFormat = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))
const money = (value: bigint, currency: string) => formatMoney(value, currency, 'fa-IR')

function differenceLabel(difference: bigint, currency: string) {
  if (difference === 0n) return 'بدون اختلاف قیمت'
  if (difference > 0n) return `پرداخت تکمیلی ${money(difference, currency)}`
  return `بازگشت ${money(-difference, currency)} به کیف پول`
}

function useOfferExpiry(expiresAt: string, offered: boolean) {
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    if (!offered) return
    const deadline = Date.parse(expiresAt)
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      const remaining = deadline - Date.now()
      timer = setTimeout(() => {
        if (deadline <= Date.now()) setExpired(true)
        else schedule()
      }, Math.min(Math.max(remaining, 1), 2_147_483_647))
    }
    schedule()
    return () => clearTimeout(timer)
  }, [expiresAt, offered])
  return expired || Date.parse(expiresAt) <= Date.now()
}

function defaultExpiryInput() {
  const date = new Date(Date.now() + 24 * 60 * 60_000)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function readTotal(input: string, currency: string) {
  try {
    const total = toMinor(input, currency)
    return total > 0n ? total : null
  } catch {
    return null
  }
}

function AlternativeOfferForm({ original, currency, busy, mutate }: { original: bigint; currency: string; busy: boolean; mutate: Mutate }) {
  const amountFeedbackId = useId()
  const request = useRef<{ fingerprint: string; key: string } | null>(null)
  const [expiresAt, setExpiresAt] = useState(defaultExpiryInput)
  const [amount, setAmount] = useState('')
  const [amountError, setAmountError] = useState(false)
  const total = readTotal(amount, currency)
  const unit = currency === 'IRT' || currency === 'TMN' ? 'تومان' : currency === 'IRR' ? 'ریال' : currency

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    if (total === null) {
      setAmountError(true)
      const input = form.elements.namedItem('total')
      if (input instanceof HTMLInputElement) input.focus()
      return
    }

    const offer = {
      title: String(fields.get('title')).trim(),
      description: String(fields.get('description')).trim(),
      total: minorToDecimal(total, currency),
      expiresAt: new Date(expiresAt).toISOString(),
    }
    const fingerprint = JSON.stringify(offer)
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() }
    if (await mutate({ action: 'offer-alternative', ...offer, requestKey: request.current.key }, 'پیشنهاد جایگزین برای مشتری ارسال شد.')) {
      request.current = null
      form.reset()
      setAmount('')
      setExpiresAt(defaultExpiryInput())
    }
  }

  return (
    <form className={styles.offer} onSubmit={event => void submit(event)}>
      <h4>پیشنهاد گزینهٔ جدید</h4>
      <div className={s.twoCol}>
        <label>
          <span>عنوان جایگزین</span>
          <input className="input" name="title" dir="auto" maxLength={120} required disabled={busy} />
        </label>
        <label>
          <span>مبلغ کل جایگزین به {unit}</span>
          <input
            className="input"
            name="total"
            inputMode="decimal"
            value={amount}
            maxLength={20}
            onChange={event => {
              setAmount(event.target.value)
              setAmountError(false)
            }}
            aria-invalid={amountError || undefined}
            aria-describedby={amountFeedbackId}
            required
            disabled={busy}
          />
          <small id={amountFeedbackId} className={amountError ? styles.error : styles.meta} role={amountError ? 'alert' : undefined}>
            {amountError ? 'مبلغ مثبت با اعشار معتبر برای این ارز وارد کنید.' : total === null ? 'مبلغ نهایی این گزینه را وارد کنید.' : differenceLabel(total - original, currency)}
          </small>
        </label>
      </div>
      <label className={s.field}>
        <span>تفاوت خدمت و شرایط تحویل</span>
        <textarea className="input" name="description" dir="auto" maxLength={1000} rows={2} required disabled={busy} />
      </label>
      <label className={s.field}>
        <span>مهلت انتخاب مشتری</span>
        <JalaliDateInput aria-label="مهلت انتخاب مشتری" withTime value={expiresAt} onChange={setExpiresAt} required disabled={busy} />
      </label>
      <div className={s.actions}><button type="submit" className="btn btn-primary" disabled={busy}>ارسال گزینهٔ جایگزین</button></div>
    </form>
  )
}

function BuyerChoice({ option, difference, busy, mutate }: { option: AlternativeOption; difference: bigint; busy: boolean; mutate: Mutate }) {
  const [confirming, setConfirming] = useState(false)
  const canAccept = option.canAccept !== false
  const confirmationOpen = canAccept && confirming
  const confirmId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  useEffect(() => {
    if (confirmationOpen) back.current?.focus()
    else if (restoreFocus.current) {
      restoreFocus.current = false
      trigger.current?.focus()
    }
  }, [confirmationOpen])

  function close() {
    restoreFocus.current = true
    setConfirming(false)
  }

  async function confirm(button: HTMLButtonElement) {
    if (!canAccept || Date.parse(option.expiresAt) <= Date.now()) return
    const article = button.closest('article')
    const notice = difference > 0n
      ? 'جایگزین انتخاب شد و فاکتور اختلاف قیمت آماده است.'
      : difference < 0n ? 'جایگزین انتخاب شد و اختلاف قیمت به کیف پول برگشت.' : 'جایگزین انتخاب شد.'
    if (await mutate({ action: 'accept-alternative', alternativeId: option.id, version: option.version }, notice)) {
      setConfirming(false)
      article?.focus()
    }
  }

  async function reject(button: HTMLButtonElement) {
    if (Date.parse(option.expiresAt) <= Date.now()) return
    const article = button.closest('article')
    if (await mutate({ action: 'reject-alternative', alternativeId: option.id, version: option.version }, 'این گزینه رد شد.')) article?.focus()
  }

  return (
    <>
      {!canAccept && <p className={styles.meta}>در حال حاضر امکان تأیید این گزینه وجود ندارد.</p>}
      <div className={s.actions} hidden={confirmationOpen}>
        {canAccept && <button ref={trigger} type="button" className="btn btn-primary" aria-expanded={confirmationOpen} aria-controls={confirmId} disabled={busy} onClick={() => setConfirming(true)}>انتخاب این گزینه</button>}
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={event => void reject(event.currentTarget)}>رد گزینه</button>
      </div>
      <div id={confirmId} className={styles.confirm} role="group" aria-labelledby={`${confirmId}-title`} hidden={!confirmationOpen} onKeyDown={event => { if (event.key === 'Escape' && !busy) close() }}>
        <h5 id={`${confirmId}-title`}>انتخاب نهایی «{option.title}»</h5>
        <p>با تأیید شما، کارشناس همین گزینه را انجام می‌دهد و پیشنهادهای دیگر بسته می‌شوند.</p>
        {difference > 0n && <p>تحویل پس از پرداخت {money(difference, option.currency)} از فاکتور جداگانه امکان‌پذیر است.</p>}
        {difference < 0n && <p>با تأیید این گزینه، {money(-difference, option.currency)} به کیف پول شما برمی‌گردد.</p>}
        <div className={s.actions}>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={event => void confirm(event.currentTarget)}>تأیید نهایی جایگزین</button>
          <button ref={back} type="button" className="btn btn-ghost" disabled={busy} onClick={close}>بازگشت به گزینه‌ها</button>
        </div>
      </div>
    </>
  )
}

function OptionCard({ option, role, busy, mutate }: { option: AlternativeOption; role: Role; busy: boolean; mutate: Mutate }) {
  const titleId = useId()
  const difference = toMinor(option.difference, option.currency)
  const accepted = option.status === 'ACCEPTED'
  const expired = useOfferExpiry(option.expiresAt, option.status === 'OFFERED')
  const status = option.status === 'OFFERED' && expired ? 'EXPIRED' : option.status
  const timestamp = option.decidedAt || option.expiresAt
  const canCancel = role === 'admin' && (status === 'OFFERED' || accepted && option.settlement === 'CLOSED')

  return (
    <article className={styles.option} data-selected={accepted} tabIndex={-1} aria-labelledby={titleId}>
      <header className={styles.optionHeader}>
        <h4 id={titleId}><bdi>{option.title}</bdi></h4>
        <span className="sa-tag">{statusLabel[status]}</span>
      </header>
      <p className={styles.description} dir="auto">{option.description}</p>
      <dl className={styles.amounts}>
        <div>
          <dt>مبلغ کل جایگزین</dt>
          <dd><bdi>{money(toMinor(option.total, option.currency), option.currency)}</bdi></dd>
        </div>
        <div>
          <dt>تغییر مبلغ</dt>
          <dd>{differenceLabel(difference, option.currency)}</dd>
        </div>
      </dl>
      <div className={styles.meta}>
        {option.decidedAt ? 'ثبت تصمیم در' : 'مهلت انتخاب تا'} <time dateTime={timestamp}>{formatDate(timestamp)}</time>
      </div>
      <SettlementInfo settlement={option.settlement} customerInvoice={role === 'customer' ? option.invoiceUrl : null} />
      {role === 'customer' && option.settlement === 'PAYMENT_REQUIRED' && <div className={s.actions}>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void mutate({
          action: 'pay-alternative', alternativeId: option.id, version: option.version,
        }, 'اختلاف قیمت از کیف پول پرداخت شد.')}>پرداخت اختلاف قیمت از کیف پول</button>
      </div>}
      {role === 'customer' && status === 'OFFERED' && <BuyerChoice option={option} difference={difference} busy={busy} mutate={mutate} />}
      {canCancel && (
        <div className={s.actions}>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void mutate({ action: 'cancel-alternative', alternativeId: option.id, version: option.version }, 'پیشنهاد جایگزین لغو شد.')}>
            {accepted ? 'لغو جایگزین و بازگشت به خدمت اصلی' : 'لغو این گزینه'}
          </button>
        </div>
      )}
    </article>
  )
}

function SettlementInfo({ settlement, customerInvoice }: { settlement: Settlement | null; customerInvoice: string | null }) {
  const needsPayment = settlement === 'PAYMENT_REQUIRED'
  return (
    <>
      {settlement && settlement !== 'NONE' && (
        <p className={styles.settlement} data-settlement={settlement}>{settlementLabel[settlement]}</p>
      )}
      {customerInvoice && (
        <div className={s.actions}>
          <a className="btn btn-ghost" href={customerInvoice}>{needsPayment ? 'جزئیات مبلغ و فاکتور' : 'مشاهدهٔ فاکتور اختلاف قیمت'}</a>
        </div>
      )}
    </>
  )
}

export default function OrderAlternatives({ data, currency, role, busy, mutate }: { data: OrderAlternativesSnapshot; currency: string; role: Role; busy: boolean; mutate: Mutate }) {
  const offerAllowed = role === 'admin' && data.eligible
  if (!offerAllowed && !data.options.length) return null

  const original = toMinor(data.originalAmount, currency)
  return (
    <section id="order-alternatives" className={`${s.section} ${styles.section}`} aria-labelledby="order-alternatives-title">
      <h3 id="order-alternatives-title">گزینه‌های جایگزین سفارش</h3>
      <div className={styles.original}>
        <div>
          <span>خدمت اصلی سفارش</span>
          <strong><bdi>{data.originalTitle}</bdi></strong>
        </div>
        <div>
          <span>مبلغ پرداخت‌شده</span>
          <strong><bdi>{money(original, currency)}</bdi></strong>
        </div>
      </div>
      {!!data.options.length && (
        <ul className={styles.options}>
          {data.options.map(option => <li key={option.id}><OptionCard option={option} role={role} busy={busy} mutate={mutate} /></li>)}
        </ul>
      )}
      {offerAllowed && <AlternativeOfferForm original={original} currency={currency} busy={busy} mutate={mutate} />}
    </section>
  )
}
