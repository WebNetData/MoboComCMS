import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import type { Permission } from '@/modules/identity/rbac'
import type { Prisma } from '@prisma/client'
import { latinDigits } from '@/shared/text/digits'
import { parseIsoDay } from '@/shared/time/jalali'

const MAX_TAKE = 100
const asId = (value: string) => {
  const parsed = Number(value)
  return /^\d+$/.test(value) && parsed > 0 && parsed <= 2_147_483_647 ? parsed : 0
}

function safeMetadata(raw: string) {
  try { return JSON.parse(raw || '{}') }
  catch { return {} }
}

export async function GET(req: NextRequest) {
  const admin = await requirePerm(req, 'audit.view' as Permission)
  if (!admin) return err('forbidden', 403)

  const sp = req.nextUrl.searchParams
  const take = Math.min(asId(sp.get('take') || '') || 50, MAX_TAKE)
  const cursorInput = sp.get('cursor')?.trim() || ''
  const actorInput = latinDigits(sp.get('actorUserId')?.trim() || '')
  const cursor = asId(cursorInput)
  const actorUserId = asId(actorInput)
  if ((cursorInput && cursorInput !== '0' && !cursor) || (actorInput && actorInput !== '0' && !actorUserId)) return err('شناسهٔ واردشده معتبر نیست', 400)
  const action = (sp.get('action') || '').trim().slice(0, 100)
  const targetType = (sp.get('targetType') || '').trim().slice(0, 80)
  const requestId = (sp.get('requestId') || '').trim().slice(0, 160)
  const targetId = (sp.get('targetId') || '').trim().slice(0, 80)
  const fromDay = sp.get('from') || '', toDay = sp.get('to') || ''
  if ((fromDay && !parseIsoDay(fromDay)) || (toDay && !parseIsoDay(toDay)) || (fromDay && toDay && fromDay > toDay)) {
    return err('بازهٔ تاریخ معتبر نیست', 400)
  }
  const from = fromDay ? new Date(`${fromDay}T00:00:00+03:30`) : null
  const until = toDay ? new Date(`${toDay}T00:00:00+03:30`) : null

  const where: Prisma.AuditLogWhereInput = {}
  if (cursor) where.id = { lt: cursor }
  if (actorUserId) where.actorUserId = actorUserId
  if (action) where.action = { contains: action.replace(/[\\%_]/g, '\\$&') }
  if (targetType) where.targetType = targetType
  if (requestId) where.requestId = requestId
  // The events of one item: its kind and its id together.
  if (targetId) where.targetId = targetId
  if (from || until) where.createdAt = { ...(from ? { gte: from } : {}), ...(until ? { lt: new Date(until.getTime() + 86_400_000) } : {}) }

  const rows = await db.auditLog.findMany({
    where,
    orderBy: { id: 'desc' },
    take: take + 1,
  })
  const hasMore = rows.length > take
  const items = rows.slice(0, take).map((row) => ({
    id: row.id,
    actorUserId: row.actorUserId,
    actorEmail: row.actorEmail,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    requestId: row.requestId,
    ip: row.ip,
    metadata: safeMetadata(row.metadata),
    createdAt: row.createdAt,
  }))

  return ok({ items, nextCursor: hasMore ? items.at(-1)?.id || null : null })
}
