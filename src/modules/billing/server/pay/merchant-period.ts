import { randomUUID } from 'node:crypto'
import { PayError } from '@/modules/billing/domain/pay'
import { merchantFor, payAudit, payTransaction, type PayActor } from './context'
import { readPayFinancialReport, range } from './financial-report'
import { periodView } from './financial-period'
import { merchantRead } from './views'

const scope = (merchantId: string) => 'merchant:' + merchantId
const tehranDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran' })

export function merchantPayPeriod(actor: PayActor, params: URLSearchParams) {
  if (actor.machine) throw new PayError('نشست پذیرنده لازم است', 403)
  const { from, to } = range(params)
  const revision = params.has('revision') ? Number(params.get('revision')) : undefined
  if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 1)) throw new PayError('نسخهٔ گزارش معتبر نیست', 422)
  return payTransaction(async tx => {
    const merchant = await merchantRead(actor, tx)
    return periodView(tx, from, to, revision, scope(merchant.id))
  })
}

export function changeMerchantPayPeriod(actor: PayActor, input: Record<string, unknown>) {
  if (actor.machine) throw new PayError('نشست پذیرنده لازم است', 403)
  const { action, version } = input
  const note = typeof input.note === 'string' ? input.note.trim() : ''
  if ((action !== 'CLOSE' && action !== 'CORRECT') || typeof version !== 'number' ||
      !Number.isSafeInteger(version) || version < 0 || note.length < 3 || note.length > 500 ||
      typeof input.from !== 'string' || typeof input.to !== 'string' || !input.from || !input.to)
    throw new PayError('بازه، نسخه و توضیح ۳ تا ۵۰۰ نویسه لازم است', 422)
  const params = new URLSearchParams({ from: input.from, to: input.to })
  const { from, to } = range(params)
  if (to >= tehranDay.format(new Date())) throw new PayError('دوره پس از پایان روز آخر بسته می‌شود', 422)
  return payTransaction(async tx => {
    const merchant = await merchantFor(actor, tx)
    const scopeKey = scope(merchant.id)
    const existing = await tx.payFinancialPeriod.findUnique({ where: { scopeKey_fromDay_toDay: { scopeKey, fromDay: from, toDay: to } } })
    if ((existing?.version ?? 0) !== version || (action === 'CLOSE') !== (existing === null))
      throw new PayError('دوره تغییر کرده یا قبلاً بسته شده است؛ گزارش را بازخوانی کنید', 409)
    if (!existing && await tx.payFinancialPeriod.count({ where: { scopeKey, fromDay: { lte: to }, toDay: { gte: from } } }))
      throw new PayError('این بازه با دورهٔ مالی بسته‌شده هم‌پوشانی دارد', 409)
    const report = await readPayFinancialReport(tx, actor, 'merchant', params)
    const [refund] = await tx.$queryRaw<{ count: number; totalRial: string }[]>`
      SELECT count(*)::int AS count, coalesce(sum(r."amountMinor"), 0)::text AS "totalRial"
      FROM "PayRefundRequest" r JOIN "PayPayment" p ON p.id=r."paymentId"
      WHERE r.status='COMPLETED' AND p."merchantId"=${merchant.id}
        AND r."completedAt" >= ((${from}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
        AND r."completedAt" < ((((${to}::date + 1)::timestamp) AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
    `
    const id = existing?.id ?? randomUUID()
    if (existing) {
      const changed = await tx.payFinancialPeriod.updateMany({
        where: { id, scopeKey, status: 'CLOSED', version },
        data: { version: { increment: 1 }, discrepancyNote: note },
      })
      if (changed.count !== 1) throw new PayError('دوره هم‌زمان تغییر کرده است', 409)
    } else {
      await tx.payFinancialPeriod.create({ data: {
        id, scopeKey, merchantId: merchant.id, fromDay: from, toDay: to, status: 'CLOSED', reviewerId: actor.id, discrepancyNote: note,
      } })
    }
    await tx.payFinancialPeriodRevision.create({ data: {
      periodId: id, version: version + 1, actorId: actor.id, reviewerId: actor.id, action, note,
      snapshot: JSON.stringify({ scopeKey, report: { ...report, completedRefunds: refund } }),
    } })
    await payAudit(tx, actor, 'merchant-period.' + action.toLowerCase(), id, { from, to, version: version + 1 })
    return periodView(tx, from, to, undefined, scopeKey)
  })
}
