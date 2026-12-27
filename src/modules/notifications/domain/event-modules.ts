// Notification kinds that only make sense while an optional module is on. Settings pages and the
// member's preference list leave them out while it is off; sending and stored mutes are unaffected.

const OWNERS: Readonly<Record<string, string>> = {
  SHIPMENT_TRACKING: 'store',
  STORE_ACTION_REQUIRED: 'store', STORE_CUSTOMER_REPLY: 'store', STORE_EXPERT_FOLLOWUP: 'store', STORE_SERVICE_UPDATE: 'store',
  STORE_INPUT_READY: 'store', PRODUCT_RECALL: 'store', STORE_DIGITAL_GIFT: 'store',
  STORE_DELIVERY_ATTENTION: 'store', STORE_DELIVERY_FEEDBACK: 'store', ORDER_LATE: 'store', STORE_EXPERT_CONSULTATION: 'store',
  FORM: 'forms', FORM_STAGE: 'forms', AUTOMATION: 'automation', AUTOMATION_ADMIN: 'automation',
  CRM_BIRTHDAY: 'automation', CRM_OFFER: 'automation', CRM_WINBACK: 'automation',
  CRM_QUOTATION_REMINDER: 'livechat', STORE_QUOTATION: 'store',
  SUBSCRIPTION_EXPIRING: 'vpn', SUBSCRIPTION_EXPIRED: 'vpn', SUBSCRIPTION_READY: 'vpn', SUBSCRIPTION_RENEWED: 'vpn',
  REPOSITORY_PLATFORM_EXPIRING: 'repository', REPOSITORY_PLATFORM_EXPIRED: 'repository',
  MARKETPLACE: 'marketplace', MEMBERSHIP: 'membership', LIVECHAT: 'livechat', CONTENT_PURCHASE: 'paywall', ADS: 'ads', HOSTING: 'hosting',
  PRODUCT_PRICE_DROP: 'store',
  ORDER_STATUS: 'store', STORE_RECEIPT: 'store', STORE_PICKUP_READY: 'store',
  PRODUCT_DELIVERED: 'store', DELIVERY_DELAYED: 'store', STOCK_BACK: 'store', CART_REMINDER: 'store', GIFT_CARD: 'store', LOYALTY: 'store',
}

/** The module a notification kind belongs to, or null for kinds every site has. */
export function notificationModule(kind: string): string | null {
  if (kind.startsWith('FORUM_')) return 'forum'
  if (kind.startsWith('COMMUNITY_')) return 'community'
  return Object.hasOwn(OWNERS, kind) ? OWNERS[kind] : null
}

/** `states` maps module id to on/off; a module that is not listed counts as on. */
export const notificationOffered = (kind: string, states: Readonly<Record<string, boolean | undefined>>) => {
  const owner = notificationModule(kind)
  return !owner || states[owner] !== false
}
