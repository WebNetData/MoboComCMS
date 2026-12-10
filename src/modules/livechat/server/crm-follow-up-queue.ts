import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { containsLiteral } from '@/shared/text/search'
import type { AuthedUser } from '@/modules/identity/server/access'
import { tehranDay } from '@/shared/time/day'
import type { FollowUpCounts, FollowUpQueue, FollowUpQueueItem, FollowUpQueueQuery } from '@/modules/livechat/domain/crm-follow-up-queue'
import { ChatError } from '@/modules/livechat/domain/livechat'
import { crmFollowUpCustomer, followUpAssignees, mayManageFollowUps } from '@/modules/livechat/server/crm-follow-ups'

import { followUpSource } from './crm-follow-up-source'
import type { FollowUpStatus } from '@/modules/livechat/domain/crm-follow-ups'

const PAGE_SIZE = 20
const open = { status: 'OPEN', user: crmFollowUpCustomer }

const dateWhere = (today: string) => ({
  overdue: { lt: today },
  today,
  upcoming: { gt: today },
})

async function countDue(where: Prisma.CrmFollowUpWhereInput, today: string): Promise<FollowUpCounts> {
  const dueDay = dateWhere(today)
  const [overdue, todayCount, upcoming] = await Promise.all([
    db.crmFollowUp.count({ where: { AND: [where, { dueDay: dueDay.overdue }] } }),
    db.crmFollowUp.count({ where: { AND: [where, { dueDay: dueDay.today }] } }),
    db.crmFollowUp.count({ where: { AND: [where, { dueDay: dueDay.upcoming }] } }),
  ])
  return { overdue, today: todayCount, upcoming }
}

async function readItems(where: Prisma.CrmFollowUpWhereInput, take: number, actor: AuthedUser, skip = 0, sort?: FollowUpQueueQuery['sort']): Promise<FollowUpQueueItem[]> {
  const rows = await db.crmFollowUp.findMany({
    where, take, skip, orderBy: sort === 'recent' ? [{ updatedAt: 'desc' }, { id: 'desc' }] : [{ dueDay: 'asc' }, { id: 'asc' }],
    select: {
      sourceKind: true, sourceId: true,
      id: true, title: true, userId: true, version: true, status: true, dueDay: true, updatedAt: true, assigneeId: true,
      user: { select: { name: true } }, assignee: { select: { name: true } },
      opportunity: { select: { id: true, assigneeId: true } },
    },
  })
  return Promise.all(rows.map(async ({ id, title, userId, version, status, dueDay, updatedAt, assigneeId, user, assignee, opportunity, sourceKind, sourceId }) => {
    const source = sourceKind ? await followUpSource(userId, sourceKind, sourceId, actor) : undefined
    return {
      id, title: !sourceKind || source ? title : 'پیگیری مرتبط با فعالیت مشتری', customerId: userId, customerName: user.name || `مشتری ${userId}`, version, status: status as FollowUpStatus, dueDay, updatedAt: updatedAt.toISOString(),
      assigneeId, assigneeName: assignee?.name || (assigneeId ? `همکار ${assigneeId}` : ''),
      opportunityId: opportunity && (mayManageFollowUps(actor) || opportunity.assigneeId === actor.id) ? opportunity.id : null,
      ...(sourceKind ? { contextual: true, source } : {}),
    }
  }))
}

export async function followUpWorkdesk(actor: AuthedUser) {
  const today = tehranDay()
  const where = { ...open, assigneeId: actor.id }
  const [counts, items] = await Promise.all([countDue(where, today), readItems(where, 5, actor)])
  return { counts, items, today }
}

export async function listFollowUpQueue(actor: AuthedUser, query: FollowUpQueueQuery): Promise<FollowUpQueue> {
  const canManage = mayManageFollowUps(actor)
  if (!canManage && query.scope !== 'mine') throw new ChatError('برای مشاهدهٔ پیگیری همکاران دسترسی ندارید', 403)

  const today = tehranDay()
  const staff = canManage ? await followUpAssignees() : []
  if (typeof query.scope === 'number' && !staff.some(person => person.id === query.scope)) throw new ChatError('مسئول انتخاب‌شده معتبر نیست', 400)
  const where: Prisma.CrmFollowUpWhereInput = {
    ...open,
    status: query.status ?? 'OPEN',
    ...(query.scope === 'all' ? {} : { assigneeId: query.scope === 'mine' ? actor.id : query.scope === 'unassigned' ? null : query.scope }),
    ...(query.from || query.to ? { dueDay: { gte: query.from, lte: query.to } } : {}),
    ...(query.query ? { OR: [
      ...(query.taskId ? [{ id: query.taskId }] : []),
      { user: { is: { name: { contains: containsLiteral(query.query), mode: 'insensitive' } } } },
    ] } : {}),
  }
  const counts = await countDue(where, today)
  const total = query.bucket === 'all' ? counts.overdue + counts.today + counts.upcoming : counts[query.bucket]
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(query.page, pageCount)
  const items = total ? await readItems({
    AND: [where, ...(query.bucket === 'all' ? [] : [{ dueDay: dateWhere(today)[query.bucket] }])],
  }, PAGE_SIZE, actor, (page - 1) * PAGE_SIZE, query.sort) : []
  return { items, counts, today, page, pageCount, staff, canManage }
}
