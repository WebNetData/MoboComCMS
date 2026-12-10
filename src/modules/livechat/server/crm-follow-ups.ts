import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { parsePermissions } from '@/modules/identity/rbac'
import { adminNeedsTwoFactor, currentAdminHasPermission, requireAdmin, resolveCurrentUser, type AuthedUser } from '@/modules/identity/server/access'
import { tehranDay } from '@/shared/time/day'
import { CRM_PERMISSIONS } from '@/modules/livechat/domain/crm-desk'
import { type FollowUpList, type FollowUpStatus, validFollowUpDay, validFollowUpId } from '@/modules/livechat/domain/crm-follow-ups'
import { ChatError } from '@/modules/livechat/domain/livechat'
import { currentOpportunityActor } from './crm-opportunities/access'
import { followUpSource } from './crm-follow-up-source'
import { queueOpportunityFollowUpReminder } from './crm-opportunity-reminders'

export const mayManageFollowUps = (actor: AuthedUser) => actor.roleId == null || Boolean(actor.permissions?.includes('users.manage'))
const eligible = (staff: { roleId: number | null; roleRef: { permissions: string } | null }) =>
  staff.roleId == null || parsePermissions(staff.roleRef?.permissions || '').some(permission => CRM_PERMISSIONS.includes(permission))
const mayCancelUnlinked = (actor: AuthedUser, assigneeId: number | null) => actor.roleId == null || actor.id === assigneeId
export const crmFollowUpCustomer = { role: { not: 'ADMIN' }, erasedAt: null }
const customerWhere = (id: number) => ({ ...crmFollowUpCustomer, id })
const activeStaff = { role: 'ADMIN', status: 'ACTIVE', erasedAt: null }
const staffSelect = { id: true, name: true, roleId: true, roleRef: { select: { permissions: true } } } as const

export async function followUpAssignees() {
  const staff = await db.user.findMany({ where: activeStaff, select: staffSelect, orderBy: [{ name: 'asc' }, { id: 'asc' }] })
  return staff.filter(eligible).map(row => ({ id: row.id, name: row.name || `همکار ${row.id}` }))
}

export async function listFollowUps(userId: number, actor: AuthedUser, focusId?: number): Promise<FollowUpList> {
  const customer = await db.user.findFirst({ where: customerWhere(userId), select: { id: true } })
  if (!customer) throw new ChatError('مشتری پیدا نشد', 404)
  const manager = mayManageFollowUps(actor)
  const where = { userId, user: customerWhere(userId) }
  const include = { assignee: { select: { name: true } } } as const
  const [open, closed, staff, focused] = await Promise.all([
    db.crmFollowUp.findMany({ where: { ...where, status: 'OPEN' }, orderBy: [{ dueDay: 'asc' }, { id: 'asc' }], include, take: 51 }),
    db.crmFollowUp.findMany({ where: { ...where, status: { not: 'OPEN' } }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], include, take: 21 }),
    manager ? followUpAssignees() : [],
    focusId ? db.crmFollowUp.findFirst({ where: { ...where, id: focusId, ...(manager ? {} : { assigneeId: actor.id }) }, include }) : null,
  ])
  const rows = [...open.slice(0, 50), ...closed.slice(0, 20)]
  if (focused && !rows.some(row => row.id === focused.id)) rows.push(focused)
  return {
    rows: await Promise.all(rows.map(async row => {
      const contextual = row.sourceKind !== null
      const source = contextual ? await followUpSource(userId, row.sourceKind, row.sourceId, actor) : undefined
      return {
        id: row.id, title: !contextual || source ? row.title : 'پیگیری مرتبط با فعالیت مشتری', dueDay: row.dueDay, status: row.status as FollowUpStatus, version: row.version,
        assigneeId: row.assigneeId, assigneeName: row.assignee?.name || (row.assigneeId ? `همکار ${row.assigneeId}` : ''),
        mayEdit: row.status === 'OPEN' && (!contextual || Boolean(source)) && (manager || row.assigneeId === actor.id),
        ...(contextual ? { contextual, source, ...(!source && row.status === 'OPEN' && mayCancelUnlinked(actor, row.assigneeId) ? { mayCancel: true } : {}), ...(source && row.result ? { result: row.result } : {}) } : {}),
      }
    })),
    staff,
    ownId: actor.id, mayAssign: manager, today: tehranDay(), hasMore: open.length > 50 || closed.length > 20,
  }
}

function taskFields(input: Record<string, unknown>) {
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (!title || title.length > 160) throw new ChatError('عنوان پیگیری باید بین ۱ تا ۱۶۰ نویسه باشد')
  if (!validFollowUpDay(input.dueDay)) throw new ChatError('موعد پیگیری معتبر نیست')
  return { title, dueDay: input.dueDay }
}

export async function assigneeFor(tx: Prisma.TransactionClient, actor: AuthedUser, id: unknown) {
  if (!validFollowUpId(id)) throw new ChatError('مسئول پیگیری معتبر نیست')
  if (id !== actor.id && !mayManageFollowUps(actor)) throw new ChatError('برای واگذاری به همکار دسترسی ندارید', 403)
  const staff = await tx.user.findFirst({ where: { ...activeStaff, id }, select: staffSelect })
  if (!staff || !eligible(staff)) throw new ChatError('مسئول انتخاب‌شده دسترسی فعال به پروندهٔ مشتری ندارد', 409)
  return staff.id
}

async function requireSourceAssignee(tx: Prisma.TransactionClient, userId: number, kind: unknown, sourceId: unknown, assigneeId: number) {
  const assignee = await resolveCurrentUser(assigneeId, Date.now(), tx)
  if (!assignee || await adminNeedsTwoFactor(assignee, tx) || !await followUpSource(userId, kind, sourceId, assignee, tx)) {
    throw new ChatError('مسئول انتخاب‌شده به فعالیت اصلی دسترسی ندارد', 422)
  }
}

export async function saveFollowUp(req: NextRequest, viewer: AuthedUser, userId: number, input: Record<string, unknown>, create: boolean) {
  const linkedId = create
    ? input.opportunityId
    : validFollowUpId(input.id)
      ? (await db.crmFollowUp.findFirst({ where: { id: input.id, userId }, select: { opportunityId: true } }))?.opportunityId
      : null
  if (linkedId != null && !validFollowUpId(linkedId)) throw new ChatError('شناسهٔ فرصت معتبر نیست')
  const initialOpportunity = linkedId
    ? await db.crmOpportunity.findFirst({ where: { id: linkedId, userId }, select: { assigneeId: true } })
    : null
  return db.$transaction(async tx => {
    // Match the account erasure lock on both sides of a new assignment.
    if (!process.env.DATABASE_URL?.startsWith('file:')) {
      const ids = [...new Set([userId, viewer.id, ...(validFollowUpId(input.assigneeId) ? [input.assigneeId] : []), ...(initialOpportunity?.assigneeId ? [initialOpportunity.assigneeId] : [])])]
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "User" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`)
      if (linkedId) await tx.$queryRaw(Prisma.sql`SELECT id FROM "CrmOpportunity" WHERE id = ${linkedId} FOR UPDATE`)
    }
    if (!await tx.user.findFirst({ where: customerWhere(userId), select: { id: true } })) throw new ChatError('مشتری پیدا نشد', 404)
    const actor = linkedId ? await currentOpportunityActor(req, tx, viewer.id) : await requireAdmin(req, tx)
    if (!actor || actor.id !== viewer.id || !CRM_PERMISSIONS.some(permission => currentAdminHasPermission(actor, permission))) throw new ChatError('دسترسی پیگیری تغییر کرده است', 403)
    let opportunity: { id: number; assigneeId: number | null; stage: string } | null = null
    if (linkedId) {
      opportunity = await tx.crmOpportunity.findFirst({ where: { id: linkedId, userId }, select: { id: true, assigneeId: true, stage: true } })
      if (!opportunity || opportunity.assigneeId !== initialOpportunity?.assigneeId) throw new ChatError('فرصت تغییر کرده است. صفحه را تازه کنید', 409)
      if (create && !mayManageFollowUps(actor) && opportunity.assigneeId !== actor.id) throw new ChatError('برای پیگیری این فرصت دسترسی ندارید', 403)
      if (opportunity.stage === 'WON' || opportunity.stage === 'LOST') throw new ChatError('فرصت بسته شده است', 409)
    }
    if (create) {
      const fields = taskFields(input)
      if (fields.dueDay < tehranDay()) throw new ChatError('موعد پیگیری تازه نمی‌تواند در گذشته باشد')
      const assigneeId = await assigneeFor(tx, actor, input.assigneeId ?? opportunity?.assigneeId ?? actor.id)
      const contextual = input.sourceKind != null || input.sourceId != null
      const source = contextual ? await followUpSource(userId, input.sourceKind, input.sourceId, actor, tx) : undefined
      if (contextual && (!source || opportunity)) throw new ChatError('فعالیت انتخاب‌شده در این پرونده در دسترس نیست', 422)
      if (source) await requireSourceAssignee(tx, userId, source.kind, source.id, assigneeId)
      const row = await tx.crmFollowUp.create({ data: { ...fields, userId, assigneeId, createdById: actor.id, opportunityId: opportunity?.id, sourceKind: source?.kind, sourceId: source?.id }, select: { id: true, version: true } })
      if (opportunity) await queueOpportunityFollowUpReminder(tx, { ...row, dueDay: fields.dueDay })
      await auditAdminStrict({ req, actor, action: 'crm.follow_up.create', targetType: 'user', targetId: userId, metadata: { followUpId: row.id, assigneeId } }, tx)
      return row
    }
    if (!validFollowUpId(input.id) || !validFollowUpId(input.version)) throw new ChatError('شناسه یا نسخهٔ پیگیری معتبر نیست')
    const row = await tx.crmFollowUp.findFirst({ where: { id: input.id, userId } })
    if (!row) throw new ChatError('پیگیری پیدا نشد', 404)
    if (row.opportunityId !== (linkedId ?? null)) throw new ChatError('پیگیری تغییر کرده است. فهرست را تازه کنید', 409)
    if (row.assigneeId !== actor.id && !mayManageFollowUps(actor)) throw new ChatError('تنها مسئول یا مدیر کاربران می‌تواند این پیگیری را تغییر دهد', 403)
    if (row.version !== input.version || row.status !== 'OPEN') throw new ChatError('پیگیری تغییر کرده است. فهرست را تازه کنید', 409)

    const status = input.status ?? 'OPEN'
    if (status !== 'OPEN' && status !== 'DONE' && status !== 'CANCELLED') throw new ChatError('وضعیت پیگیری معتبر نیست')
    const fields = status === 'OPEN' ? taskFields(input) : { title: row.title, dueDay: row.dueDay }
    const assigneeId = status === 'OPEN' && input.assigneeId != null && input.assigneeId !== row.assigneeId
      ? await assigneeFor(tx, actor, input.assigneeId)
      : row.assigneeId
    if (row.sourceKind && !(status === 'CANCELLED' && mayCancelUnlinked(actor, row.assigneeId)) && !await followUpSource(userId, row.sourceKind, row.sourceId, actor, tx)) throw new ChatError('فعالیت اصلی در محدودهٔ دسترسی شما نیست', 403)
    if (row.sourceKind && assigneeId && assigneeId !== row.assigneeId) await requireSourceAssignee(tx, userId, row.sourceKind, row.sourceId, assigneeId)
    const result = row.sourceKind && status === 'DONE' && typeof input.result === 'string' ? input.result.trim() : ''
    if (row.sourceKind && status === 'DONE' && (!result || result.length > 1000)) throw new ChatError('نتیجهٔ پیگیری باید بین ۱ تا ۱۰۰۰ نویسه باشد', 422)
    const changed = await tx.crmFollowUp.updateMany({
      where: { id: row.id, userId, status: 'OPEN', version: row.version, assigneeId: row.assigneeId },
      data: { ...fields, status, assigneeId, result, version: { increment: 1 } },
    })
    if (changed.count !== 1) throw new ChatError('پیگیری تغییر کرده است. فهرست را تازه کنید', 409)
    if (row.opportunityId && status === 'OPEN') await queueOpportunityFollowUpReminder(tx, { id: row.id, version: row.version + 1, dueDay: fields.dueDay })
    await auditAdminStrict({ req, actor, action: 'crm.follow_up.update', targetType: 'user', targetId: userId, metadata: { followUpId: row.id, status, assigneeId, version: row.version + 1 } }, tx)
    return { id: row.id, version: row.version + 1 }
  })
}
