import { fieldsFor, readOrderFields } from '@/modules/store/domain/order-inputs'

export const accountRequestKey = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ? value.toLowerCase() : null

export function independentAccountsAllowed(product: { kind: string; digitalMode: string; sellerId?: number | null; orderFields: string }, variantName?: string) {
  const fields = readOrderFields(product.orderFields)
  return product.kind === 'VIRTUAL' && product.digitalMode === 'MANUAL' && product.sellerId == null && (variantName === undefined ? fields.length : fieldsFor(fields, variantName).length) > 0
}

/** Safe identity labels derive only from original line order, never supplied credentials. */
export function accountLineLabels<T extends { id?: number; productId: number | null; variantId?: number | null; variantKey?: number; accountKey?: string; accountLabel?: string }>(lines: readonly T[]) {
  const groups = new Map<string, T[]>()
  for (const line of lines) { const key = `${line.productId}:${line.variantId ?? line.variantKey ?? 0}`; groups.set(key, [...(groups.get(key) || []), line]) }
  const labels = new Map<T, string>()
  for (const rows of groups.values()) { const scoped = rows.some(row => !!row.accountKey); rows.forEach((row,index) => labels.set(row, row.accountLabel || (scoped ? `حساب ${(index + 1).toLocaleString('fa-IR')}` : ''))) }
  return labels
}
