import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { EXPERT_FORM_ACCEPTED, serviceOrderTracker } from '@/modules/support/domain/service-order-tracker'
import { findExpertOrderTicketStates } from '@/modules/support/server/expert-order-ticket'

const formKey = (id: number) => `form:${id}` as const

export async function recordFormAcceptance(tx: Prisma.TransactionClient, orderId: number, submissionId: number, userId: number, actorId: number) {
  const order = await tx.order.findFirst({ where: { id: orderId, userId, status: 'PAID' }, select: { id: true } })
  if (!order) return
  const event = { orderId, status: EXPERT_FORM_ACCEPTED, note: formKey(submissionId), visible: false }
  const exists = await tx.orderEvent.findFirst({ where: event, select: { id: true } })
  if (!exists) await tx.orderEvent.create({ data: { ...event, actorId } })
}

type FormWork = { id: number; orderId: number; paidAt: Date; stage: string; stageLabel: string; status: string }
type WorkContext = FormWork & { key: ReturnType<typeof formKey> }

function isPositiveAssignment(metadata: string) {
  try {
    const value: unknown = JSON.parse(metadata)
    return Boolean(value && typeof value === 'object' && 'assigneeId' in value
      && typeof value.assigneeId === 'number' && Number.isSafeInteger(value.assigneeId) && value.assigneeId > 0)
  } catch {
    return false
  }
}

export async function customerFormWorkTrackers(userId: number, rows: FormWork[]) {
  if (!rows.length) return new Map<number, ReturnType<typeof serviceOrderTracker>>()
  const orders = await db.order.findMany({
    where: { id: { in: rows.map(row => row.orderId) }, userId, status: { in: ['PAID', 'REFUNDED'] } },
    select: { id: true, status: true },
  })
  const statusByOrder = new Map(orders.map(order => [order.id, order.status]))
  const work: WorkContext[] = rows.filter(row => statusByOrder.has(row.orderId)).map(row => ({ ...row, key: formKey(row.id) }))
  if (!work.length) return new Map<number, ReturnType<typeof serviceOrderTracker>>()
  const [tickets, marks, audits] = await Promise.all([
    findExpertOrderTicketStates(db, userId, work),
    db.orderEvent.findMany({
      where: { orderId: { in: work.map(row => row.orderId) }, status: EXPERT_FORM_ACCEPTED, note: { in: work.map(row => row.key) }, visible: false },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { orderId: true, note: true, createdAt: true },
    }),
    db.auditLog.findMany({
      where: { action: 'forms.submission_assign', targetType: 'form_submission', targetId: { in: work.map(row => String(row.id)) } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { targetId: true, createdAt: true, metadata: true },
    }),
  ])
  const accepted = new Map(marks.map(mark => [`${mark.orderId}:${mark.note}`, mark.createdAt]))
  const currentWork = new Map(work.map(item => [String(item.id), item]))
  for (const audit of audits) {
    const row = currentWork.get(audit.targetId)
    if (!row || audit.createdAt < row.paidAt || !isPositiveAssignment(audit.metadata)) continue
    const key = `${row.orderId}:${row.key}`
    const mark = accepted.get(key)
    if (!mark || audit.createdAt < mark) accepted.set(key, audit.createdAt)
  }
  return new Map(work.map(row => {
    const refunded = statusByOrder.get(row.orderId) === 'REFUNDED'
    const active = !refunded && row.status !== 'ARCHIVED' && !['', 'DONE', 'REJECTED'].includes(row.stage)
    const stage = refunded ? 'بازپرداخت شد' : row.status === 'ARCHIVED' && !['DONE', 'REJECTED'].includes(row.stage) ? 'بایگانی شد' : row.stageLabel || 'ثبت‌شده'
    return [row.id, serviceOrderTracker(stage, accepted.get(`${row.orderId}:${row.key}`) ?? null, tickets.get(row.key), active)]
  }))
}
