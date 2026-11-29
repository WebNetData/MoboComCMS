import { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import type { PayFinancialReport, PayLedgerDiscrepancy, PayReportSettlement } from '@/modules/billing/domain/pay-report'
import { minorToDecimal } from '@/shared/money'
import { payContext, payTransaction, type PayActor } from './context'
import { dailyBankComparison } from './daily-bank-comparison'
import { merchantRead } from './views'
import { collectionProjection, paymentView } from './payment-view'

const dayMs = 86400000
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran' })
const moneyFields = ['receivedRial', 'platformFeeRial', 'bankServiceFeeRial', 'roundingRial', 'netRial', 'creditedRial', 'creditedUsdt'] as const
type DayAmounts = Record<(typeof moneyFields)[number], bigint> & { paidCount: number }
type DailyRow = Record<(typeof moneyFields)[number], string> & { date: string; paidCount: number }

function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new PayError('تاریخ را به میلادی انتخاب کنید')
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || date.getUTCFullYear() < 2000) throw new PayError('تاریخ گزارش معتبر نیست')
  return date.getTime()
}

export function range(params: URLSearchParams) {
  const today = localDay.format(new Date())
  const to = params.get('to') || today
  const end = parseDay(to)
  const from = params.get('from') || new Date(end - 29 * dayMs).toISOString().slice(0, 10)
  const start = parseDay(from)
  if (start > end || end > parseDay(today) || (end - start) / dayMs >= 90) throw new PayError('بازهٔ گزارش باید حداکثر ۹۰ روز و تا امروز باشد')
  return { from, to, start, end }
}

const emptyDay = () => ({ paidCount: 0, receivedRial: 0n, platformFeeRial: 0n, bankServiceFeeRial: 0n, roundingRial: 0n, netRial: 0n, creditedRial: 0n, creditedUsdt: 0n })
const settlementSource = Prisma.sql`CASE WHEN s."sourceCurrency" = 'IRR' AND s."sourceMinor" = 0 THEN s."amountMinor" ELSE s."sourceMinor" END`
const amountView = (row: DayAmounts) => ({
  paidCount: row.paidCount,
  receivedRial: row.receivedRial.toString(),
  platformFeeRial: row.platformFeeRial.toString(),
  bankServiceFeeRial: row.bankServiceFeeRial.toString(),
  roundingRial: row.roundingRial.toString(),
  netRial: row.netRial.toString(),
  creditedRial: row.creditedRial.toString(),
  creditedUsdt: minorToDecimal(row.creditedUsdt, 'USDT'),
})

export function payFinancialReport(actor: PayActor, scope: 'admin' | 'merchant', params: URLSearchParams): Promise<PayFinancialReport> {
  return payTransaction(tx => readPayFinancialReport(tx, actor, scope, params))
}

export function payLedgerDiscrepancies(actor: PayActor, scope: 'admin' | 'merchant', params: URLSearchParams) {
  const { from, to } = range(params)
  return payTransaction(async tx => {
    if (actor.machine) throw new PayError('گزارش مالی به نشست کاربری نیاز دارد', 403)
    const merchant = scope === 'merchant' ? await merchantRead(actor, tx) : null
    if (scope === 'merchant' && !merchant) throw new PayError('پذیرنده پیدا نشد', 404)
    if (scope === 'admin') await payContext(actor, tx, 'mobocom-pay.manage')
    const terminalId = params.get('terminalId')?.trim()
    if (terminalId && (terminalId.length > 100 || !await tx.payTerminal.count({ where: { id: terminalId, ...(merchant && { merchantId: merchant.id }) } })))
      throw new PayError('پایانهٔ گزارش پیدا نشد', 404)
    const rows = await tx.$queryRaw<(PayLedgerDiscrepancy & { total: number })[]>`
      WITH facts AS (
        SELECT p.id AS "paymentId", p."externalId" AS "order", i.number AS invoice,
          p."totalMinor"::text AS "expectedRial", p."walletTxId", p."paidAt",
          (p."invoiceId" IS NOT NULL AND NOT COALESCE(
            i.kind = 'PAY_COLLECTION' AND i.status = 'PAID' AND i.currency = 'IRR'
            AND i."totalMinor" = p."totalMinor" AND i."paidAmountMinor" = p."totalMinor", false)) AS "invoiceMismatch",
          (NOT EXISTS (
            SELECT 1 FROM "Payment" j
            WHERE j.status = 'CONFIRMED' AND j.currency = 'IRR' AND j."amountMinor" = p."totalMinor"
            AND ((p."invoiceId" IS NOT NULL AND j."invoiceId" = p."invoiceId" AND j.provider <> 'MOBOCOM_PAY_ADJUSTMENT')
              OR (p."invoiceId" IS NULL AND j."eventKey" = 'mobocom-pay:collection:' || p.id))
          ) AND NOT (p."invoiceId" IS NULL AND EXISTS (
            SELECT 1 FROM "PayBankEvent" b WHERE b."paymentId" = p.id AND b."targetPaymentId" = p.id
              AND b.status = 'MATCHED' AND b."amountMinor" = p."totalMinor"
              AND b."bankAccountId" = p."bankAccountId" AND b."transferReference" = p."transferReference"
              AND b."occurredAt" BETWEEN p."createdAt" AND p."expiresAt"
          ))) AS "paymentProofMissing",
          NOT COALESCE(w."userId" = m."userId" AND w.type = 'PAY_CREDIT' AND w.status = 'DONE'
            AND w.currency = p."creditCurrency" AND w."amountMinor" = p."creditMinor"
            AND w."withdrawableDeltaMinor" = p."creditMinor", false) AS "walletMismatch"
        FROM "PayPayment" p JOIN "PayMerchant" m ON m.id = p."merchantId"
        LEFT JOIN "Invoice" i ON i.id = p."invoiceId"
        LEFT JOIN "WalletTx" w ON w.id = p."walletTxId"
        WHERE p.status = 'PAID'
          AND p."paidAt" >= ((${from}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
          AND p."paidAt" < ((((${to}::date + 1)::timestamp) AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
          ${merchant ? Prisma.sql`AND p."merchantId" = ${merchant.id}` : Prisma.empty}
          ${terminalId ? Prisma.sql`AND p."terminalId" = ${terminalId}` : Prisma.empty}
      )
      SELECT "paymentId", "order", invoice, "expectedRial", "walletTxId",
        "invoiceMismatch", "paymentProofMissing", "walletMismatch", count(*) OVER ()::int AS total FROM facts
      WHERE "invoiceMismatch" OR "paymentProofMissing" OR "walletMismatch"
      ORDER BY "paidAt" DESC, "paymentId" LIMIT 1000
    `
    return { from, to, total: rows[0]?.total ?? 0, items: rows.map(({ total: _total, ...row }) => row) }
  })
}

export function payFinancialRefundRows(actor: PayActor, scope: 'admin' | 'merchant', params: URLSearchParams) {
  const { from, to } = range(params)
  return payTransaction(async tx => {
    if (actor.machine) throw new PayError('گزارش مالی به نشست کاربری نیاز دارد', 403)
    const merchant = scope === 'merchant' ? await merchantRead(actor, tx) : null
    if (scope === 'merchant' && !merchant) throw new PayError('پذیرنده پیدا نشد', 404)
    if (scope === 'admin') await payContext(actor, tx, 'mobocom-pay.manage')
    const terminalId = params.get('terminalId')?.trim()
    if (terminalId && !await tx.payTerminal.count({ where: { id: terminalId, ...(merchant && { merchantId: merchant.id }) } }))
      throw new PayError('پایانهٔ گزارش پیدا نشد', 404)
    const [bounds] = await tx.$queryRaw<{ start: Date; end: Date }[]>`
      SELECT ${from}::date::timestamp AT TIME ZONE 'Asia/Tehran' AS start,
             ((${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran') AS "end"
    `
    const where = { status: 'COMPLETED', completedAt: { gte: bounds.start, lt: bounds.end },
      payment: { ...(merchant && { merchantId: merchant.id }), ...(terminalId && { terminalId }) },
    }
    const [rows, total] = await Promise.all([
      tx.payRefundRequest.findMany({ where, take: 1000, orderBy: [{ completedAt: 'desc' }, { id: 'asc' }],
        include: { payment: { select: { externalId: true, invoice: { select: { number: true } } } } } }),
      tx.payRefundRequest.count({ where }),
    ])
    return { from, to, total, items: rows.map(row => ({
      refundId: row.id, paymentId: row.paymentId, order: row.payment.externalId, invoice: row.payment.invoice?.number ?? '',
      completedAt: row.completedAt?.toISOString(), amountRial: row.amountMinor?.toString(), walletTxId: row.reserveWalletTxId,
      reference: row.transferReference,
    })) }
  })
}

export function payFinancialTransactionRows(actor: PayActor, scope: 'admin' | 'merchant', params: URLSearchParams) {
  const { from, to } = range(params)
  return payTransaction(async tx => {
    if (actor.machine) throw new PayError('گزارش مالی به نشست کاربری نیاز دارد', 403)
    const merchant = scope === 'merchant' ? await merchantRead(actor, tx) : null
    if (scope === 'merchant' && !merchant) throw new PayError('پذیرنده پیدا نشد', 404)
    if (scope === 'admin') await payContext(actor, tx, 'mobocom-pay.manage')
    const terminalId = params.get('terminalId')?.trim()
    if (terminalId && (terminalId.length > 100 || !await tx.payTerminal.count({
      where: { id: terminalId, ...(merchant && { merchantId: merchant.id }) },
    }))) throw new PayError('پایانهٔ گزارش پیدا نشد', 404)
    const [bounds] = await tx.$queryRaw<{ start: Date; end: Date }[]>`
      SELECT ${from}::date::timestamp AT TIME ZONE 'Asia/Tehran' AS start,
             ((${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran') AS "end"
    `
    const where = { status: 'PAID', paidAt: { gte: bounds.start, lt: bounds.end },
      ...(merchant && { merchantId: merchant.id }), ...(terminalId && { terminalId }),
    }
    const [payments, total] = await Promise.all([
      tx.payPayment.findMany({ where, include: {
        terminal: { select: { name: true } }, invoice: { select: { ...collectionProjection.select, number: true } },
        walletTx: { select: { status: true, type: true, currency: true, amountMinor: true } },
      }, orderBy: [{ paidAt: 'desc' }, { id: 'desc' }], take: 1000 }),
      tx.payPayment.count({ where }),
    ])
    return { from, to, total, items: payments.map(row => {
      const view = paymentView(row)
      const entry = row.walletTx?.type === 'PAY_CREDIT' && row.walletTx.status === 'DONE' ? row.walletTx : null
      return { paymentId: row.id, invoice: row.invoice?.number ?? '', order: row.externalId, terminal: view.terminalName,
        paidAt: view.paidAt, grossRial: view.customerAmountRial ?? view.totalRial, feeRial: view.platformFeeRial ?? view.feeRial,
        netRial: view.creditRial ?? view.netRial, walletCredit: entry ? minorToDecimal(entry.amountMinor, entry.currency) : '',
        walletCurrency: entry?.currency ?? '', url: (scope === 'admin' ? '/admin/mobocom-pay/payments?payment=' : '/pay/merchant/payments?payment=') + row.id,
      }
    }) }
  })
}

export async function readPayFinancialReport(tx: Prisma.TransactionClient, actor: PayActor, scope: 'admin' | 'merchant', params: URLSearchParams): Promise<PayFinancialReport> {
    if (actor.machine) throw new PayError('گزارش مالی به نشست کاربری نیاز دارد', 403)
    const merchant = scope === 'merchant' ? await merchantRead(actor, tx) : null
    if (scope === 'admin') await payContext(actor, tx, 'mobocom-pay.manage')
    const terminalId = params.get('terminalId')?.trim() || null
    if (terminalId && (terminalId.length > 100 || !await tx.payTerminal.count({
      where: { id: terminalId, ...(merchant && { merchantId: merchant.id }) },
    }))) throw new PayError('پایانهٔ گزارش پیدا نشد', 404)
    const { from, to, start, end } = range(params)
    // Prisma stores these timestamps without a zone, in UTC.
    const startsAt = Prisma.sql`(${from}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC'`
    const endsBefore = Prisma.sql`((${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC'`
    const [paidDays, settlementRows, completed] = await Promise.all([
      tx.$queryRaw<DailyRow[]>(Prisma.sql`
        SELECT to_char(((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS "date",
          count(*)::int AS "paidCount",
          sum(p."totalMinor" + COALESCE(proof.fee, 0))::text AS "receivedRial",
          sum(p."feeMinor")::text AS "platformFeeRial",
          sum(COALESCE(proof.fee, 0))::text AS "bankServiceFeeRial",
          sum(p."creditRoundingRial")::text AS "roundingRial",
          sum(p."netMinor")::text AS "netRial",
          COALESCE(sum(w."amountMinor") FILTER (WHERE w.currency = 'IRR'), 0)::text AS "creditedRial",
          COALESCE(sum(w."amountMinor") FILTER (WHERE w.currency = 'USDT'), 0)::text AS "creditedUsdt"
        FROM "PayPayment" p
        LEFT JOIN "WalletTx" w ON w.id = p."walletTxId" AND w.type = 'PAY_CREDIT' AND w.status = 'DONE'
        LEFT JOIN LATERAL (
          SELECT sum(c."paidCollectedRial" - c."principalRial") AS fee
          FROM "PayBaleCollection" c WHERE c."invoiceId" = p."invoiceId" AND c.status = 'PAID'
        ) proof ON true
        WHERE p.status = 'PAID' AND p."paidAt" >= (${startsAt}) AND p."paidAt" < (${endsBefore})
        ${merchant ? Prisma.sql`AND p."merchantId" = ${merchant.id}` : Prisma.empty}
        ${terminalId ? Prisma.sql`AND p."terminalId" = ${terminalId}` : Prisma.empty}
        GROUP BY 1 ORDER BY 1`),
      terminalId ? [] : tx.$queryRaw<Array<Pick<PayReportSettlement, 'currency' | 'status' | 'count'> & { sourceMinor: string }>>(Prisma.sql`
        SELECT s."sourceCurrency" AS currency, s.status, count(*)::int AS count,
          sum(${settlementSource})::text AS "sourceMinor"
        FROM "PaySettlement" s
        WHERE s."createdAt" >= (${startsAt}) AND s."createdAt" < (${endsBefore})
        ${merchant ? Prisma.sql`AND s."merchantId" = ${merchant.id}` : Prisma.empty}
        GROUP BY s."sourceCurrency", s.status ORDER BY s."sourceCurrency", s.status`),
      // Paid rows are terminal. Their update timestamp is the completion time,
      // including for requests created before the reporting period.
      terminalId ? [] : tx.$queryRaw<{ currency: 'IRR' | 'USDT'; sourceMinor: string }[]>(Prisma.sql`
        SELECT s."sourceCurrency" AS currency, sum(${settlementSource})::text AS "sourceMinor"
        FROM "PaySettlement" s
        WHERE s.status = 'PAID' AND s."updatedAt" >= (${startsAt}) AND s."updatedAt" < (${endsBefore})
        ${merchant ? Prisma.sql`AND s."merchantId" = ${merchant.id}` : Prisma.empty}
        GROUP BY s."sourceCurrency"`),
    ])
    const totals = emptyDay()
    const byDate = new Map(paidDays.map(row => [row.date, row]))
    const days = []
    for (let day = start; day <= end; day += dayMs) {
      const date = new Date(day).toISOString().slice(0, 10)
      const saved = byDate.get(date)
      const row = emptyDay()
      if (saved) {
        row.paidCount = saved.paidCount
        for (const field of moneyFields) row[field] = BigInt(saved[field])
      }
      totals.paidCount += row.paidCount
      for (const field of moneyFields) totals[field] += row[field]
      days.push({ date, ...amountView(row) })
    }
    const settlements = settlementRows.map(({ sourceMinor, ...row }) => ({ ...row, sourceAmount: minorToDecimal(sourceMinor, row.currency) }))
    const closing = terminalId ? [] : (['IRR', 'USDT'] as const).map(currency => {
      const credited = currency === 'IRR' ? totals.creditedRial : totals.creditedUsdt
      const paid = BigInt(completed.find(row => row.currency === currency)?.sourceMinor ?? '0')
      return { currency, credited: minorToDecimal(credited, currency), paid: minorToDecimal(paid, currency), difference: minorToDecimal(credited - paid, currency) }
    })
    const dailyBank = scope === 'admin' && from === to && !terminalId ? await dailyBankComparison(tx, from) : undefined
    return { from, to, ...(dailyBank && { dailyBank }), totals: amountView(totals), days, settlements, terminalId, closing }
}
