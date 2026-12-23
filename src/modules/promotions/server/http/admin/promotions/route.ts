import { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdmin } from '@/platform/audit/server'
import { legacyNumber, normalizeCurrency, toMinor, BASE_CURRENCY } from '@/shared/money'
import { promotionCode } from '@/modules/promotions/server/promotions'

/**
 * Discount codes have their own permission (promotions.manage, owner 2026-11-13): a store manager makes store and
 * counter codes without holding the VPN plans. plans.manage, their only key until then, still opens them.
 */
const promotionsAdmin = async (req: NextRequest) => await requirePerm(req, 'promotions.manage') || await requirePerm(req, 'plans.manage')

function parseDate(value: unknown) {
  if (value == null || value === '') return null
  const date = new Date(String(value))
  if (!Number.isFinite(date.getTime())) throw Error('invalid date')
  return date
}

function parseInput(body: any, fallbackChannel = 'ONLINE') {
  const code = promotionCode(body?.code)
  const salesChannel = String(body?.salesChannel ?? fallbackChannel)
  if (!['ONLINE', 'COUNTER', 'BOTH'].includes(salesChannel)) throw Error('invalid sales channel')
  const kind = body?.kind === 'FIXED' ? 'FIXED' : 'PERCENT'
  const currency = normalizeCurrency(String(body?.currency || BASE_CURRENCY))
  const value = Number(body?.value)
  const maxUses = Number(body?.maxUses ?? 0)
  const perUserLimit = Number(body?.perUserLimit ?? 1)
  const planId = body?.planId ? Number(body.planId) : null
  const membershipPlanId = body?.membershipPlanId ? Number(body.membershipPlanId) || null : null
  const startsAt = parseDate(body?.startsAt)
  const endsAt = parseDate(body?.endsAt)
  if (!/^[A-Z0-9_-]{3,32}$/.test(code) || !Number.isFinite(value) || value <= 0 || kind === 'PERCENT' && value > 100 || !Number.isSafeInteger(maxUses) || maxUses < 0 || !Number.isSafeInteger(perUserLimit) || perUserLimit < 1 || perUserLimit > 10 || planId !== null && (!Number.isSafeInteger(planId) || planId <= 0) || startsAt && endsAt && endsAt <= startsAt) throw Error('invalid promotion')
  const amountMinor = kind === 'FIXED' ? toMinor(value, currency) : 0n
  const minSubtotalMinor = toMinor(body?.minSubtotal || 0, currency)
  if (amountMinor < 0n || minSubtotalMinor < 0n || amountMinor > 9_000_000_000_000n || minSubtotalMinor > 9_000_000_000_000n) throw Error('invalid amount')
  return { code, salesChannel, active: body?.active !== false, membersOnly: body?.membersOnly === true, kind, percentBps: kind === 'PERCENT' ? Math.round(value * 100) : 0, amountMinor, currency, planId, membershipPlanId, minSubtotalMinor, maxUses, perUserLimit, startsAt, endsAt }
}

export async function GET(req: NextRequest) {
  if (!await promotionsAdmin(req)) return err('forbidden', 403)
  const params = req.nextUrl.searchParams
  const paged = ['q', 'timing', 'channel', 'kind', 'page'].some((key) => params.has(key))
  const now = new Date()
  const where: Prisma.PromotionWhereInput = { clubPrizeEntryId: null }
  const q = promotionCode(params.get('q')).slice(0, 32).replace(/[\\%_]/g, '\\$&')
  if (q) where.code = { contains: q, mode: 'insensitive' }
  const channel = params.get('channel')
  if (channel === 'ONLINE' || channel === 'COUNTER' || channel === 'BOTH') where.salesChannel = channel
  const kind = params.get('kind')
  if (kind === 'FIXED' || kind === 'PERCENT') where.kind = kind
  const timing = params.get('timing')
  const unexpired = { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }
  if (timing === 'OFF') where.active = false
  if (timing === 'SCHEDULED') Object.assign(where, { active: true, startsAt: { gt: now }, AND: [unexpired] })
  if (timing === 'CURRENT') Object.assign(where, { active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, unexpired] })
  if (timing === 'ENDED') Object.assign(where, { active: true, endsAt: { lte: now } })
  const orderBy = { id: 'desc' as const }
  const list = paged ? db.$transaction(async (tx) => {
    const size = 25
    const total = await tx.promotion.count({ where })
    const pages = Math.max(1, Math.ceil(total / size))
    const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page'))) || 1))
    const rows = await tx.promotion.findMany({ where, orderBy, skip: (page - 1) * size, take: size })
    return { rows, pagination: { total, page, pages } }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }) : db.promotion.findMany({ where: { clubPrizeEntryId: null }, orderBy, take: 300 }).then(rows => ({ rows, pagination: {} }))
  const [report, plans, vipPlans] = await Promise.all([
    list,
    db.plan.findMany({ select: { id: true, name: true, nameEn: true }, orderBy: { sort: 'asc' } }),
    db.membershipPlan.findMany({ select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } }),
  ])
  return ok({
    vipPlans, plans, ...report.pagination,
    promotions: report.rows.map(({ amountMinor, minSubtotalMinor, recipientUserId: _recipientUserId, automationIssueKey: _automationIssueKey, ...row }) => ({
      ...row,
      value: row.kind === 'PERCENT' ? row.percentBps / 100 : legacyNumber(amountMinor, row.currency),
      minSubtotal: legacyNumber(minSubtotalMinor, row.currency),
      ...(paged ? { timing: !row.active ? 'OFF' : row.endsAt && row.endsAt <= now ? 'ENDED' : row.startsAt && row.startsAt > now ? 'SCHEDULED' : 'CURRENT' } : {}),
    })),
  })
}

export async function POST(req: NextRequest) {
  const admin = await promotionsAdmin(req)
  if (!admin) return err('forbidden', 403)
  let input: ReturnType<typeof parseInput>
  try { input = parseInput(await req.json()) } catch { return err('invalid promotion') }
  if (input.planId && !await db.plan.findUnique({ where: { id: input.planId } })) return err('plan not found', 404)
  if (await db.promotion.findUnique({ where: { code: input.code } })) return err('code already exists', 409)
  const row = await db.promotion.create({ data: input })
  await auditAdmin({ req, actor: admin, action: 'promotion.create', targetType: 'promotion', targetId: row.id, metadata: { code: row.code, kind: row.kind } })
  return ok({ id: row.id }, 201)
}

export async function PATCH(req: NextRequest) {
  const admin = await promotionsAdmin(req)
  if (!admin) return err('forbidden', 403)
  const body = await req.json().catch(() => null)
  const id = Number(body?.id)
  if (!Number.isSafeInteger(id) || id <= 0) return err('invalid promotion id')
  const existing = await db.promotion.findUnique({ where: { id } })
  if (!existing || existing.clubPrizeEntryId != null) return err('not found', 404)
  let input: ReturnType<typeof parseInput>
  try { input = parseInput(body, existing.salesChannel) } catch { return err('invalid promotion') }
  if (input.active && existing.automationIssueKey && existing.recipientUserId === null)
    return err('گیرندهٔ کد شخصی قبلی مشخص نیست؛ برای کاربر کد تازه صادر کنید', 409)
  if (input.maxUses > 0 && input.maxUses < existing.reservedCount) return err('limit is below existing reservations')
  if (input.code !== existing.code && await db.promotion.findUnique({ where: { code: input.code } })) return err('code already exists', 409)
  if (input.planId && !await db.plan.findUnique({ where: { id: input.planId } })) return err('plan not found', 404)
  await db.promotion.update({ where: { id }, data: input })
  await auditAdmin({ req, actor: admin, action: 'promotion.update', targetType: 'promotion', targetId: id, metadata: { code: input.code, active: input.active } })
  return ok({ id })
}
