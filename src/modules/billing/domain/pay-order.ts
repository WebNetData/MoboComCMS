import { PayError } from './pay'
import { rial, text } from './pay-policy'

export interface PayOrderLine {
  label: string
  quantity: number
  unitRial: string
  discountRial: string
}

export function payOrderDetails(description: unknown, lines: unknown) {
  const summary = description === undefined || description === '' ? '' : text(description, 240)
  if (lines !== undefined && (!Array.isArray(lines) || lines.length > 20)) throw new PayError('حداکثر ۲۰ قلم برای فاکتور وارد کنید')
  const items: PayOrderLine[] = (Array.isArray(lines) ? lines : []).map(line => {
    if (!line || typeof line !== 'object' || Array.isArray(line) || Object.keys(line).some(key => !['label', 'quantity', 'unitRial', 'discountRial'].includes(key)) ||
        !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 10000) throw new PayError('تعداد یا مشخصات قلم فاکتور معتبر نیست')
    const unit = rial(line.unitRial)
    const discount = rial(line.discountRial === '' ? '0' : line.discountRial ?? '0', true)
    if (discount > unit * BigInt(line.quantity)) throw new PayError('تخفیف از مبلغ قلم بیشتر است')
    return { label: text(line.label, 120), quantity: line.quantity, unitRial: unit.toString(), discountRial: discount.toString() }
  })
  const total = items.reduce((sum, item) => sum + BigInt(item.unitRial) * BigInt(item.quantity) - BigInt(item.discountRial), 0n)
  return { summary, items, total }
}

export function storedPayOrder(value: string) {
  if (!value) return { summary: '', items: [] as PayOrderLine[] }
  const data = JSON.parse(value)
  const { summary, items } = payOrderDetails(data.summary, data.items)
  return { summary, items }
}
