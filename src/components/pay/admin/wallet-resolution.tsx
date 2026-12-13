'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { latinDigits } from '@/shared/text/digits'
import { api, json, money } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import styles from './Receipts.module.css'

type Preview = {
  resolutionMode: string; serviceAmountRial: string; collectionAdjustmentRial: string; previewHash: string; receivedRial: string; customerCreditRial: string; feeRial: string
  merchantCreditRial: string; roundingRial: string; feePolicyOrigin: string; originalAmountRial: string; walletProfile: string
}

/** An explicit alternative to full order approval; all money and eligibility come from the server. */
export default function WalletResolution({ receiptId, resolutionMode, reportedRial, trackingCode, note, busy, onBusy, onSaved }: {
  reportedRial?: string; resolutionMode: string; receiptId: number; trackingCode: string; note: string; busy: boolean
  onBusy: (value: boolean) => void; onSaved: (message: string) => void
}) {
  const full = resolutionMode === 'FULL_WALLET'
  const [rialUnit, setRialUnit] = useState(full)
  const [amount, setAmount] = useState(full ? '' : reportedRial && BigInt(reportedRial) % 10n === 0n ? (BigInt(reportedRial) / 10n).toString() : ''), [error, setError] = useState('')
  const [preview, setPreview] = useState<{ value: Preview; inputKey: string } | null>(null)
  const [confirmed, setConfirmed] = useState(false), [acceptCurrent, setAcceptCurrent] = useState(false)
  const amountText = latinDigits(amount).trim()
  const digits = /^[1-9]\d{0,2}(?:[,٬]\d{3})+$/.test(amountText) ? amountText.replace(/[,٬]/g, '') : amountText
  const receivedRial = /^[1-9][0-9]{0,17}$/.test(digits) ? (BigInt(digits) * (rialUnit ? 1n : 10n)).toString() : ''
  const fractional = Boolean(receivedRial && BigInt(receivedRial) % 10n !== 0n)
  const service = resolutionMode === 'SERVICE_SURPLUS'
  const input = { resolutionMode, receiptId, receivedRial, trackingCode: trackingCode.trim(), note: note.trim() }
  const inputKey = JSON.stringify(input)
  const current = preview?.inputKey === inputKey ? preview.value : null
  const legacy = current?.feePolicyOrigin === 'CURRENT_REVIEW'

  async function act(confirm: boolean) {
    if (busy) return
    setError('')
    if (fractional || !receivedRial || !input.trackingCode || input.note.length < 10) { setError('مبلغ واقعی، شناسهٔ پیگیری و توضیح بررسی با دست‌کم ۱۰ نویسه لازم است.'); return }
    if (confirm && (!current || !confirmed || legacy && !acceptCurrent)) return
    onBusy(true)
    try {
      if (!confirm) {
        setPreview(null); setConfirmed(false); setAcceptCurrent(false)
        const result = await api<Preview>('/api/admin/mobocom-pay/wallet-resolution-preview', json('POST', input))
        setPreview({ value: result, inputKey })
      } else {
        const result = await api<{ settlementPaymentId: string; message?: string }>('/api/admin/mobocom-pay/wallet-resolution', json('POST', { ...input, previewHash: current!.previewHash, confirmed: true, acceptCurrentFeePolicy: acceptCurrent }))
        setPreview(null); setConfirmed(false)
        onSaved(result.message || (service ? 'پرداخت سرویس ثبت شد. نتیجهٔ تحویل سرویس و شارژ مازاد را جدا در عملیات ربات پیگیری کنید.' : 'واریز واقعی ثبت شد. سفارش سرویس لغو شده است؛ نتیجهٔ شارژ کیف پول را در عملیات ربات پیگیری کنید.'))
      }
    } catch (cause) { setPreview(null); setError(cause instanceof Error ? cause.message : 'بررسی کم‌واریزی انجام نشد.') }
    finally { onBusy(false) }
  }

  return <section className={`${s.stack} ${styles.walletResolution}`} aria-label={`رسیدگی به اختلاف مبلغ رسید ${receiptId}`} aria-busy={busy}>
    {full ? <p className={s.muted}>کل مبلغ واردشده به کیف پول همین کاربر در ربات پذیرنده می‌رود. کارمزد از سهم پذیرنده کم می‌شود. مبلغ را با گردش حساب بانک تطبیق دهید.</p>
      : <p className={s.muted}>مبلغ گزارش‌شدهٔ مشتری پیشنهاد اولیه است. مبلغ واقعی را پس از تطبیق گردش حساب تأیید کنید.</p>}
    <p className={s.notice}>{service ? 'پرداخت کامل سرویس و شارژ مازاد دو نتیجهٔ جدا دارند. شارژ مازاد پس از دریافت پاسخ تأیید سفارش از ربات ارسال می‌شود؛ پرداخت به‌تنهایی تحویل سرویس را ثابت نمی‌کند.' : 'این تصمیم خرید سرویس را لغو می‌کند و فقط اعتبار کیف پول می‌سازد. پس از تطبیق گردش حساب، مبلغ واقعی را ثبت کنید.'}</p>
    {full && <Field label="واحد مبلغ واریزی"><select disabled={busy} value={rialUnit ? 'IRR' : 'IRT'} onChange={event => {
      setRialUnit(event.target.value === 'IRR')
      setAmount(''); setPreview(null); setConfirmed(false); setAcceptCurrent(false)
    }}><option value="IRR">ریال</option><option value="IRT">تومان</option></select></Field>}
    <Field label={`مبلغ واقعی واریز رسید ${receiptId} به ${rialUnit ? 'ریال' : 'تومان'}`}><input inputMode="numeric" value={amount} disabled={busy} onChange={event => { setAmount(event.target.value); setPreview(null); setConfirmed(false); setAcceptCurrent(false) }} /></Field>
    {full && amount && <p role="status">{!receivedRial ? 'مبلغ را با رقم‌های معتبر بنویسید.' : fractional
      ? 'کیف پول ربات فقط تومان کامل می‌پذیرد. واحد را بررسی کنید. مبلغ گرد نمی‌شود.'
      : money(receivedRial) + ' معادل ' + (BigInt(receivedRial) / 10n).toLocaleString('fa-IR') + ' تومان'}</p>}
    <ErrorNotice error={error} />
    <button type="button" className={s.secondary} disabled={busy || !receivedRial || fractional} onClick={() => void act(false)}>بررسی مبلغ و کارمزد شارژ</button>
    {current && <>
      <dl className={styles.facts}>
        <div><dt>مبلغ اولیهٔ سفارش</dt><dd>{money(current.originalAmountRial)}</dd></div>
        <div><dt>واریز واقعی</dt><dd>{money(current.receivedRial)}</dd></div>
        {service && <div><dt>اصل مبلغ سرویس</dt><dd>{money(current.serviceAmountRial)}</dd></div>}
        <div><dt>کل کارمزد و هزینهٔ درخواست</dt><dd>{money(current.feeRial)}</dd></div>
        {current.collectionAdjustmentRial !== '0' && <div><dt>هزینهٔ درخواست بانکی، داخل کل کارمزد</dt><dd>{money(current.collectionAdjustmentRial)}</dd></div>}
        <div><dt>شارژ کیف پول مشتری در ربات</dt><dd>{money(current.customerCreditRial)}</dd></div>
        <div><dt>خالص درآمد پذیرنده</dt><dd>{money(current.merchantCreditRial)}</dd></div>
        {current.roundingRial !== '0' && <div><dt>اختلاف گرد کردن به تومان کامل</dt><dd>{money(current.roundingRial)}</dd></div>}
      </dl>
      {legacy && <label className={s.check}><input type="checkbox" checked={acceptCurrent} disabled={busy} onChange={event => setAcceptCurrent(event.target.checked)} />این درخواست قدیمی نرخ ذخیره‌شده ندارد؛ محاسبه با شرایط فعلیِ نمایش‌داده‌شده را می‌پذیرم.</label>}
      <label className={s.check}><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} />{service ? 'وصول مبلغ واقعی را بررسی کرده‌ام؛ پرداخت سرویس و فقط شارژ مازاد نمایش‌داده‌شده ثبت شود.' : 'وصول مبلغ واقعی را بررسی کرده‌ام؛ خرید سرویس لغو و فقط مبلغ نمایش‌داده‌شدهٔ شارژ به کیف پول مشتری منتقل شود.'}</label>
      <button type="button" className={s.button} disabled={busy || !confirmed || legacy && !acceptCurrent} onClick={() => void act(true)}>ثبت واریز و ارسال شارژ کیف پول</button>
    </>}
    <p className={s.muted}>نبود پل سازگار، خطای اتصال یا تغییر تنظیمات، این تصمیم را متوقف می‌کند. <Link href="/admin/mobocom-pay/payments">پیگیری پروندهٔ مالی پرداخت‌ها</Link></p>
  </section>
}
