'use client'

import { useEffect, useRef, useState } from 'react'
import type { StoreCheckoutOption, StoreCheckoutReview } from '@/modules/checkout/domain/store-review'
import type { PurchaseInfo } from '@/modules/store/domain/purchase-info'
import PreorderNotice from './PreorderNotice'
import { money } from '@/modules/checkout/ui/client'
import styles from './FinalOrderReview.module.css'
import { PurchaseTermsAndGuides } from './PurchasePromise'
import type { PhysicalDispatchChoice } from '@/modules/shipping/domain/physical-dispatch-plan'
import { jalaliDayLabel } from '@/shared/time/jalali'
import { minorToNumber } from '@/shared/money'

export type ReviewLine = { id: number; name: string; accountLabel?: string; variantName?: string; quantity: number; kind: string; inputs?: { label: string; value: string }[]; purchaseInfo?: PurchaseInfo }
type Quote = StoreCheckoutReview
type Props = { request: Record<string, unknown>; lines: ReviewLine[]; destination: string; schedule: string; disabled: boolean; busy: boolean; onConfirm: (fingerprint: string, dispatchChoice?: PhysicalDispatchChoice, storeOption?: StoreCheckoutOption) => void }
const formatMinor = (amount: string, currency: string) => money(minorToNumber(BigInt(amount), currency), currency, 'fa-IR')

/** Mounted with the current checkout context as key, so edits discard old consent. */
export default function FinalOrderReview({ request, lines, destination, schedule, disabled, busy, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [dispatchChoice, setDispatchChoice] = useState<PhysicalDispatchChoice>('COMBINED')
  const [dispatchOptions, setDispatchOptions] = useState<{ currency: string; combinedFee: number; readyFirstFee: number } | null>(null)
  const [storeOption, setStoreOption] = useState<StoreCheckoutOption>()
  const [storeOptions, setStoreOptions] = useState<Pick<Quote, 'express' | 'deposit' | 'currency'> | null>(null)
  const payload = JSON.stringify({ ...request, ...(dispatchChoice === 'READY_FIRST' && { dispatchChoice }), storeOption })
  useEffect(() => {
    if (!open) return
    const node = dialog.current
    node?.showModal()
    return () => { node?.close() }
  }, [open])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setQuote(null); setError('')
    void fetch('/api/store/checkout-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        throw Error(failure?.error || 'بازبینی سفارش دریافت نشد')
      }
      const body = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (body?.review?.version !== 1 || !/^[a-f0-9]{64}$/.test(body?.review?.fingerprint || '')) throw Error(body?.error || 'بازبینی سفارش دریافت نشد')
      setQuote(body.review)
      const dispatch: Quote['dispatch'] = body.review.dispatch
      setDispatchOptions(dispatch ? { currency: body.review.currency, combinedFee: dispatch.combinedFee, readyFirstFee: dispatch.readyFirstFee } : null)
      const current: Quote = body.review
      setStoreOptions(current.express || current.deposit ? { express: current.express, deposit: current.deposit, currency: current.currency } : null)
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') })
    return () => controller.abort()
  }, [open, payload, attempt])
  const close = () => { dialog.current?.close(); setOpen(false); setQuote(null); trigger.current?.focus() }
  const chooseDispatch = (choice: PhysicalDispatchChoice) => {
    if (choice === dispatchChoice) return
    setQuote(null)
    setDispatchChoice(choice)
  }
  const chooseStoreOption = (choice?: StoreCheckoutOption) => {
    if (choice === storeOption) return
    setQuote(null)
    setStoreOption(choice)
  }
  return <>
    <button ref={trigger} type="button" className="sh-btn sh-btn-primary sh-pay" disabled={disabled || busy} onClick={() => setOpen(true)}>{busy ? 'در حال ثبت سفارش…' : 'بازبینی نهایی و ادامه'}</button>
    {open && <dialog ref={dialog} className={styles.dialog} aria-labelledby="final-review-title" aria-describedby="final-review-note" onCancel={event => { event.preventDefault(); close() }}>
      <header className={styles.header}><div><h2 id="final-review-title">آخرین نگاه به سفارش</h2><p id="final-review-note">اطلاعات و شرایط را بررسی کنید؛ هنوز سفارشی ثبت نشده است</p></div><button type="button" className={styles.close} aria-label="بستن بازبینی سفارش" onClick={close}>×</button></header>
      <div className={styles.body}>
        <ol className={styles.lines}>{(quote?.lines || lines).map(line => <li key={line.id}>
          <div className={styles.lineHead}><h3>{line.name}{line.accountLabel ? ` · ${line.accountLabel}` : ''}</h3><span>{line.quantity.toLocaleString('fa-IR')} عدد</span></div>
          {line.variantName && <p>{line.variantName}</p>}
          {!!line.inputs?.length && <dl className={styles.inputs}>{line.inputs.map((input, index) => <div key={`${index}:${input.label}`}><dt>{input.label}</dt><dd dir="auto">{input.value}</dd></div>)}</dl>}
          {line.purchaseInfo?.preorder && <PreorderNotice terms={line.purchaseInfo.preorder} />}
          {line.purchaseInfo && <details><summary>خروجی و شرایط این محصول</summary><ul>{line.purchaseInfo.includes.map((item, index) => <li key={`${index}:${item}`}>{item}</li>)}</ul>{line.purchaseInfo.preparationHours > 0 && <p>زمان آماده‌سازی اعلام‌شده: {line.purchaseInfo.preparationHours.toLocaleString('fa-IR')} ساعت</p>}{line.purchaseInfo.requirements && <p>پیش‌نیازها: {line.purchaseInfo.requirements}</p>}{line.purchaseInfo.support && <p>پشتیبانی: {line.purchaseInfo.support}</p>}<PurchaseTermsAndGuides info={line.purchaseInfo} purchasedPlan={line.variantName || ''} /></details>}
        </li>)}</ol>
        <section className={styles.destination}><h3>دریافت سفارش</h3><p>{quote?.destination || destination}</p>{quote ? quote.delivery && <p>{new Date(`${quote.delivery.date}T12:00:00Z`).toLocaleDateString('fa-IR', { timeZone: 'UTC', dateStyle: 'full' })}؛ ساعت {quote.delivery.slotLabel}</p> : schedule && <p>{schedule}</p>}</section>
        {dispatchOptions && <fieldset className={styles.dispatch}>
          <legend>زمان‌بندی ارسال کالاها</legend>
          <label><input type="radio" name="dispatch-choice" checked={dispatchChoice === 'COMBINED'} onChange={() => chooseDispatch('COMBINED')} />
            <span>ارسال همه با هم <small>{money(dispatchOptions.combinedFee, dispatchOptions.currency, 'fa-IR')}</small></span>
          </label>
          <label><input type="radio" name="dispatch-choice" checked={dispatchChoice === 'READY_FIRST'} onChange={() => chooseDispatch('READY_FIRST')} />
            <span>ارسال کالاهای آماده زودتر <small>{money(dispatchOptions.readyFirstFee, dispatchOptions.currency, 'fa-IR')}</small></span>
          </label>
          {quote?.dispatch?.choice === 'READY_FIRST' && <ul>
            {quote.dispatch.groups.map(group => <li key={group.lines.join(',')}>
              <strong>{group.estimatedReadyOn ? 'بستهٔ پیش‌سفارش' : 'بستهٔ کالاهای آماده'}</strong>
              <span>{quote.lines.filter(line => group.lines.includes(line.id)).map(line => line.name).join('، ')}</span>
              <span>{money(group.fee, quote.currency, 'fa-IR')} · {group.eta}</span>
              {group.estimatedReadyOn && <small>برآورد آماده‌شدن {jalaliDayLabel(group.estimatedReadyOn)}</small>}
            </li>)}
          </ul>}
        </fieldset>}
        {storeOptions && <fieldset className={styles.dispatch}>
          <legend>شیوهٔ ثبت سفارش</legend>
          <label><input type="radio" name="store-purchase-option" checked={!storeOption} onChange={() => chooseStoreOption()} />
            <span>خرید عادی <small>پرداخت کامل با روش انتخاب‌شده</small></span>
          </label>
          {storeOptions.express && <label><input type="radio" name="store-purchase-option" checked={storeOption === 'EXPRESS'} disabled={!storeOptions.express.canPay} onChange={() => chooseStoreOption('EXPRESS')} />
            <span>سرویس فوری <small>شروع کار تا {storeOptions.express.startWithinMinutes.toLocaleString('fa-IR')} دقیقه پس از پرداخت کامل از کیف پول · {formatMinor(storeOptions.express.surchargeMinor, storeOptions.currency)} هزینهٔ اضافه</small>
              <small>پیش‌نیاز شروع: {storeOptions.express.requirements}</small>
              <small>اگر کار در مهلت شروع نشود، هزینهٔ سرویس فوری به کیف پول برمی‌گردد.</small>
              {!storeOptions.express.canPay && <small>موجودی کیف پول برای سرویس فوری کافی نیست.</small>}
            </span>
          </label>}
          {storeOptions.deposit && <label><input type="radio" name="store-purchase-option" checked={storeOption === 'DEPOSIT'} disabled={!storeOptions.deposit.canPay} onChange={() => chooseStoreOption('DEPOSIT')} />
            <span>پرداخت بیعانه <small>{formatMinor(storeOptions.deposit.depositMinor, storeOptions.currency)} اکنون از کیف پول</small>
              <small>{formatMinor(storeOptions.deposit.balanceMinor, storeOptions.currency)} پیش از تحویل از طریق {storeOptions.deposit.gatewayLabel}</small>
              {!storeOptions.deposit.canPay && <small>موجودی کیف پول برای بیعانه کافی نیست.</small>}
            </span>
          </label>}
        </fieldset>}
        {!quote && !error && <p role="status" className={styles.notice}>در حال بررسی قیمت، تخفیف و شرایط فعلی…</p>}
        {error && <div role="alert" className={styles.notice}><p>{error}</p><button type="button" className="sh-btn" onClick={() => setAttempt(value => value + 1)}>تلاش دوباره</button></div>}
        {quote && <section aria-label="مبالغ نهایی سفارش"><dl className={styles.totals}>
          <div><dt>قیمت محصولات</dt><dd>{money(quote.subtotal, quote.currency, 'fa-IR')}</dd></div>
          {quote.discount > 0 && <div><dt>تخفیف</dt><dd>−{money(quote.discount, quote.currency, 'fa-IR')}</dd></div>}
          <div><dt>ارسال و خدمات حمل در این پرداخت</dt><dd>{money(quote.shipping, quote.currency, 'fa-IR')}</dd></div>
          {quote.collect && <div><dt>کرایهٔ حمل</dt><dd>جداگانه، هنگام تحویل</dd></div>}
          {quote.storeOption === 'EXPRESS' && quote.express && <div><dt>هزینهٔ سرویس فوری</dt><dd>{formatMinor(quote.express.surchargeMinor, quote.currency)}</dd></div>}
          {quote.walletApplied > 0 && <div><dt>{quote.storeOption === 'DEPOSIT' ? 'بیعانه از کیف پول' : 'از کیف پول'}</dt><dd>{money(quote.walletApplied, quote.currency, 'fa-IR')}</dd></div>}
          {quote.storeOption && <div><dt>جمع سفارش</dt><dd>{money(quote.total, quote.currency, 'fa-IR')}</dd></div>}
          <div className={styles.due}><dt>{quote.storeOption === 'DEPOSIT' ? 'مانده برای پرداخت بعدی' : 'قابل پرداخت'}</dt><dd>{money(quote.amountDue, quote.currency, 'fa-IR')}</dd></div>
        </dl><p className={styles.payment}>روش پرداخت: {quote.gatewayLabel}{quote.gatewayFeePercent > 0 ? `؛ کارمزد اعلام‌شدهٔ درگاه ${quote.gatewayFeePercent.toLocaleString('fa-IR')}٪ است و پیش از پرداخت در فاکتور نمایش داده می‌شود` : ''}</p><p className={styles.payment}>موجودی و ظرفیت پس از ثبت سفارش رزرو می‌شود. تغییر اطلاعات یا قیمت، به بازبینی دوباره نیاز دارد.</p></section>}
      </div>
      <footer className={styles.footer}><button type="button" className="sh-btn" onClick={close}>برگشت و ویرایش</button><button type="button" className="sh-btn sh-btn-primary" disabled={!quote || quote.storeOption !== storeOption || disabled || busy} onClick={() => { if (quote) { const { fingerprint, dispatch, storeOption } = quote; close(); onConfirm(fingerprint, dispatch?.choice === 'READY_FIRST' ? dispatch.choice : undefined, storeOption) } }}>{quote?.storeOption === 'DEPOSIT' ? 'پرداخت بیعانه و ثبت سفارش' : quote?.storeOption === 'EXPRESS' ? 'پرداخت و ثبت سرویس فوری' : 'تأیید و ثبت سفارش'}</button></footer>
    </dialog>}
  </>
}
