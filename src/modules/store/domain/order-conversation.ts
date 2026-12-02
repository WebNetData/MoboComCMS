import type { DeliveryFileView, DeliveryItem } from './delivery-details'

/** A projection of the canonical encrypted delivery, never a copy in ticket text. */
export type OrderConversationDelivery = {
  orderId: number
  deliveredAt: string | null
  items: DeliveryItem[]
  note: string
  files: DeliveryFileView[]
}
