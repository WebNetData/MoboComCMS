import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requireAdmin } from '@/modules/identity/server/access'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'
import { invalidateSettingsCache, setSetting } from '@/modules/settings/server'
import {
  adminWidgetLayoutKey, adminWidgetOrder, defaultAdminWidgetOrder, readAdminWidgetLayout, widgetRevisionPattern,
} from '@/modules/account/domain/admin-widget-layout'

function privateResponse(response: Response) {
  response.headers.set('cache-control', 'private, no-store')
  return response
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return privateResponse(err('دسترسی مجاز نیست', 403))
  const row = await db.setting.findUnique({ where: { key: adminWidgetLayoutKey(admin.id) }, select: { value: true } })
  return privateResponse(ok({
    memberId: admin.id,
    ...(row && readAdminWidgetLayout(row.value) || { order: defaultAdminWidgetOrder, revision: null }),
  }))
}

export async function PUT(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return privateResponse(err('درخواست معتبر نیست', 403))
  const admin = await requireAdmin(req)
  if (!admin) return privateResponse(err('دسترسی مجاز نیست', 403))
  if (!(await rateLimitStrict(`admin-dashboard-layout:${admin.id}`, 30, 60_000)).ok) return privateResponse(err('کمی صبر کنید', 429))
  const input = await readJsonObject(req, 1024).catch(() => null)
  if (!input) return privateResponse(err('چیدمان معتبر نیست'))
  const { memberId, revision } = input
  const order = adminWidgetOrder(input.order, true)
  if (!order || (revision !== null && (typeof revision !== 'string' || !widgetRevisionPattern.test(revision)))) {
    return privateResponse(err('چیدمان معتبر نیست'))
  }
  if (memberId !== admin.id) return privateResponse(err('حساب تغییر کرده است', 409, { code: 'ACCOUNT_CHANGED' }))

  const result = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${admin.id} FOR UPDATE`
    if ((await requireAdmin(req, tx))?.id !== admin.id) return { denied: true } as const
    const key = adminWidgetLayoutKey(admin.id)
    const row = await tx.setting.findUnique({ where: { key }, select: { value: true } })
    const existing = row && readAdminWidgetLayout(row.value)
    if ((existing?.revision ?? null) !== revision) return { conflict: true } as const
    const saved = { order, revision: randomUUID() }
    await setSetting(key, JSON.stringify(saved), tx)
    return { saved } as const
  })
  if ('denied' in result) return privateResponse(err('دسترسی مجاز نیست', 403))
  if ('conflict' in result) return privateResponse(err('چیدمان حساب تغییر کرده است', 409, { code: 'LAYOUT_CHANGED' }))
  await invalidateSettingsCache()
  return privateResponse(ok({ memberId: admin.id, ...result.saved }))
}
