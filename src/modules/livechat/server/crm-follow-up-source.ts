import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { customerPaymentHistory } from '@/modules/billing/server/customer-payment-history'
import { customerServiceHistory } from '@/modules/forms/server/customer-history'
import { customerHostingHistory } from '@/modules/hosting/server/customer-service-history'
import { currentAdminHasPermission, type AuthedUser } from '@/modules/identity/server/access'
import { allowedDepartmentSlugs } from '@/modules/support/server/department-access'
import { isFollowUpSourceKind, validFollowUpId, type FollowUpSourceView } from '@/modules/livechat/domain/crm-follow-ups'
import { isModuleEnabled } from '@/extensions/server/modules'

export async function followUpSource(userId: number, kind: unknown, id: unknown, actor: AuthedUser, reader: Prisma.TransactionClient = db): Promise<FollowUpSourceView | undefined> {
  if (!isFollowUpSourceKind(kind) || !validFollowUpId(id)) return
  if (kind === 'order') {
    if (!currentAdminHasPermission(actor, 'orders.manage') || !await isModuleEnabled('store', reader)) return
    const order = await reader.order.findFirst({ where: { id, userId, productId: { not: null } }, select: { id: true } })
    if (order) return { kind, id, href: '/admin/store/orders/' + id }
    return
  }
  if (kind === 'ticket') {
    if (!currentAdminHasPermission(actor, 'tickets.handle')) return
    const allowed = await allowedDepartmentSlugs(actor, reader)
    const ticket = await reader.ticket.findFirst({ where: { id, userId, ...(allowed === null ? {} : { department: { in: allowed } }) }, select: { id: true } })
    if (ticket) return { kind, id, href: '/admin/tickets/' + id }
    return
  }
  const data = await (kind === 'payment' ? customerPaymentHistory(userId, actor, id, reader)
    : kind === 'hosting' ? customerHostingHistory(userId, actor, id, reader)
    : customerServiceHistory(userId, actor, id, reader))
  const href = data.rows[0]?.href
  if (href) return { kind, id, href }
}
