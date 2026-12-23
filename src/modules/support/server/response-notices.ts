import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { supportAttention } from '@/modules/notifications/domain/support-notice-copy'
import { activeOperationsStaff, runNoticeTransaction } from '@/modules/notifications/server/operations-recipient'
import { firstResponseAttentionEnd, ticketSlaAttention } from '../domain/ticket-operations'
import { allowedDepartmentSlugs } from './department-access'

export async function runSupportResponseNotices(now = new Date()) {
  if (!await isModuleEnabled('support')) return 0
  // slaDueAt is stored as a UTC timestamp without a time zone.
  const dueUntil = firstResponseAttentionEnd(now).toISOString()
  const rows = await db.$queryRaw<{ id: number; key: string }[]>`
    SELECT t.id, event.key FROM "Ticket" t
    CROSS JOIN LATERAL (
      SELECT 'support-first-response:' || t.id || ':' || (EXTRACT(EPOCH FROM t."slaDueAt") * 1000)::bigint
        || CASE WHEN t."slaDueAt" < ${now.toISOString()}::timestamp THEN ':breached' ELSE ':due' END AS key
    ) event
    WHERE t.status IN ('OPEN', 'PENDING') AND t."firstResponseAt" IS NULL AND t."slaDueAt" <= ${dueUntil}::timestamp
      AND NOT EXISTS (SELECT 1 FROM "UserNotification" n WHERE n."dedupeKey" = event.key)
    ORDER BY t."slaDueAt" DESC, t.id LIMIT 40
  `
  let count = 0
  for (const row of rows) count += await runNoticeTransaction(async tx => {
    if (!await isModuleEnabled('support', tx)) return 0
    const ticket = await tx.ticket.findUnique({ where: { id: row.id },
      select: { status: true, firstResponseAt: true, slaDueAt: true, assignedToId: true, department: true } })
    if (!ticket || !['OPEN', 'PENDING'].includes(ticket.status)) return 0
    const state = ticketSlaAttention(ticket, now)
    if (!state || !ticket.slaDueAt) return 0
    const breached = state === 'BREACHED'
    const key = `support-first-response:${row.id}:${ticket.slaDueAt.getTime()}:${breached ? 'breached' : 'due'}`
    if (key !== row.key || await tx.userNotification.findUnique({ where: { dedupeKey: key }, select: { id: true } })) return 0
    const recipient = await activeOperationsStaff(tx, 'tickets.handle', 'tickets.departments.manage', breached ? null : ticket.assignedToId, async user => {
      const departments = await allowedDepartmentSlugs(user, tx)
      return departments === null || departments.includes(ticket.department)
    })
    if (!recipient) return 0
    await createInboxEvent({ userId: recipient.id, kind: supportAttention.kind, dedupeKey: key, channels: [],
      titleFa: breached ? supportAttention.overdue : supportAttention.due,
      titleEn: breached ? 'Ticket first response is overdue' : 'Ticket first response is due soon', href: `/admin/tickets/${row.id}` }, tx)
    return 1
  })
  return count
}
