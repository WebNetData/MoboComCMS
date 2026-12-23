import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { requireUser } from '@/modules/identity/server/access'
import {
  isDashboardRevision, isDashboardVariant, normalizeDashboardOrder, readDashboardLayout,
} from '@/modules/account/domain/dashboard-layout'

function privateResponse(response: Response) {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function GET(req: NextRequest) {
  const member = await requireUser(req)
  if (!member) return privateResponse(err('وارد شوید', 401))
  const row = await db.user.findFirst({
    where: { id: member.id, status: 'ACTIVE', erasedAt: null }, select: { dashboardLayout: true },
  })
  return privateResponse(row ? ok(readDashboardLayout(member.id, row.dashboardLayout)) : err('وارد شوید', 401))
}

export async function PUT(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) {
    return privateResponse(err('مبدأ درخواست معتبر نیست', 403))
  }
  const member = await requireUser(req)
  if (!member) return privateResponse(err('وارد شوید', 401))
  if (!(await rateLimitStrict(`account-dashboard-layout:${member.id}`, 30, 60_000)).ok) {
    return privateResponse(err('کمی صبر کنید و دوباره تلاش کنید', 429))
  }
  let input: Record<string, unknown>
  try {
    input = await readJsonObject(req, 1024)
  } catch (error) {
    if (error instanceof JsonBodyError) return privateResponse(err(error.message, error.status))
    throw error
  }
  if (!isDashboardVariant(input.variant) || !isDashboardRevision(input.revision)) {
    return privateResponse(err('چیدمان معتبر نیست'))
  }
  const order = normalizeDashboardOrder(input.variant, input.order, true)
  if (!order) return privateResponse(err('چیدمان معتبر نیست'))
  if (input.memberId !== member.id) return privateResponse(err('حساب تغییر کرده است', 409, { code: 'ACCOUNT_CHANGED' }))
  const { variant, revision } = input
  const result = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${member.id} FOR UPDATE`
    if ((await requireUser(req, tx))?.id !== member.id) return { denied: true } as const
    const row = await tx.user.findUniqueOrThrow({ where: { id: member.id }, select: { dashboardLayout: true } })
    const existing = readDashboardLayout(member.id, row.dashboardLayout)
    if (existing.revision !== revision) return { conflict: true } as const
    const saved = { revision: randomUUID(), orders: { ...existing.orders, [variant]: order } }
    await tx.user.update({ where: { id: member.id }, data: { dashboardLayout: JSON.stringify(saved) } })
    return { saved } as const
  })
  if ('denied' in result) return privateResponse(err('وارد شوید', 401))
  if ('conflict' in result) return privateResponse(err('چیدمان در دستگاه دیگری تغییر کرده است', 409, { code: 'LAYOUT_CHANGED' }))
  return privateResponse(ok({ memberId: member.id, ...result.saved }))
}
