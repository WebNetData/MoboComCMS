export const LINE_DELIVERY_LABEL: Record<string, string> = {
  UNPAID: 'در انتظار پرداخت', PENDING: 'در انتظار آماده‌سازی', PROCESSING: 'در حال آماده‌سازی',
  DELIVERED: 'تحویل‌شده', PARTIAL: 'بخشی آماده است', PACKED: 'آمادهٔ ارسال', SHIPPED: 'ارسال‌شده',
  CANCELLED: 'لغوشده', RETURNED: 'مرجوع یا بازپرداخت‌شده', EXPIRED: 'اعتبار پایان یافته', UNAVAILABLE: 'در دسترس نیست',
}
export type LineDeliveryMode = 'PHYSICAL' | 'FILES' | 'CODES' | 'MANUAL'
export function lineDeliveryMode(line: { kind: string; deliveryMode?: string; product?: { digitalMode: string } | null }): LineDeliveryMode {
  if (line.kind === 'PHYSICAL') return 'PHYSICAL'
  if (['FILES', 'CODES', 'MANUAL'].includes(line.deliveryMode || '')) return line.deliveryMode as LineDeliveryMode
  return line.product?.digitalMode === 'FILES' ? 'FILES' : line.product?.digitalMode === 'CODES' ? 'CODES' : 'MANUAL'
}

/** A malformed or legacy whole-order refund closes access conservatively. */
export function returnedLineQuantity(line: number, quantity: number, returns: readonly { lines: string }[]) {
  let total = 0
  for (const request of returns) {
    try {
      const rows: unknown = JSON.parse(request.lines)
      if (!Array.isArray(rows) || !rows.length) return quantity
      for (const row of rows) {
        if (!row || !Number.isSafeInteger(row.line) || row.line < 0 || !Number.isSafeInteger(row.quantity) || row.quantity <= 0) return quantity
        if (row.line === line) total += row.quantity
      }
    } catch { return quantity }
  }
  return Math.min(quantity, total)
}
