import { placeOf, type DeliveryItem, type DeliveryNotice } from '@/modules/store/domain/delivery-details'

// Polling replaces the objects, and a delivery may have repeated labels. Keep identities
// stable across unrelated insertions without putting any delivered value into a key.
export function deliveryRows<T extends DeliveryItem | DeliveryNotice>(rows: readonly T[]) {
  const occurrences = new Map<string, number>()
  return rows.map(row => {
    const name = 'label' in row
      ? JSON.stringify([placeOf(row), row.label, row.secret])
      : JSON.stringify([row.tone, row.text])
    const occurrence = occurrences.get(name) ?? 0
    occurrences.set(name, occurrence + 1)
    return { row, key: name + ':' + occurrence }
  })
}
