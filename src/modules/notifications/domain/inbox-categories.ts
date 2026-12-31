import { STORE_DELIVERY_FEEDBACK, STAFF_COMMERCIAL_NOTICES } from './commercial-notices'

export const inboxCategoryLabels = {
  purchases: { fa: 'خرید و پرداخت', en: 'Purchases and payments' },
  support: { fa: 'پشتیبانی و خدمات', en: 'Support and services' },
  content: { fa: 'محتوا و جامعه', en: 'Content and community' },
} as const

export type InboxCategory = keyof typeof inboxCategoryLabels
export const inboxCategories = Object.keys(inboxCategoryLabels) as InboxCategory[]

export function isInboxCategory(value: unknown): value is InboxCategory {
  return typeof value === 'string' && Object.hasOwn(inboxCategoryLabels, value)
}

// Existing notification kinds remain stored in the inbox. Unclassified kinds still appear in All.
export const inboxCategoryKinds = {
  purchases: {
    prefixes: ['ORDER_', 'INVOICE_', 'PAYMENT_', 'RECEIPT_', 'WALLET_', 'PRODUCT_'],
    kinds: ['STORE_ACTION_REQUIRED', 'STORE_CUSTOMER_REPLY', 'STORE_SERVICE_UPDATE', 'STORE_RECEIPT',
      'STORE_PICKUP_READY', 'STORE_EXPERT_FOLLOWUP', STORE_DELIVERY_FEEDBACK, STAFF_COMMERCIAL_NOTICES[0],
      'SHIPMENT_TRACKING', 'DELIVERY_DELAYED', 'STOCK_BACK', 'CART_REMINDER', 'GIFT_CARD', 'LOYALTY',
      'CONTENT_PURCHASE', 'REFUND'],
  },
  support: {
    prefixes: ['TICKET_', 'SUPPORT_', 'SUBSCRIPTION_', 'HOSTING_', 'DOMAIN_'],
    kinds: ['HOSTING', 'LIVECHAT', 'FORM_STAGE', 'MEMBERSHIP'],
  },
  content: {
    prefixes: ['COMMENT_', 'FORUM_', 'COMMUNITY_'],
    kinds: ['FOLLOWED_UPDATE', 'REVIEW_APPROVED', 'TRASH_DECISION', 'POST_REVIEW', 'STUDIO_REVIEW'],
  },
} satisfies Record<InboxCategory, { prefixes: string[]; kinds: string[] }>
