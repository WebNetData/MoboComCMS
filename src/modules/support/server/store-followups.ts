import type { Prisma } from '@prisma/client'
import type { AuthedUser } from '@/modules/identity/server/access'
import { allowedDepartmentSlugs, heldByAnother } from '@/modules/support/server/department-access'
import { TicketReplyError } from '@/modules/support/server/ticket-reply'

const eligible = (orderId: number, userId: number): Prisma.TicketWhereInput => ({
  orderId, userId, expertRequestKey: null, payPaymentId: null, appealedPayReceiptId: null,
  storeWarrantyDeviceId: null, subscriptionId: null, subscriptionUsername: '', subscriptionLink: '', device: null, issueType: null, serviceContext: { in: ['', '{}'] },
})
async function departments(tx: Prisma.TransactionClient, actor: AuthedUser) {
  return allowedDepartmentSlugs(actor, tx)
}
export async function storeFollowupCandidates(tx: Prisma.TransactionClient, input: { orderId: number; userId: number; actor: AuthedUser | null }) {
  if (!input.actor) return []
  const slugs = await departments(tx, input.actor)
  const rows = await tx.ticket.findMany({ where: {
    ...eligible(input.orderId, input.userId), storePrimaryTicketId: null,
    ...(slugs ? { department: { in: slugs } } : {}),
    ...(input.actor.roleId != null && !input.actor.permissions?.includes('tickets.departments.manage') ? { OR: [{ assignedToId: null }, { assignedToId: input.actor.id }] } : {}),
  }, select: { id: true, createdAt: true, updatedAt: true, status: true }, orderBy: { id: 'desc' }, take: 20 })
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() }))
}
export async function claimStoreFollowup(tx: Prisma.TransactionClient, input: { orderId: number; userId: number; actor: AuthedUser; primaryId: number; sourceId: number; stamp: Date; requestKey: string; requestHash: string }) {
  const source = await tx.ticket.findFirst({ where: { id: input.sourceId, ...eligible(input.orderId, input.userId) }, select: { id: true, department: true, assignedToId: true, updatedAt: true, status: true, closedAt: true, storePrimaryTicketId: true } })
  if (!source || source.id === input.primaryId) throw new TicketReplyError('پیگیری قابل اتصال پیدا نشد', 404)
  const slugs = await departments(tx, input.actor)
  if (slugs && !slugs.includes(source.department) || heldByAnother(input.actor, source.assignedToId)) throw new TicketReplyError('این پیگیری در محدودهٔ دسترسی یا مسئولیت شما نیست', 403)
  const primary = await tx.ticket.findFirst({ where: { id: input.primaryId, userId: input.userId, orderId: input.orderId, expertRequestKey: `store:${input.orderId}`, storePrimaryTicketId: null }, select: { id: true } })
  if (!primary) throw new TicketReplyError('گفت‌وگوی اصلی با سفارش مطابقت ندارد', 409)
  if (await tx.ticket.count({ where: { storePrimaryTicketId: primary.id } }) >= 20) throw new TicketReplyError('سقف پیگیری‌های متصل این سفارش تکمیل شده است', 409)
  const now = new Date()
  const changed = await tx.ticket.updateMany({ where: { id: source.id, ...eligible(input.orderId, input.userId), storePrimaryTicketId: null, updatedAt: input.stamp, status: source.status, assignedToId: source.assignedToId }, data: {
    storePrimaryTicketId: primary.id, storeLinkedAt: now, storeLinkRequestKey: input.requestKey, storeLinkRequestHash: input.requestHash,
    status: 'CLOSED', closedAt: source.closedAt || now, slaDueAt: null, updatedAt: now,
  } })
  if (changed.count !== 1) throw new TicketReplyError('پیگیری هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید', 409, 'TICKET_CHANGED')
}
