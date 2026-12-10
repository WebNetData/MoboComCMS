import { NextRequest } from 'next/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { db } from '@/platform/database/prisma'
import type { Permission } from '@/modules/identity/rbac'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { richTextToPlain, sanitizeMessage } from '@/shared/content/sanitize'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { auditAdmin } from '@/platform/audit/server'
import { HELD_BY_ANOTHER, allowedDepartmentSlugs, canHandleTicket, heldByAnother, managesTickets } from '@/modules/support/server/department-access'
import { firstResponseAttentionEnd, ticketSlaAttention, ticketSlaState } from '@/modules/support/domain/ticket-operations'
import { parsePermissions } from '@/modules/identity/rbac'
import { canHandleDepartment } from '@/modules/support/domain/department-config'
import { TICKET_CHANGED, ticketWorkflowSelect, ticketWorkflowWhere } from '@/modules/support/server/ticket-workflow'
import { recordExpertWorkWait } from '@/modules/support/server/expert-work-wait'
import { readSlaDeskFilters } from '@/modules/support/domain/sla-desk'
import type { Prisma } from '@prisma/client'
import { containsLiteral } from '@/shared/text/search'

export async function GET(req: NextRequest) {
  const admin = await requirePerm(req, 'tickets.handle' as Permission)
  if (!admin) return err('forbidden', 403)
  const allowed = await allowedDepartmentSlugs(admin)
  if (req.nextUrl.searchParams.get('view') === 'staff') {
    const [staff, departments] = await Promise.all([
      db.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true, name: true, email: true, roleId: true, roleRef: { select: { permissions: true } } }, orderBy: { id: 'asc' } }),
      db.ticketDepartment.findMany({ select: { slug: true, roleIds: true } }),
    ])
    return ok(staff.filter(person => person.roleId == null || parsePermissions(person.roleRef?.permissions || '').includes('tickets.handle')).map(person => ({
      id: person.id, name: person.name || person.email,
      departments: person.roleId == null ? null : departments.filter(department => canHandleDepartment({ role: 'ADMIN', roleId: person.roleId, permissions: parsePermissions(person.roleRef?.permissions || '') }, department)).map(department => department.slug),
    })))
  }
  const now = new Date()
  const desk = req.nextUrl.searchParams.get('view') === 'sla-desk'
  const filters = desk ? readSlaDeskFilters(req.nextUrl.searchParams) : null
  if (desk && !filters) return err('فیلتر مهلت تیکت معتبر نیست', 422)
  const attention = desk || req.nextUrl.searchParams.get('sla') === 'attention'
  const end = firstResponseAttentionEnd(now)
  const departmentScope: Prisma.TicketWhereInput = allowed === null ? {} : { department: { in: allowed } }
  const search = filters?.query ? { contains: containsLiteral(filters.query), mode: 'insensitive' as const } : undefined
  const base: Prisma.TicketWhereInput = { AND: [departmentScope,
    ...(attention ? [{ firstResponseAt: null, status: { not: 'CLOSED' }, slaDueAt: { lte: end } }] : []),
    ...(filters?.department && filters.department !== 'ALL' ? [{ department: filters.department }] : []),
    ...(filters?.status && filters.status !== 'ALL' ? [{ status: filters.status }] : []),
    ...(filters?.owner === 'mine' ? [{ assignedToId: admin.id }] : filters?.owner === 'unassigned' ? [{ assignedToId: null }] : []),
    ...(filters && search ? [{ OR: [
      ...(filters.ticketId ? [{ id: filters.ticketId }] : []),
      { subject: search },
      { user: { is: { OR: [{ name: search }, { email: search }] } } },
    ] }] : []),
  ] }
  const overdue: Prisma.TicketWhereInput = { AND: [base, { slaDueAt: { lt: now } }] }
  const soon: Prisma.TicketWhereInput = { AND: [base, { slaDueAt: { gte: now } }] }
  const where = filters?.window === 'overdue' ? overdue : filters?.window === 'soon' ? soon : base
  const size = 40
  const ticketRows = db.ticket.findMany({
    where,
    include: { user: { select: { email: true, name: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    orderBy: attention ? [{ slaDueAt: 'asc' }, { id: 'asc' }] : { updatedAt: 'desc' },
    skip: filters ? (filters.page - 1) * size : undefined, take: filters ? size : 200,
  })
  const departmentRows = db.ticketDepartment.findMany({ where: allowed === null ? undefined : { slug: { in: allowed } }, select: { slug: true, nameFa: true, nameEn: true } })
  const [tickets, departments, overdueCount, soonCount] = filters ? await db.$transaction([
    ticketRows, departmentRows, db.ticket.count({ where: overdue }), db.ticket.count({ where: soon }),
  ], process.env.DATABASE_URL?.startsWith('file:') ? undefined : { isolationLevel: 'RepeatableRead' })
    : [...await Promise.all([ticketRows, departmentRows]), 0, 0] as const
  const names = new Map(departments.map(d => [d.slug, { fa: d.nameFa, en: d.nameEn }]))
  const rows = tickets.map((t) => ({
      id: t.id,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      assignedToId: t.assignedToId,
      slaDueAt: t.slaDueAt,
      sla: ticketSlaState(t, now),
      slaAttention: ticketSlaAttention(t, now),
      department: t.department,
      departmentName: names.get(t.department) || { fa: t.department, en: t.department },
      subscriptionId: t.subscriptionId,
      productId: t.productId,
      user: t.user.email,
      userName: t.user.name,
      lastMessage: richTextToPlain(t.messages[0]?.body || '', 120),
      updatedAt: t.updatedAt,
    }))
  if (!filters) return ok(rows)
  const total = filters.window === 'overdue' ? overdueCount : filters.window === 'soon' ? soonCount : overdueCount + soonCount
  const availableDepartments = new Map([...names, ...rows.filter(row => !names.has(row.department)).map(row => [row.department, row.departmentName] as const)])
  return Response.json({ rows, page: filters.page, total, hasMore: filters.page * size < total, overdueCount, soonCount, departments: [...availableDepartments] },
    { headers: { 'cache-control': 'private, no-store' } })
}

export async function PATCH(req: NextRequest) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('درخواست باید از همین سایت ارسال شود', 403)
  const admin = await requirePerm(req, 'tickets.handle' as Permission)
  if (!admin) return err('forbidden', 403)
  const b = await req.json().catch(() => null)
  const id = Number(b?.id)
  const status = b?.status
  const hasAssignment = Object.prototype.hasOwnProperty.call(b || {}, 'assignedToId')
  if (!Number.isSafeInteger(id) || id <= 0 || (status === undefined && !hasAssignment) || (status !== undefined && !['OPEN', 'PENDING', 'CLOSED'].includes(status))) return err('invalid input')
  const existing = await db.ticket.findUnique({ where: { id }, select: ticketWorkflowSelect })
  if (!existing) return err('not found', 404)
  if (!await canHandleTicket(admin, existing.department)) return err('forbidden', 403)
  if (heldByAnother(admin, existing.assignedToId)) return err(HELD_BY_ANOTHER, 403)
  // Giving a ticket to a colleague is a manager's decision; anybody may take one nobody holds, or let go of their own.
  if (hasAssignment && !managesTickets(admin) && b.assignedToId != null && Number(b.assignedToId) !== admin.id) return err('سپردن تیکت به همکار دیگر با مدیر دپارتمان‌ها است', 403)
  if (status === 'PENDING' && (!existing.lastStaffAt || (existing.lastCustomerAt && existing.lastStaffAt < existing.lastCustomerAt))) return err('reply to the customer before marking the ticket answered', 400)
  let assignedToId: number | null | undefined
  if (hasAssignment) {
    assignedToId = b.assignedToId == null ? null : Number(b.assignedToId)
    if (assignedToId !== null) {
      if (!Number.isSafeInteger(assignedToId) || assignedToId <= 0) return err('invalid assignee')
      const staff = await db.user.findUnique({ where: { id: assignedToId }, include: { roleRef: true } })
      if (!staff || staff.status !== 'ACTIVE' || staff.role !== 'ADMIN' || (staff.roleId != null && !parsePermissions(staff.roleRef?.permissions || '').includes('tickets.handle')) || !await canHandleTicket({ id: staff.id, email: staff.email, role: staff.role, roleId: staff.roleId, permissions: staff.roleId == null ? null : parsePermissions(staff.roleRef?.permissions || '') }, existing.department)) return err('assignee cannot handle this department', 403)
    }
  }
  const count = await db.$transaction(async tx => {
    const now = new Date()
    const claim = await tx.ticket.updateMany({
      where: { ...ticketWorkflowWhere(existing), storePrimaryTicketId: null },
      data: {
        ...(status ? { status, closedAt: status === 'CLOSED' ? (existing.status === 'CLOSED' ? existing.closedAt : null) ?? now : null } : {}),
        ...(hasAssignment ? { assignedToId } : {}),
      },
    })
    if (claim.count && status) await recordExpertWorkWait(tx, existing, status, now, admin.id)
    return claim.count
  })
  if (!count) return err(TICKET_CHANGED, 409, { code: 'TICKET_CHANGED' })
  return ok({ id, status: status ?? existing.status, assignedToId: assignedToId === undefined ? existing.assignedToId : assignedToId })
}

/**
 * POST /api/admin/tickets — a member of staff opens a ticket to ask a customer for a missing detail
 * or to complete an action. The customer sees it among their own tickets, already answered
 * by support and waiting for them, and is told in their inbox.
 */
export async function POST(req: NextRequest) {
  const staff = await requirePerm(req, 'tickets.handle' as Permission)
  if (!staff) return err('forbidden', 403)
  const b = await req.json().catch(() => null)
  const subject = String(b?.subject || '').trim()
  const message = sanitizeMessage(String(b?.message || '').trim())
  const priority = ['low', 'normal', 'high'].includes(b?.priority) ? b.priority : 'normal'
  const department = String(b?.department || 'GENERAL')
  if (!subject || !richTextToPlain(message)) return err('موضوع و متن پیام الزامی است')
  if (subject.length > 200 || message.length > 12000) return err('پیام بیش از حد طولانی است')
  const departmentConfig = await db.ticketDepartment.findUnique({ where: { slug: department } })
  if (!departmentConfig?.active) return err('یک دپارتمان فعال انتخاب کنید')
  // A department that hangs a ticket on a subscription or a purchase cannot be opened from here without one.
  if (departmentConfig.requiresSubscription || departmentConfig.requiresProduct) return err('این دپارتمان به یک سرویس یا خرید وصل است؛ دپارتمان عمومی را انتخاب کنید')
  if (!await canHandleTicket(staff, department)) return err('forbidden', 403)

  // The customer, by account number, or by the exact e-mail or phone of the account.
  const raw = String(b?.user ?? '').trim()
  if (!raw) return err('کاربر را مشخص کنید')
  const digits = raw.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[\s-]/g, '')
  const phone = /^(\+98|0098|0)?9\d{9}$/.test(digits) ? `+98${digits.replace(/^(\+98|0098|0)/, '')}` : ''
  const found = await db.user.findMany({
    where: { OR: [...(/^\d{1,9}$/.test(digits) && !phone ? [{ id: Number(digits) }] : []), ...(raw.includes('@') ? [{ email: raw.toLowerCase() }] : []), ...(phone ? [{ phone }, { phone: `0${phone.slice(3)}` }] : [])] },
    select: { id: true, name: true, email: true, status: true }, take: 2,
  })
  if (found.length !== 1) return err(found.length ? 'بیش از یک کاربر با این مشخصات پیدا شد؛ شناسهٔ کاربر را وارد کنید' : 'کاربری با این مشخصات پیدا نشد', 404)
  const customer = found[0]
  if (customer.status !== 'ACTIVE') return err('این حساب فعال نیست', 409)

  const now = new Date()
  const ticket = await db.ticket.create({
    data: {
      userId: customer.id, subject, priority, department, status: 'PENDING', customFields: '{}',
      assignedToId: staff.id, firstResponseAt: now, lastStaffAt: now, slaDueAt: null,
      messages: { create: { userId: staff.id, fromAdmin: true, body: message } },
    },
    select: { id: true },
  })
  await createInboxEvent({
    userId: customer.id, kind: 'TICKET_REPLY', dedupeKey: `ticket:${ticket.id}:opened-by-staff`,
    titleEn: 'Support sent you a message', titleFa: 'پشتیبانی برای شما پیامی فرستاد',
    bodyEn: `Ticket #${ticket.id}: ${subject}`, bodyFa: `تیکت شمارهٔ ${ticket.id}: ${subject}`,
    href: `/dashboard/tickets/${ticket.id}`,
  }).catch(() => {})
  await auditAdmin({ req, actor: staff, action: 'ticket.open_for_customer', targetType: 'Ticket', targetId: ticket.id, metadata: { userId: customer.id, department } })
  return ok({ id: ticket.id, user: { id: customer.id, name: customer.name, email: customer.email } })
}
