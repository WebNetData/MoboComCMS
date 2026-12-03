import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { requireAdmin, currentAdminHasPermission } from '@/modules/identity/server/access'
import { StoreError } from '@/modules/store/domain/store'
import type { ConsultationView, OrderConsultationsView, ConsultationInboxView } from '@/modules/store/domain/consultations'
import { richTextToPlain } from '@/shared/content/sanitize'
import { paidEscalationOrder, escalationWorkOpen } from '@/modules/store/server/escalations'
import { listEligibleExperts, expertWorkView } from '@/modules/store/server/expert-operations'
import { normalizeExpertOperationsPolicy } from '@/modules/store/domain/expert-operations'
import { readJsonSetting } from '@/modules/settings/server'
import { expertProductId } from '@/modules/store/server/order-conversation/scope'
import { lockOrderDispatch } from '@/modules/store/server/packing'

export async function consultationActor(req: NextRequest, tx: Prisma.TransactionClient) {
  const actor = await requireAdmin(req, tx)
  const manager = currentAdminHasPermission(actor, 'orders.manage')
  if (!actor || !manager && !currentAdminHasPermission(actor, 'store.orders.handle')) throw new StoreError('دسترسی مجاز نیست', 403)
  return { actor, manager }
}
export async function consultationOrder(tx: Prisma.TransactionClient, orderId: number) {
  const order = await paidEscalationOrder(tx, orderId, { managerId: 0 })
  const assignment = await tx.orderEvent.findFirst({ where: { orderId, status: 'ASSIGNED' }, orderBy: { id: 'desc' }, select: { id: true } })
  return { ...order, assignmentEventId: assignment?.id || 0 }
}
export type ConsultationOrder = Awaited<ReturnType<typeof consultationOrder>>
export const consultationSelect = { id: true, ticketId: true, topic: true, status: true, version: true, holderId: true, assignmentEventId: true, requestedById: true, consultantId: true, createdAt: true, expiresAt: true, decidedAt: true, decidedById: true, decisionHash: true, requestKey: true, requestHash: true,
  questionMessage: { select: { id: true, ticketId: true, userId: true, internal: true, fromAdmin: true, body: true } },
  replyMessage: { select: { id: true, ticketId: true, userId: true, internal: true, fromAdmin: true, body: true } },
  consultant: { select: { name: true } }, ticket: { select: { orderId: true, userId: true, expertRequestKey: true, storePrimaryTicketId: true } },
} satisfies Prisma.StoreConsultationSelect
export type ConsultationRow = Prisma.StoreConsultationGetPayload<{ select: typeof consultationSelect }>
export function consultationGrant(row: ConsultationRow, order: ConsultationOrder, now = new Date()) {
  return row.expiresAt > now && row.holderId !== null && row.holderId === order.assigneeId && row.assignmentEventId === order.assignmentEventId && escalationWorkOpen(order) && row.ticket.orderId === order.id && row.ticket.userId === order.userId && row.ticket.expertRequestKey === `store:${order.id}` && row.ticket.storePrimaryTicketId === null
}
export function consultationProjection(row: ConsultationRow, order: ConsultationOrder, userId: number, owner: boolean, now = new Date()): ConsultationView {
  const grant = consultationGrant(row, order, now)
  const pending = row.status === 'REQUESTED'
  const questionSafe = row.questionMessage.internal && row.questionMessage.fromAdmin && row.questionMessage.ticketId === row.ticketId && row.questionMessage.userId === row.requestedById
  const replySafe = row.replyMessage?.internal && row.replyMessage.fromAdmin && row.replyMessage.ticketId === row.ticketId && row.replyMessage.userId === row.consultantId
  return { id: row.id, version: row.version, topic: row.topic as ConsultationView['topic'], status: (pending ? row.expiresAt <= now ? 'EXPIRED' : !grant ? 'OBSOLETE' : row.status : row.status) as ConsultationView['status'],
    question: questionSafe ? richTextToPlain(row.questionMessage.body) : '', answer: replySafe ? richTextToPlain(row.replyMessage!.body) : null,
    consultantName: row.consultant?.name || 'کارشناس', createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), decidedAt: row.decidedAt?.toISOString() || null,
    canAnswer: !owner && row.consultantId === userId && pending && grant && questionSafe && !!richTextToPlain(row.questionMessage.body), canCancel: owner && pending && grant,
  }
}
export async function consultationCandidates(tx: Prisma.TransactionClient, order: ConsultationOrder) {
  if (!escalationWorkOpen(order) || order.assigneeId === null) return []
  const productId = expertProductId(order)
  if (!productId) return []
  const skill = order.expertWork ? expertWorkView(order.expertWork).currentStep?.skill : normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1', tx)).templates.find(row => row.productId === productId)?.steps[0]?.skill
  return (await listEligibleExperts(tx, { productId, skill })).filter(row => row.userId !== order.assigneeId)
}
export async function orderConsultations(tx: Prisma.TransactionClient, req: NextRequest, orderId: number): Promise<OrderConsultationsView> {
  await lockOrderDispatch(tx, orderId)
  const { actor, manager } = await consultationActor(req, tx), order = await consultationOrder(tx, orderId)
  if (!manager && order.assigneeId !== actor.id) throw new StoreError('مشاوره‌های این سفارش در دسترس شما نیست', 403)
  const rows = await tx.storeConsultation.findMany({ where: { ticket: { is: { orderId, userId: order.userId, expertRequestKey: `store:${orderId}`, storePrimaryTicketId: null } } }, select: consultationSelect, orderBy: { id: 'desc' }, take: 8 })
  const canRequest = escalationWorkOpen(order) && order.assigneeId !== null && rows.length < 8
  return { version: 1, canRequest, consultations: rows.map(row => consultationProjection(row, order, actor.id, true)), candidates: canRequest ? (await consultationCandidates(tx, order)).filter(row => row.userId !== actor.id).slice(0, 30).map(row => ({ id: row.userId, name: row.name })) : [] }
}
export async function consultationInbox(tx: Prisma.TransactionClient, req: NextRequest): Promise<ConsultationInboxView> {
  const { actor } = await consultationActor(req, tx)
  const lookup = await tx.storeConsultation.findMany({ where: { consultantId: actor.id, expiresAt: { gt: new Date() }, status: { not: 'CANCELLED' } }, select: { id: true, ticket: { select: { orderId: true } } }, orderBy: { id: 'desc' }, take: 50 })
  const ids = [...new Set(lookup.flatMap(row => row.ticket.orderId ? [row.ticket.orderId] : []))].sort((a,b) => a-b)
  const orders = new Map<number, ConsultationOrder>()
  for (const id of ids) {
    await lockOrderDispatch(tx, id)
    try { orders.set(id, await consultationOrder(tx, id)) } catch (error) { if (!(error instanceof StoreError) || error.status !== 404) throw error }
  }
  // Re-read content/status after the canonical Order locks; never expose a cancelled stale snapshot.
  const now = new Date()
  const rows = await tx.storeConsultation.findMany({ where: { id: { in: lookup.map(row => row.id) }, consultantId: actor.id, expiresAt: { gt: now }, status: { not: 'CANCELLED' } }, select: consultationSelect, orderBy: { id: 'desc' } })
  return { version: 1, consultations: rows.flatMap(row => { const order = orders.get(row.ticket.orderId || 0); return order && consultationGrant(row, order, now) && richTextToPlain(row.questionMessage.body) ? [consultationProjection(row, order, actor.id, false, now)] : [] }) }
}
