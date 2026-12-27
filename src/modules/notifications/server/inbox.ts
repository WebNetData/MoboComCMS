export { smsCopyStatuses, smsCopyDetails } from '@/modules/notifications/server/copy-status'
import { validSmsCoalesce, queueCoalescedSms, deliverCoalescedSms, type SmsCoalesce } from '@/modules/notifications/server/sms-coalescing'

import { db } from '@/platform/database/prisma'
import { utcColumnValue } from '@/platform/database/utc-column-value'
import { Prisma } from '@prisma/client'
import { isMarketingKind } from '@/modules/automation/domain/engagement'
import { cinemaFollowDeliveryEnabled, englishNoticeText, isCinemaFollowNotice, JOURNAL_NOTICE_KINDS } from '@/modules/notifications/domain/policy'
import { entitlementNoticeCopy } from '@/modules/notifications/domain/entitlement-notice-copy'
import { storeTransactionNoticeCopy } from '@/modules/notifications/domain/store-transaction-notice-copy'
import { storeStatusNoticeCopy } from '@/modules/notifications/domain/store-status-notice-copy'
import { storeFulfillmentNoticeCopy } from '@/modules/notifications/domain/store-fulfillment-notice-copy'
import { storeWorkflowNoticeCopy } from '@/modules/notifications/domain/store-workflow-notice-copy'
import { invoiceNoticeCopy } from '@/modules/notifications/domain/invoice-notice-copy'
import { hostingRenewalNoticeCopy } from '@/modules/notifications/domain/hosting-renewal-notice-copy'

export type InboxEvent = {
  userId: number
  kind: string
  dedupeKey: string
  titleEn: string
  titleFa: string
  bodyEn?: string
  bodyFa?: string
  href: string
  channels?: ('sms' | 'email' | 'push')[]
  marketingSource?: string
  expiresAt?: Date | null
  smsCoalesce?: SmsCoalesce
}

const notificationInsert = (event: InboxEvent, now: Date) => Prisma.sql`INSERT INTO "UserNotification" ("userId", "kind", "dedupeKey", "titleEn", "titleFa", "bodyEn", "bodyFa", "href", "createdAt", "deliveryChannels", "marketingSource", "expiresAt") VALUES (${event.userId}, ${event.kind}, ${event.dedupeKey}, ${event.titleEn}, ${event.titleFa}, ${event.bodyEn === undefined ? '' : event.bodyEn}, ${event.bodyFa === undefined ? '' : event.bodyFa}, ${event.href}, ${utcColumnValue(now)}, ${event.channels === undefined ? '' : event.channels.join(',') || '-'}, ${event.marketingSource || ''}, ${utcColumnValue(event.expiresAt ?? null)}) ON CONFLICT ("dedupeKey") DO NOTHING`
const channelInsert = (event: InboxEvent, channel: string, now: Date) => Prisma.sql`INSERT INTO "BackgroundJob" ("kind", "payload", "dedupeKey", "runAt", "createdAt") SELECT 'notification.deliver', '{"notificationId":' || CAST(n."id" AS TEXT) || ',"channel":"' || ${channel} || '"}', 'notification:' || CAST(n."id" AS TEXT) || ':' || ${channel}, ${utcColumnValue(now)}, ${utcColumnValue(now)} FROM "UserNotification" n WHERE n."dedupeKey" = ${event.dedupeKey} AND n."userId" = ${event.userId} ON CONFLICT ("dedupeKey") DO NOTHING`

/** Durable, idempotent customer event. External delivery must never gate settlement. */
export async function createInboxEvent(event: InboxEvent, client?: Prisma.TransactionClient) {
  if (!Number.isInteger(event.userId) || event.userId <= 0 || !/^\/[A-Za-z0-9/_?=&.%-]*$/.test(event.href) || event.href.startsWith('//')) throw new Error('invalid inbox event')
  if (event.channels && event.channels.some(channel => !['sms', 'email', 'push'].includes(channel))) throw new Error('invalid notification channel')
  if (event.smsCoalesce && !validSmsCoalesce(event.smsCoalesce, event.kind)) throw new Error('invalid SMS coalescing scope')
  const reader = client || db
  const existing = await reader.userNotification.findUnique({ where: { dedupeKey: event.dedupeKey } })
  if (existing) {
    if (existing.userId !== event.userId) throw new Error('inbox dedupe key collision')
    return existing
  }
  const now = new Date()
  const channels = [...new Set(event.channels || ['sms', 'email', 'push'])]
  if (event.smsCoalesce && channels.includes('sms')) {
    const options = event.smsCoalesce
    const write = async (tx: Prisma.TransactionClient) => {
      const inserted = await tx.$executeRaw(notificationInsert(event, now))
      const row = await tx.userNotification.findUniqueOrThrow({ where: { dedupeKey: event.dedupeKey } })
      if (row.userId !== event.userId) throw new Error('inbox dedupe key collision')
      // The concurrent winner already committed the original membership/channels.
      if (!inserted) return row
      const grouped = await queueCoalescedSms(tx, row, options)
      for (const channel of channels.filter(value => value !== 'sms')) await tx.$executeRaw(channelInsert(event, channel, now))
      return grouped
    }
    return client ? write(client) : db.$transaction(write)
  }
  if (client) {
    await client.$executeRaw(notificationInsert(event, now))
    const row = await client.userNotification.findUniqueOrThrow({ where: { dedupeKey: event.dedupeKey } })
    if (row.userId !== event.userId) throw new Error('inbox dedupe key collision')
    for (const channel of channels) await client.$executeRaw(channelInsert(event, channel, now))
    return row
  }
  const [, row] = await db.$transaction([
    // Target only this event's dedupe key; unexpected database failures must roll back.
    db.$executeRaw(notificationInsert(event, now)),
    db.userNotification.findUniqueOrThrow({ where: { dedupeKey: event.dedupeKey } }),
    ...channels.map(channel =>
      // Concurrent producers can see the same row. Queue each channel once and
      // preserve existing job state; never queue another user's collided event.
      db.$executeRaw(channelInsert(event, channel, now))
    ),
  ])
  if (row.userId !== event.userId) throw new Error('inbox dedupe key collision')
  return row
}

async function outgoingCopy(event: {
  userId: number; titleFa: string; titleEn: string; bodyFa: string; bodyEn: string; kind: string; href: string; dedupeKey: string
}) {
  const { userId, titleFa, titleEn, bodyFa, bodyEn } = event
  const persian = { locale: 'fa' as const, title: titleFa, body: bodyFa }
  const cartCopy = event.kind === 'CART_REMINDER'
    ? (await import('@/modules/notifications/domain/cart-reminder-copy')).localizedCartReminder(event, 'en') : undefined
  const localized = cartCopy ?? invoiceNoticeCopy(event, 'en') ?? storeStatusNoticeCopy(event, 'en') ?? storeWorkflowNoticeCopy(event, 'en') ?? storeFulfillmentNoticeCopy(event, 'en') ?? storeTransactionNoticeCopy(event, 'en', 'delivery')
    ?? entitlementNoticeCopy(event, 'en', 'delivery') ?? hostingRenewalNoticeCopy(event, 'en')
  if (localized && localized.bodyLang !== 'en') return persian
  const title = localized?.title ?? englishNoticeText(titleFa, titleEn)
  const body = localized?.body ?? englishNoticeText(bodyFa, bodyEn)
  if (!title || (!localized && bodyFa?.trim() && !body)) return persian
  const { getUserLocale } = await import('@/modules/notifications/server/telegram-locale')
  return await getUserLocale(userId) === 'en'
    ? { locale: 'en' as const, title: localized?.title ?? titleEn, body: localized?.body ?? bodyEn }
    : persian
}

/** Queue handler: each channel retries independently without repeating a successful channel. */
export async function deliverInboxCopy(notificationId: number, channel: string, delivery: { attempts?: number } = {}) {
  if (!Number.isSafeInteger(notificationId) || notificationId <= 0 || !['sms', 'email', 'push'].includes(channel)) throw new Error('invalid notification delivery')
  const event = await db.userNotification.findUnique({ where: { id: notificationId } })
  if (!event) return { skipped: 'removed' }
  if (event.deliveryChannels && !event.deliveryChannels.split(',').includes(channel)) return { skipped: 'channel-not-selected' }
  const journal = JOURNAL_NOTICE_KINDS.includes(event.kind)
  const cinema = isCinemaFollowNotice(event.kind, event.dedupeKey)
  if (journal || cinema) {
    const { getPublicExtensionRuntime } = await import('@/extensions/server/state')
    const state = await getPublicExtensionRuntime({ setting: db.setting })
    if (journal ? !state.journal?.enabled : !cinemaFollowDeliveryEnabled(state)) {
      return { deferUntil: new Date(Date.now() + 60_000).toISOString(), reason: journal ? 'journal-disabled' : 'cinema-follow-disabled' }
    }
  }
  if (channel === 'sms' && event.smsJobKey) return deliverCoalescedSms(event, Number(delivery.attempts || 0))
  if ((event.kind === 'STORE_EXPERT_FOLLOWUP' || event.kind === 'ORDER_STATUS' && event.dedupeKey.startsWith('store-expert-hold:')) && !await (await import('@/modules/store/server/expert-operations')).expertOperationNoticeCurrent(event)) return { skipped: 'expert-work-changed' }
  if (event.kind === 'STORE_SERVICE_UPDATE' && !await (await import('@/modules/store/server/order-services')).serviceChargeNoticeCurrent(event)) return { skipped: 'service-charge-changed' }
  if (['STORE_ACTION_REQUIRED', 'STORE_CUSTOMER_REPLY'].includes(event.kind) && !await (await import('@/modules/store/server/order-conversation')).orderConversationNoticeCurrent(event)) return { skipped: 'order-conversation-changed' }
  if (event.expiresAt && event.expiresAt <= new Date()) return { skipped: 'expired' }
  if (event.kind === 'PRODUCT_PRICE_DROP' && !await (await import('@/modules/catalog/server/storefront')).isStoreEnabled()) return { skipped: 'store-disabled' }
  if (event.marketingSource || isMarketingKind(event.kind)) {
    const { engagementDeliveryPolicy } = await import('@/modules/automation/server/engagement-policy')
    const policy = await engagementDeliveryPolicy(event, new Date())
    if (policy.deferUntil) return { deferUntil: policy.deferUntil.toISOString(), reason: 'contact-window' }
    if (!policy.allowed) return { skipped: policy.reason }
  }
  if (channel === 'sms') {
    const { notifyUserEventResult } = await import('@/modules/sms/server/sms')
    const result = await notifyUserEventResult(event, {
      deliveryKey: `notification:${event.id}:sms`, legacyAttempt: Number(delivery.attempts || 0) > 1,
      copy: () => outgoingCopy(event),
    })
    return result ? { sent: result.sent, delivery: result.status, logId: result.logId } : { sent: false }
  }
  const copy = await outgoingCopy(event)
  if (channel === 'email') {
    const { notifyUserEmail } = await import('@/modules/mail/server/mailer')
    const sent = await notifyUserEmail(event, copy)
    if (sent === false) throw new Error('Email provider rejected notification')
    return { sent: sent === true }
  }
  const { pushToUser } = await import('@/modules/push/server/push')
  const delivered = await pushToUser(event.userId, { title: copy.title, body: copy.body, url: event.href, tag: event.kind })
  if (delivered.retryable) throw new Error('Push provider failed to deliver notification')
  return { sent: delivered.sent > 0 }
}

export async function invoicePaidEvent(invoice: { id: number; number: string; userId: number | null; kind: string }) {
  if (invoice.userId === null) return null
  return createInboxEvent({
    userId: invoice.userId, kind: 'PAYMENT_PAID', dedupeKey: `invoice:${invoice.id}:paid`,
    titleEn: 'Payment confirmed', titleFa: 'پرداخت تأیید شد',
    bodyEn: `Invoice ${invoice.number} was paid. Delivery status is available on the invoice.`,
    bodyFa: `پرداخت فاکتور ${invoice.number} تأیید شد. وضعیت تحویل در فاکتور قابل مشاهده است.`,
    href: `/invoice/${encodeURIComponent(invoice.number)}`,
  })
}

/** Backfills customer notices if a webhook exits after updating an invoice. */
export async function syncRecentInvoiceEvents() {
  const invoices = await db.invoice.findMany({
    where: { status: { in: ['PAID', 'VOID'] }, updatedAt: { gte: new Date(Date.now() - 30 * 86400_000) } },
    orderBy: { updatedAt: 'desc' }, take: 500,
    select: { id: true, number: true, userId: true, kind: true, status: true },
  })
  const keys = invoices.map(invoice => `invoice:${invoice.id}:${invoice.status === 'PAID' ? 'paid' : 'closed'}`)
  const existing = await db.userNotification.findMany({ where: { dedupeKey: { in: keys } }, select: { dedupeKey: true } })
  const sent = new Set(existing.map(row => row.dedupeKey))
  for (const invoice of invoices) {
    if (invoice.userId === null) continue
    const key = `invoice:${invoice.id}:${invoice.status === 'PAID' ? 'paid' : 'closed'}`
    if (sent.has(key)) continue
    if (invoice.status === 'PAID') await invoicePaidEvent(invoice)
    else await createInboxEvent({
      userId: invoice.userId, kind: 'PAYMENT_CLOSED', dedupeKey: `invoice:${invoice.id}:closed`,
      titleEn: 'Payment was not completed', titleFa: 'پرداخت تکمیل نشد',
      bodyEn: `Invoice ${invoice.number} is closed. You can review it and start a new purchase if needed.`,
      bodyFa: `فاکتور ${invoice.number} بسته شده است. آن را بررسی کنید و در صورت نیاز خرید تازه‌ای ثبت کنید.`,
      href: `/invoice/${encodeURIComponent(invoice.number)}`,
    })
  }
  return { checked: invoices.length }
}
