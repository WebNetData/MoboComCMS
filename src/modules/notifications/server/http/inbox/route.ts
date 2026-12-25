import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { visibleDomainOrderCopy } from '@/modules/notifications/server/domain-order-inbox'
import { requireUser } from '@/modules/identity/server/access'
import { err, ok } from '@/platform/http/response'
import { originIsThisSite } from '@/platform/http/origin-policy'
import type { Prisma } from '@prisma/client'
import { STORE_DELIVERY_FEEDBACK } from '@/modules/notifications/domain/commercial-notices'
import { inboxCategoryKinds, isInboxCategory, type InboxCategory } from '@/modules/notifications/domain/inbox-categories'

function inCategory(visible: Prisma.UserNotificationWhereInput, category: InboxCategory): Prisma.UserNotificationWhereInput {
  const { kinds, prefixes } = inboxCategoryKinds[category]
  return { ...visible, OR: [{ kind: { in: kinds } }, ...prefixes.map(prefix => ({ kind: { startsWith: prefix.replaceAll('_', '\\_') } }))] }
}

async function visibleInbox(userId: number): Promise<Prisma.UserNotificationWhereInput> {
  const consent = await db.user.findUnique({ where: { id: userId }, select: { marketingOptIn: true, marketingConsentAt: true } })
  return {
    userId, AND: [
      { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      { OR: [{ kind: { not: STORE_DELIVERY_FEEDBACK } }, ...(consent?.marketingOptIn ? [
        { kind: STORE_DELIVERY_FEEDBACK, ...(consent.marketingConsentAt ? { createdAt: { gte: consent.marketingConsentAt } } : {}) },
      ] : [])] },
    ],
  }
}

export async function GET(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return err('unauthorized', 401)
  const privateOk = (data: unknown) => {
    const response = ok(data)
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  const visible = await visibleInbox(user.id)
  if (req.nextUrl.searchParams.get('countOnly') === '1') return privateOk({ unread: await db.userNotification.count({ where: { ...visible, readAt: null } }) })
  const before = req.nextUrl.searchParams.get('before')
  const cursor = before === null ? 0 : Number(before)
  if (before !== null && (!Number.isInteger(cursor) || cursor <= 0 || cursor > 2_147_483_647)) return err('invalid cursor', 400)
  const category = req.nextUrl.searchParams.get('category')
  if (category !== null && !isInboxCategory(category)) return err('invalid inbox category', 400)
  const scoped = category === null ? visible : inCategory(visible, category)
  const unreadOnly = req.nextUrl.searchParams.get('unread') === '1'
  const [notifications, unread, categoryUnread] = await Promise.all([
    db.userNotification.findMany({
      where: { ...scoped, ...(unreadOnly ? { readAt: null } : {}), ...(cursor > 0 ? { id: { lt: cursor } } : {}) },
      orderBy: { id: 'desc' }, take: 31,
    }),
    db.userNotification.count({ where: { ...visible, readAt: null } }),
    category === null ? undefined : db.userNotification.count({ where: { ...scoped, readAt: null } }),
  ])
  const page = await visibleDomainOrderCopy(user.id, notifications.slice(0, 30))
  return privateOk({ notifications: page, nextCursor: notifications.length > 30 ? notifications[29].id : null, unread, categoryUnread })
}

export async function PATCH(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return err('unauthorized', 401)
  const body = await req.json().catch(() => null)
  const category: unknown = body?.category
  if (category !== undefined && !isInboxCategory(category)) return err('invalid inbox category', 400)
  if (category !== undefined) {
    const origin = req.headers.get('origin')
    if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  }
  const all = body?.all === true
  const id = Number(body?.id)
  if (!all && (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647)) return err('invalid notification id', 400)
  const visible = await visibleInbox(user.id)
  const scope = category === undefined ? { userId: user.id } : inCategory(visible, category)
  await db.userNotification.updateMany({
    where: { ...scope, ...(all ? {} : { id }), readAt: null },
    data: { readAt: new Date() },
  })
  const [unread, categoryUnread] = await Promise.all([
    db.userNotification.count({ where: { ...visible, readAt: null } }),
    category === undefined ? undefined : db.userNotification.count({ where: { ...scope, readAt: null } }),
  ])
  const response = ok({ updated: true, unread, categoryUnread })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
