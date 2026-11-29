import type { PayOrderLine } from '@/modules/billing/domain/pay-order'
import { Field } from '../shared'
import s from '../Pay.module.css'
import m from './Dashboard.module.css'

export type ItemDraft = PayOrderLine & { key: number }

export default function OrderLines({ items, onChange, nextKey }: {
  items: ItemDraft[]; onChange: (items: ItemDraft[]) => void; nextKey: () => number
}) {
  const edit = (key: number, patch: Partial<PayOrderLine>) => onChange(items.map(item => item.key === key ? { ...item, ...patch } : item))
  return <details className={s.stack} open={items.length > 0 || undefined}>
    <summary>ریزاقلام سفارش (اختیاری)</summary>
    <p className={s.muted}>وقتی قلم اضافه می‌کنید، مبلغ سفارش از جمع اقلام بعد از تخفیف محاسبه می‌شود.</p>
    {items.map((item, index) => <fieldset key={item.key} className={s.card}>
      <legend>قلم {(index + 1).toLocaleString('fa-IR')}</legend>
      <div className={`${s.grid} ${m.formGrid}`}>
        <Field label="نام کالا یا خدمت"><input maxLength={120} required value={item.label} onChange={e => edit(item.key, { label: e.target.value })} /></Field>
        <Field label="تعداد"><input type="number" step={1} min={1} max={10000} required value={item.quantity || ''} onChange={e => {
          const quantity = e.currentTarget.valueAsNumber
          edit(item.key, { quantity: Number.isSafeInteger(quantity) ? quantity : 0 })
        }} /></Field>
        <Field label="قیمت واحد (ریال)"><input dir="ltr" inputMode="numeric" required maxLength={19} value={item.unitRial} onChange={e => edit(item.key, { unitRial: e.target.value })} /></Field>
        <Field label="تخفیف کل قلم (ریال)"><input dir="ltr" inputMode="numeric" maxLength={19} value={item.discountRial} onChange={e => edit(item.key, { discountRial: e.target.value })} /></Field>
      </div>
      <button type="button" className={s.secondary} onClick={() => onChange(items.filter(row => row.key !== item.key))}>حذف قلم</button>
    </fieldset>)}
    <button type="button" className={s.secondary} disabled={items.length >= 20} onClick={() => onChange([...items, { key: nextKey(), label: '', quantity: 1, unitRial: '', discountRial: '0' }])}>افزودن قلم</button>
  </details>
}
