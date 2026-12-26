'use client'

import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'

export type GiftChoice = { enabled: boolean; recipient: string; message: string; wrap: boolean }

export default function GiftOptions({ value, onChange, wrapEnabled, disabled, locale = 'fa', copy }: {
  value: GiftChoice; onChange: (value: GiftChoice) => void; wrapEnabled: boolean; disabled: boolean; locale?: StoreCheckoutLocale; copy?: CheckoutCopy
}) {
  const L = checkoutText(locale, copy)
  return <section className="sh-panel" aria-labelledby="sh-gift-title">
    <h2 id="sh-gift-title">{L('هدیه برای عزیزان شما', 'Gift options')}</h2>
    <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend className="sr-only">{L('گزینه‌های سفارش هدیه', 'Gift order options')}</legend>
      <label className="sh-check"><input type="checkbox" checked={value.enabled} onChange={event => onChange({ ...value, enabled: event.target.checked })} />{L('این سفارش هدیه است', 'This order is a gift')}</label>
      {value.enabled && <>
        <p className="sh-muted">{L('آدرس تحویل را از دفترچهٔ آدرس انتخاب کنید. رسید هدیه قیمت ندارد؛ فاکتور مالی در حساب شما می‌ماند.', 'Choose a saved delivery address. The gift receipt omits prices and your invoice stays in your account.')}</p>
        <label className="sh-field"><span>{L('نام گیرندهٔ هدیه', 'Gift recipient')}</span><input className="sh-input" autoComplete="off" maxLength={120} required value={value.recipient} onChange={event => onChange({ ...value, recipient: event.target.value })} /></label>
        <label className="sh-field"><span>{L('پیام همراه هدیه (اختیاری)', 'Gift message (optional)')}</span><textarea className="sh-input" rows={3} maxLength={500} value={value.message} onChange={event => onChange({ ...value, message: event.target.value })} /></label>
        {wrapEnabled && <label className="sh-check"><input type="checkbox" checked={value.wrap} onChange={event => onChange({ ...value, wrap: event.target.checked })} />{L('بسته‌بندی هدیهٔ رایگان', 'Free gift wrapping')}</label>}
      </>}
    </fieldset>
  </section>
}
