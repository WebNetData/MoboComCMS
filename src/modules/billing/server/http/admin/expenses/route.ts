import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import type { Permission } from '@/modules/identity/rbac'
import { EXPENSE_CATEGORIES, STORE_PERIOD_OVERHEAD } from '@/modules/billing/domain/expense-category'
import { auditAdminStrict } from '@/platform/audit/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { currencyExponent, legacyNumber, minorToNumber, normalizeCurrency, toMinor, BASE_CURRENCY } from '@/shared/money'

function rowMinor(row: { amountMinor?: bigint | null; amount: number }, currency: string) {
  return typeof row.amountMinor === 'bigint' && row.amountMinor !== 0n ? row.amountMinor : toMinor(row.amount || 0, currency)
}

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin')
  return !!origin && originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)
}

export async function GET(req: NextRequest) {
  const admin = await requirePerm(req, 'finance.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const currencyRows = await db.expense.findMany({ select: { currency: true }, distinct: ['currency'] })
  const currencies = [...new Set(currencyRows.map((x) => normalizeCurrency(x.currency || 'USD')))].sort()
  if (!currencies.length) currencies.push(BASE_CURRENCY)
  const currency = normalizeCurrency(req.nextUrl.searchParams.get('currency') || currencies[0])
  if (!currencies.includes(currency)) currencies.push(currency)
  const rows = await db.expense.findMany({ where: { currency }, orderBy: { spentAt: 'desc' }, take: 400 })
  let totalMinor = 0n
  const byCategoryMinor = new Map<string, bigint>()
  for (const e of rows) {
    const minor = rowMinor(e, currency)
    totalMinor += minor
    byCategoryMinor.set(e.category, (byCategoryMinor.get(e.category) || 0n) + minor)
  }
  const byCategory = Object.fromEntries([...byCategoryMinor].map(([k, v]) => [k, minorToNumber(v, currency)]))
  return ok({
    expenses: rows.map((e) => ({ ...e, amount: minorToNumber(rowMinor(e, currency), currency) })),
    total: minorToNumber(totalMinor, currency),
    byCategory,
    categories: EXPENSE_CATEGORIES,
    currency,
    currencies: currencies.sort(),
  })
}

export async function POST(req: NextRequest) {
  const admin = await requirePerm(req, 'finance.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const b = await req.json().catch(() => null)
  const title = String(b?.title || '').trim()
  const currency = normalizeCurrency(b?.currency || BASE_CURRENCY)
  const category = (EXPENSE_CATEGORIES as readonly string[]).includes(String(b?.category)) ? String(b.category) : 'OTHER'
  const rawAmount = String(b?.amount ?? '').trim()
  if (category === STORE_PERIOD_OVERHEAD) {
    if (!sameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
    if (!/^\d{1,15}(?:\.\d{1,8})?$/.test(rawAmount) || (rawAmount.split('.')[1]?.length ?? 0) > currencyExponent(currency)) {
      return err('مبلغ را با دقت واحد پول وارد کنید', 422)
    }
  }
  let amountMinor: bigint
  try { amountMinor = toMinor(rawAmount, currency) } catch (e) { return err(e instanceof Error ? e.message : 'invalid amount') }
  if (!title) return err('title is required')
  if (amountMinor <= 0n) return err('amount must be greater than zero')
  const spentAt = b?.spentAt ? new Date(b.spentAt) : new Date()
  if (!Number.isFinite(spentAt.getTime())) return err('invalid spentAt')
  const data = {
    title, category, amount: legacyNumber(amountMinor, currency), amountMinor, currency,
    spentAt, note: String(b?.note || ''), createdBy: admin.id,
  }
  if (category !== STORE_PERIOD_OVERHEAD) return ok(await db.expense.create({ data }))
  if (amountMinor > 999999999999999n || title.length > 240 || data.note.length > 1000) return err('اطلاعات هزینهٔ دوره معتبر نیست', 422)
  const row = await db.$transaction(async tx => {
    const created = await tx.expense.create({ data })
    await auditAdminStrict({ req, actor: admin, action: 'store.period-expense.create', targetType: 'expense', targetId: created.id,
      metadata: { amountMinor, currency, spentAt: spentAt.toISOString() } }, tx)
    return created
  })
  return ok(row)
}

export async function DELETE(req: NextRequest) {
  const admin = await requirePerm(req, 'finance.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const id = Number(req.nextUrl.searchParams.get('id'))
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) return err('invalid id')
  if (!sameOrigin(req)) return err('مبدأ درخواست معتبر نیست', 403)
  const removed = await db.$transaction(async tx => {
    const row = await tx.expense.findUnique({ where: { id } })
    if (!row) return false
    const result = await tx.expense.deleteMany({ where: { id, category: row.category } })
    if (!result.count) return false
    if (row.category === STORE_PERIOD_OVERHEAD) await auditAdminStrict({
      req, actor: admin, action: 'store.period-expense.remove', targetType: 'expense', targetId: id,
      metadata: { amountMinor: row.amountMinor, currency: row.currency, spentAt: row.spentAt.toISOString() },
    }, tx)
    return true
  })
  if (!removed) return err('هزینه پیدا نشد', 404)
  return ok({ deleted: true })
}
