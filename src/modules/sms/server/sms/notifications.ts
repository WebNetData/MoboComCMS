import { db } from '@/platform/database/prisma'
import { eventPatternParams, normalizeMobile, renderTemplate, smsEvent } from '@/modules/sms/domain/sms'
import type { SmsSkipReason } from '@/modules/sms/domain/diagnostics'
import { notificationModule } from '@/modules/notifications/domain/event-modules'
import { isModuleEnabled } from '@/extensions/server/modules'
import { sendSms, sendSmsResult, readSmsDelivery, type SmsDeliveryResult } from './delivery'
import { getSmsConfig, isReady } from './settings'
import { brandVars } from './variables'

/** Customer alert for an inbox event, delivered by its queued channel job. */
export async function notifyUserEventResult(event: { id?: number; userId: number; kind: string; titleFa: string; bodyFa?: string; href: string }, options?: {
  deliveryKey?: string; legacyAttempt?: boolean; copy?: () => Promise<{ locale: 'fa' | 'en'; title: string; body: string }>
}): Promise<SmsDeliveryResult | null> {
  const key = options?.deliveryKey || (event.id ? `notification:${event.id}:sms` : undefined)
  const prior = key ? await readSmsDelivery(key, { event: event.kind, userId: event.userId }) : null
  if (prior) return prior
  const owner = notificationModule(event.kind)
  const moduleOff = owner && !await isModuleEnabled(owner) || ['STORE_RECEIPT', 'STORE_PICKUP_READY'].includes(event.kind) && !await isModuleEnabled('instore')
  const def = smsEvent(event.kind)
  if (!def || def.audience !== 'user') return null
  const config = await getSmsConfig()
  const setting = config.events[event.kind]
  const user = await db.user.findUnique({ where: { id: event.userId }, select: { name: true, phone: true, phoneVerifiedAt: true, smsAlerts: true, status: true } })
  if (!user) return null
  const skip = (skipReason: SmsSkipReason) => sendSmsResult({ deliveryKey: key, phone: user.phone || '', event: event.kind, userId: event.userId, text: '', skipReason }, config)
  if (moduleOff) return skip('MODULE_DISABLED')
  if (['STORE_ACTION_REQUIRED', 'STORE_CUSTOMER_REPLY'].includes(event.kind) && (!event.id || !await (await import('@/modules/store/server/order-conversation')).orderConversationNoticeCurrent(await db.userNotification.findUniqueOrThrow({ where: { id: event.id } })))) return skip('TRANSACTION_CHANGED')
  if (['STORE_EXPERT_FOLLOWUP', 'STORE_SERVICE_UPDATE', 'ORDER_STATUS'].includes(event.kind) && event.id) {
    const stored = await db.userNotification.findUniqueOrThrow({ where: { id: event.id } })
    if (!await (await import('@/modules/store/server/expert-operations')).expertOperationNoticeCurrent(stored)) return skip('TRANSACTION_CHANGED')
    if (event.kind === 'STORE_SERVICE_UPDATE' && !await (await import('@/modules/store/server/order-services')).serviceChargeNoticeCurrent(stored)) return skip('TRANSACTION_CHANGED')
  }
  if (!setting?.enabled) return skip('EVENT_DISABLED')
  if (!isReady(config)) return skip('PANEL_NOT_READY')
  // Ordinary alerts require a verified phone; Store transaction messages additionally bind the saved order and phone.
  const counterTarget = ['STORE_RECEIPT','STORE_PICKUP_READY'].includes(event.kind) ? await (await import('@/modules/store/server/sale-receipts')).storeMessageTarget(event) : null
  if(['STORE_RECEIPT','STORE_PICKUP_READY'].includes(event.kind)&&!counterTarget)return skip('TRANSACTION_CHANGED')
  if (user.status !== 'ACTIVE' || !normalizeMobile(user.phone)) return skip('RECIPIENT_INELIGIBLE')
  if (!user.smsAlerts || (!user.phoneVerifiedAt && !counterTarget)) return skip(!user.smsAlerts ? 'RECIPIENT_OPTOUT' : 'RECIPIENT_INELIGIBLE')
  if(counterTarget && normalizeMobile(counterTarget.phone)!==normalizeMobile(user.phone))return skip('TRANSACTION_CHANGED')
  if (!user.smsAlerts || !await (await import('@/modules/notifications/server/preferences')).isNotificationChannelEnabled(event.userId, event.kind, 'sms')) return skip('RECIPIENT_OPTOUT')
  const { brand, site } = await brandVars()
  const pickupCode=counterTarget?.codeSecret?(await import('@/modules/catalog/server/digital-delivery')).decryptDigitalDelivery(counterTarget.codeSecret):''
  const copy = !counterTarget && (owner === 'store' || owner === 'automation') ? await options?.copy?.() : undefined
  const english = copy?.locale === 'en'
  const title = english ? copy.title : event.titleFa
  const body = pickupCode ? `سفارش شما آمادهٔ تحویل از فروشگاه است. کد تحویل: ${pickupCode}` : (english ? copy.body : event.bodyFa) || title
  const vars = { name: user.name || (english ? 'Customer' : 'کاربر'), title, body, link: site ? `${site}${event.href}` : event.href, brand }
  return sendSmsResult({ deliveryKey: key, legacyAttempt: options?.legacyAttempt, phone: user.phone, event: event.kind, userId: event.userId, text: renderTemplate(setting.text, vars), pattern: setting.pattern || undefined, params: eventPatternParams(def, setting, vars) }, config)
}

export async function notifyUserEvent(event: { id?: number; userId: number; kind: string; titleFa: string; bodyFa?: string; href: string }): Promise<boolean | null> {
  const result = await notifyUserEventResult(event)
  return result ? result.sent : null
}

/** An address on this site as a full link, for a message read outside it. */
export async function siteLink(path: string) { const { site } = await brandVars(); return site ? `${site}${path}` : path }

/**
 * A customer alert to a number typed into a form (a customer in the shop may have no account), when the event is on.
 * The same daily ceiling and repeat guard apply as for every automatic message (sendSms).
 */
export async function notifyPhoneResult(eventId: string, phone: string, values: Record<string, string>, userId: number | null = null, deliveryKey?: string): Promise<SmsDeliveryResult | null> {
  const prior = deliveryKey ? await readSmsDelivery(deliveryKey, { event: eventId, userId }) : null
  if (prior) return prior
  const owner = notificationModule(eventId)
  const moduleOff = owner && !await isModuleEnabled(owner)
  const def = smsEvent(eventId)
  const config = await getSmsConfig()
  const setting = config.events[eventId]
  if (!def || def.audience !== 'user') return null
  const skipReason = moduleOff ? 'MODULE_DISABLED' : !setting?.enabled ? 'EVENT_DISABLED' : !isReady(config) ? 'PANEL_NOT_READY' : null
  if (skipReason) return sendSmsResult({ deliveryKey, phone, event: eventId, userId, text: '', skipReason }, config)
  const { brand } = await brandVars()
  const vars: Record<string, string> = { ...values, brand }
  return sendSmsResult({ deliveryKey, phone, event: eventId, userId, text: renderTemplate(setting.text, vars), pattern: setting.pattern || undefined, params: eventPatternParams(def, setting, vars) }, config)
}

export async function notifyPhone(eventId: string, phone: string, values: Record<string, string>, userId: number | null = null) {
  return (await notifyPhoneResult(eventId, phone, values, userId))?.sent ?? false
}

/** Staff alert to every admin mobile in the SMS settings. */
export async function notifyAdmins(eventId: string, values: Record<string, string>) {
  const def = smsEvent(eventId)
  const config = await getSmsConfig()
  const setting = config.events[eventId]
  if (!def || def.audience !== 'admin' || !setting?.enabled || !isReady(config) || !config.adminPhones.length) return
  const { brand } = await brandVars()
  const vars: Record<string, string> = { ...values, brand }
  for (const phone of config.adminPhones) {
    await sendSms({ phone, event: eventId, text: renderTemplate(setting.text, vars), pattern: setting.pattern || undefined, params: eventPatternParams(def, setting, vars) }, config)
  }
}
