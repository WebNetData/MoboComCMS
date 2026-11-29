import type { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { discrepancyKinds, type DailyBankEntry, type PayDiscrepancyCaseView, type PayDiscrepancyKind } from '@/modules/billing/domain/pay-reconciliation-day'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { tehranDay } from '@/shared/time/day'
import { parseIsoDay } from '@/shared/time/jalali'
import { payAudit, payContext, payTransaction, type PayActor } from './context'
import { dailyBankComparison } from './daily-bank-comparison'
import { payReviewers } from './financial-period'

const pageSize = 25
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647
const validDay = (value: unknown): value is string => typeof value === 'string' && value >= '2000-01-01' && value <= '2199-12-31' && Boolean(parseIsoDay(value))
const validKind = (value: unknown): value is PayDiscrepancyKind => discrepancyKinds.some(kind => kind === value)
const validSource = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,100}$/.test(value)

type CaseRow = Prisma.PayDiscrepancyCaseGetPayload<Record<string, never>>
const view = ({ evidence, createdAt, updatedAt, kind, status, ...row }: CaseRow): PayDiscrepancyCaseView => ({
  ...row, kind: kind as PayDiscrepancyKind, status: status as PayDiscrepancyCaseView['status'],
  evidence: JSON.parse(evidence) as DailyBankEntry, updatedAt: updatedAt.toISOString(),
})

export function readDiscrepancyCases(actor: PayActor, params: URLSearchParams) {
  return payTransaction(async tx => {
    const { user } = await payContext(actor, tx, 'mobocom-pay.manage')
    const kind = params.get('kind')
    const sourceId = params.get('sourceId')
    const offset = Number(params.get('offset') ?? 0)
    if (!Number.isInteger(offset) || offset < 0 || offset > 1000000) throw new PayError('صفحه معتبر نیست', 422)
    if (kind !== null) {
      if (!validKind(kind)) throw new PayError('نوع مغایرت معتبر نیست', 422)
      if (sourceId !== null) {
        if (!validSource(sourceId)) throw new PayError('شناسهٔ مغایرت معتبر نیست', 422)
        const row = await tx.payDiscrepancyCase.findUnique({ where: { kind_sourceId: { kind, sourceId } } })
        return { selected: row ? view(row) : null }
      }
      const day = params.get('day')
      if (!validDay(day)) throw new PayError('روز گزارش معتبر نیست', 422)
      return { group: (await dailyBankComparison(tx, day, { kind, offset })).groups[kind] ?? null }
    }
    const resolved = params.get('status') === 'RESOLVED'
    const rows = await tx.payDiscrepancyCase.findMany({
      where: { status: resolved ? 'RESOLVED' : 'OPEN' },
      orderBy: resolved ? [{ updatedAt: 'desc' }, { id: 'desc' }] : [{ dueDay: 'asc' }, { id: 'asc' }],
      skip: offset, take: pageSize + 1,
    })
    return { rows: rows.slice(0, pageSize).map(view), staff: await payReviewers(tx), actorId: actor.id, fullAdmin: user.role === 'ADMIN' && user.roleId === null, today: tehranDay(), nextOffset: rows.length > pageSize ? offset + pageSize : null }
  })
}

export function saveDiscrepancyCase(actor: PayActor, input: Record<string, unknown>) {
  return payTransaction(async tx => {
    const { user } = await payContext(actor, tx, 'mobocom-pay.manage')
    const { kind, sourceId, day, id, assigneeId, dueDay, version } = input
    const result = typeof input.result === 'string' ? input.result.trim() : ''
    const resolving = input.action === 'RESOLVE'
    if (!resolving && input.action !== 'ASSIGN') throw new PayError('عملیات پرونده معتبر نیست', 422)
    if (id != null && (!positive(id) || !positive(version))) throw new PayError('شناسه یا نسخهٔ پرونده معتبر نیست', 422)
    const row = positive(id) ? await tx.payDiscrepancyCase.findUnique({ where: { id } }) : null
    if (id != null && !row) throw new PayError('پرونده پیدا نشد', 404)
    if (row && (row.version !== version || row.status !== 'OPEN')) throw new PayError('پرونده تغییر کرده است؛ صفحه را به‌روز کنید', 409)
    if (resolving) {
      if (!row) throw new PayError('ابتدا پرونده را واگذار کنید', 422)
      if (row.assigneeId !== actor.id && !(user.role === 'ADMIN' && user.roleId === null)) throw new PayError('ثبت نتیجه در اختیار مسئول پرونده یا مدیر کل است', 403)
      if (!result || result.length > 1000) throw new PayError('نتیجهٔ بررسی باید بین ۱ تا ۱۰۰۰ نویسه باشد', 422)
      const changed = await tx.payDiscrepancyCase.updateMany({
        where: { id: row.id, version: row.version, status: 'OPEN' },
        data: { status: 'RESOLVED', result, version: { increment: 1 } },
      })
      if (changed.count !== 1) throw new PayError('پرونده تغییر کرده است؛ صفحه را به‌روز کنید', 409)
      await payAudit(tx, actor, 'discrepancy.resolve', String(row.id), { version: row.version + 1 })
      return { id: row.id }
    }
    if (!positive(assigneeId) || !(await payReviewers(tx)).some(staff => staff.id === assigneeId) || await globalAuthenticationDenied(assigneeId, new Date(), tx)) throw new PayError('کارشناس فعال و دارای دسترسی موبوکام پی را انتخاب کنید', 422)
    if (!validDay(dueDay) || dueDay < tehranDay() && dueDay !== row?.dueDay) throw new PayError('مهلت پیگیری معتبر نیست', 422)
    if (row) {
      const changed = await tx.payDiscrepancyCase.updateMany({
        where: { id: row.id, version: row.version, status: 'OPEN' },
        data: { assigneeId, dueDay, version: { increment: 1 } },
      })
      if (changed.count !== 1) throw new PayError('پرونده تغییر کرده است؛ صفحه را به‌روز کنید', 409)
      await payAudit(tx, actor, 'discrepancy.assign', String(row.id), { assigneeId, dueDay, version: row.version + 1 })
      return { id: row.id }
    }
    if (!validKind(kind) || !validSource(sourceId) || !validDay(day)) throw new PayError('مغایرت انتخاب‌شده معتبر نیست', 422)
    if (await tx.payDiscrepancyCase.findUnique({ where: { kind_sourceId: { kind, sourceId } }, select: { id: true } })) throw new PayError('این مغایرت پرونده دارد؛ صفحه را به‌روز کنید', 409)
    const entry = (await dailyBankComparison(tx, day, { kind, id: sourceId })).groups[kind]?.entries[0]
    if (!entry) throw new PayError('مغایرت در گزارش این روز پیدا نشد', 404)
    const created = await tx.payDiscrepancyCase.create({ data: { kind, sourceId, day, evidence: JSON.stringify(entry), assigneeId, dueDay }, select: { id: true } })
    await payAudit(tx, actor, 'discrepancy.assign', String(created.id), { assigneeId, dueDay, kind, sourceId })
    return created
  })
}
