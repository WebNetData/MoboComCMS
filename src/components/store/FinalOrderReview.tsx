'use client'

import { useEffect, useRef, useState } from 'react'
import type { StoreCheckoutOption, StoreCheckoutReview } from '@/modules/checkout/domain/store-review'
import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { checkoutCopyLanguage, checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'
import { deliveryDate, deliverySlotLabel } from '@/modules/checkout/ui/delivery-language'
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
type Props = { request: Record<string, unknown>; lines: ReviewLine[]; destination: string; schedule: string; disabled: boolean; busy: boolean; locale?: StoreCheckoutLocale; copy?: CheckoutCopy; onConfirm: (fingerprint: string, dispatchChoice?: PhysicalDispatchChoice, storeOption?: StoreCheckoutOption) => void }

/** Mounted with the current checkout context as key, so edits discard old consent. */
export default function FinalOrderReview({ request, lines, destination, schedule, disabled, busy, onConfirm, locale = 'fa', copy }: Props) {
  const english = locale === 'en'
  const L = checkoutText(locale, copy)
  const { numbers: numberLocale, direction } = checkoutCopyLanguage(locale, copy)
  const formatAmount = (amount: number, currency: string) => money(amount, currency, numberLocale)
  const formatMinor = (amount: string, currency: string) => formatAmount(minorToNumber(BigInt(amount), currency), currency)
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
    const unavailable = checkoutText(locale, copy)('بازبینی سفارش دریافت نشد', 'Order review could not be loaded.')
    setQuote(null); setError('')
    void fetch('/api/store/checkout-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        throw Error(failure?.error || unavailable)
      }
      const body = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (body?.review?.version !== 1 || !/^[a-f0-9]{64}$/.test(body?.review?.fingerprint || '')) throw Error(body?.error || unavailable)
      setQuote(body.review)
      const dispatch: Quote['dispatch'] = body.review.dispatch
      setDispatchOptions(dispatch ? { currency: body.review.currency, combinedFee: dispatch.combinedFee, readyFirstFee: dispatch.readyFirstFee } : null)
      const current: Quote = body.review
      setStoreOptions(current.express || current.deposit ? { express: current.express, deposit: current.deposit, currency: current.currency } : null)
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : unavailable) })
    return () => controller.abort()
  }, [open, payload, attempt, locale, copy])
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
    <button ref={trigger} type="button" className="sh-btn sh-btn-primary sh-pay" disabled={disabled || busy} onClick={() => setOpen(true)}>{busy ? L('در حال ثبت سفارش…', 'Placing your order…') : L('بازبینی نهایی و ادامه', 'Review and continue')}</button>
    {open && <dialog ref={dialog} className={styles.dialog} dir={direction} aria-labelledby="final-review-title" aria-describedby="final-review-note" onCancel={event => { event.preventDefault(); close() }}>
      <header className={styles.header}><div><h2 id="final-review-title">{L('آخرین نگاه به سفارش', 'Final order review')}</h2><p id="final-review-note">{L('اطلاعات و شرایط را بررسی کنید؛ هنوز سفارشی ثبت نشده است', 'Review the details and terms before placing your order.')}</p></div><button type="button" className={styles.close} aria-label={L('بستن بازبینی سفارش', 'Close order review')} onClick={close}>×</button></header>
      <div className={styles.body}>
        <ol className={styles.lines}>{(quote?.lines || lines).map(line => <li key={line.id}>
          <div className={styles.lineHead}><h3>{line.name}{line.accountLabel ? ` · ${line.accountLabel}` : ''}</h3><span>{line.quantity.toLocaleString(numberLocale)} {L('عدد', 'units')}</span></div>
          {line.variantName && <p>{line.variantName}</p>}
          {!!line.inputs?.length && <dl className={styles.inputs}>{line.inputs.map((input, index) => <div key={`${index}:${input.label}`}><dt>{input.label}</dt><dd dir="auto">{input.value}</dd></div>)}</dl>}
          {line.purchaseInfo?.preorder && <PreorderNotice terms={line.purchaseInfo.preorder} locale={locale} copy={copy} />}
          {line.purchaseInfo && <details>
            <summary>{L('خروجی و شرایط این محصول', 'Product details and terms')}</summary>
            <ul>{line.purchaseInfo.includes.map((item, index) => <li key={`${index}:${item}`} dir="auto">{item}</li>)}</ul>
            {line.purchaseInfo.preparationHours > 0 && <p>{L('زمان آماده‌سازی اعلام‌شده:', 'Stated preparation time:')} {line.purchaseInfo.preparationHours.toLocaleString(numberLocale)} {L('ساعت', line.purchaseInfo.preparationHours === 1 ? 'hour' : 'hours')}</p>}
            {line.purchaseInfo.requirements && <p>{L('پیش‌نیازها:', 'Requirements:')} <bdi>{line.purchaseInfo.requirements}</bdi></p>}
            {line.purchaseInfo.support && <p>{L('پشتیبانی:', 'Support:')} <bdi>{line.purchaseInfo.support}</bdi></p>}
            <PurchaseTermsAndGuides info={line.purchaseInfo} purchasedPlan={line.variantName || ''} isFa={!english && !copy} copy={copy} />
          </details>}
        </li>)}</ol>
        <section className={styles.destination}>
          <h3>{L('دریافت سفارش', 'Delivery or pickup')}</h3>
          <p dir="auto">{quote?.destination || destination}</p>
          {quote ? quote.delivery && <p>{deliveryDate(quote.delivery.date).toLocaleDateString(numberLocale, { timeZone: 'UTC', dateStyle: 'full' })}{L('؛ ساعت ', ' · ')}{deliverySlotLabel(quote.delivery.slotLabel, locale)}</p> : schedule && <p>{schedule}</p>}
        </section>
        {dispatchOptions && <fieldset className={styles.dispatch}>
          <legend>{L('زمان‌بندی ارسال کالاها', 'Shipping schedule')}</legend>
          <label><input type="radio" name="dispatch-choice" checked={dispatchChoice === 'COMBINED'} onChange={() => chooseDispatch('COMBINED')} />
            <span>{L('ارسال همه با هم', 'Ship all items together')} <small>{formatAmount(dispatchOptions.combinedFee, dispatchOptions.currency)}</small></span>
          </label>
          <label><input type="radio" name="dispatch-choice" checked={dispatchChoice === 'READY_FIRST'} onChange={() => chooseDispatch('READY_FIRST')} />
            <span>{L('ارسال کالاهای آماده زودتر', 'Ship available items first')} <small>{formatAmount(dispatchOptions.readyFirstFee, dispatchOptions.currency)}</small></span>
          </label>
          {quote?.dispatch?.choice === 'READY_FIRST' && <ul>
            {quote.dispatch.groups.map(group => <li key={group.lines.join(',')}>
              <strong>{group.estimatedReadyOn ? L('بستهٔ پیش‌سفارش', 'Preorder shipment') : L('بستهٔ کالاهای آماده', 'In-stock shipment')}</strong>
              <span>{quote.lines.filter(line => group.lines.includes(line.id)).map(line => line.name).join('، ')}</span>
              <span>{formatAmount(group.fee, quote.currency)} · {group.eta}</span>
              {group.estimatedReadyOn && <small>برآورد آماده‌شدن {jalaliDayLabel(group.estimatedReadyOn)}</small>}
            </li>)}
          </ul>}
        </fieldset>}
        {storeOptions && <fieldset className={styles.dispatch}>
          <legend>{L('شیوهٔ ثبت سفارش', 'Order option')}</legend>
          <label><input type="radio" name="store-purchase-option" checked={!storeOption} onChange={() => chooseStoreOption()} />
            <span>{L('خرید عادی', 'Standard purchase')} <small>{L('پرداخت کامل با روش انتخاب‌شده', 'Pay in full with the selected method')}</small></span>
          </label>
          {storeOptions.express && <label><input type="radio" name="store-purchase-option" checked={storeOption === 'EXPRESS'} disabled={!storeOptions.express.canPay} onChange={() => chooseStoreOption('EXPRESS')} />
            <span>{L('سرویس فوری', 'Express service')} <small>{L('شروع کار تا', 'Starts within')} {storeOptions.express.startWithinMinutes.toLocaleString(numberLocale)} {L('دقیقه پس از پرداخت کامل از کیف پول', 'minutes of full wallet payment')} · {formatMinor(storeOptions.express.surchargeMinor, storeOptions.currency)} {L('هزینهٔ اضافه', 'surcharge')}</small>
              <small>{L('پیش‌نیاز شروع:', 'Requirements')} {storeOptions.express.requirements}</small>
              <small>{L('اگر کار در مهلت شروع نشود، هزینهٔ سرویس فوری به کیف پول برمی‌گردد.', 'If work does not start on time, the express fee is returned to your wallet.')}</small>
              {!storeOptions.express.canPay && <small>{L('موجودی کیف پول برای سرویس فوری کافی نیست.', 'Your wallet balance is too low for express service.')}</small>}
            </span>
          </label>}
          {storeOptions.deposit && <label><input type="radio" name="store-purchase-option" checked={storeOption === 'DEPOSIT'} disabled={!storeOptions.deposit.canPay} onChange={() => chooseStoreOption('DEPOSIT')} />
            <span>{L('پرداخت بیعانه', 'Pay a deposit')} <small>{formatMinor(storeOptions.deposit.depositMinor, storeOptions.currency)} {L('اکنون از کیف پول', 'from your wallet now')}</small>
              <small>{formatMinor(storeOptions.deposit.balanceMinor, storeOptions.currency)} {L('پیش از تحویل از طریق', 'due before delivery through')} {storeOptions.deposit.gatewayLabel}</small>
              {!storeOptions.deposit.canPay && <small>{L('موجودی کیف پول برای بیعانه کافی نیست.', 'Your wallet balance is too low to cover the deposit.')}</small>}
            </span>
          </label>}
        </fieldset>}
        {!quote && !error && <p role="status" className={styles.notice}>{L('در حال بررسی قیمت، تخفیف و شرایط فعلی…', 'Checking the current price, discounts and terms…')}</p>}
        {error && <div role="alert" className={styles.notice}><p>{error}</p><button type="button" className="sh-btn" onClick={() => setAttempt(value => value + 1)}>{L('تلاش دوباره', 'Try again')}</button></div>}
        {quote && <section aria-label={L('مبالغ نهایی سفارش', 'Final order amounts')}><dl className={styles.totals}>
          <div><dt>{L('قیمت محصولات', 'Items')}</dt><dd>{formatAmount(quote.subtotal, quote.currency)}</dd></div>
          {quote.discount > 0 && <div><dt>{L('تخفیف', 'Discount')}</dt><dd>−{formatAmount(quote.discount, quote.currency)}</dd></div>}
          <div><dt>{L('ارسال و خدمات حمل در این پرداخت', 'Shipping and handling due now')}</dt><dd>{formatAmount(quote.shipping, quote.currency)}</dd></div>
          {quote.collect && <div><dt>{L('کرایهٔ حمل', 'Carrier charge')}</dt><dd>{L('جداگانه، هنگام تحویل', 'Paid separately on delivery')}</dd></div>}
          {quote.storeOption === 'EXPRESS' && quote.express && <div><dt>{L('هزینهٔ سرویس فوری', 'Express fee')}</dt><dd>{formatMinor(quote.express.surchargeMinor, quote.currency)}</dd></div>}
          {quote.walletApplied > 0 && <div><dt>{quote.storeOption === 'DEPOSIT' ? L('بیعانه از کیف پول', 'Wallet deposit') : L('از کیف پول', 'From wallet')}</dt><dd>{formatAmount(quote.walletApplied, quote.currency)}</dd></div>}
          {quote.storeOption && <div><dt>{L('جمع سفارش', 'Order total')}</dt><dd>{formatAmount(quote.total, quote.currency)}</dd></div>}
          <div className={styles.due}><dt>{quote.storeOption === 'DEPOSIT' ? L('مانده برای پرداخت بعدی', 'Remaining balance') : L('قابل پرداخت', 'Amount due')}</dt><dd>{formatAmount(quote.amountDue, quote.currency)}</dd></div>
        </dl><p className={styles.payment}>{L('روش پرداخت:', 'Payment method')} {quote.gatewayLabel}{quote.gatewayFeePercent > 0 && L('؛ کارمزد اعلام‌شدهٔ درگاه {percent}٪ است و پیش از پرداخت در فاکتور نمایش داده می‌شود', '. Your invoice will show the provider’s {percent}% fee before payment.').replace('{percent}', () => quote.gatewayFeePercent.toLocaleString(numberLocale))}</p><p className={styles.payment}>{L('موجودی و ظرفیت پس از ثبت سفارش رزرو می‌شود. تغییر اطلاعات یا قیمت، به بازبینی دوباره نیاز دارد.', 'Stock and delivery capacity are reserved when you place the order. Changes to details or prices require another review.')}</p></section>}
      </div>
      <footer className={styles.footer}><button type="button" className="sh-btn" onClick={close}>{L('برگشت و ویرایش', 'Back to editing')}</button><button type="button" className="sh-btn sh-btn-primary" disabled={!quote || quote.storeOption !== storeOption || disabled || busy} onClick={() => { if (quote) { const { fingerprint, dispatch, storeOption } = quote; close(); onConfirm(fingerprint, dispatch?.choice === 'READY_FIRST' ? dispatch.choice : undefined, storeOption) } }}>{quote?.storeOption === 'DEPOSIT' ? L('پرداخت بیعانه و ثبت سفارش', 'Pay deposit and place order') : quote?.storeOption === 'EXPRESS' ? L('پرداخت و ثبت سرویس فوری', 'Pay and place express order') : L('تأیید و ثبت سفارش', 'Confirm and place order')}</button></footer>
    </dialog>}
  </>
}
