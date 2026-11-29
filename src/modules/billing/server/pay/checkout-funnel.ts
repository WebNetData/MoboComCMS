import { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import type { PayFunnel } from '@/modules/billing/domain/pay-checkout-presentation'
import { payContext, payTransaction, type PayActor } from './context'
import { range } from './financial-report'
import { merchantRead } from './views'

export function checkoutFunnel(actor: PayActor, scope: 'admin' | 'merchant', params: URLSearchParams) {
  const { from, to } = range(params)
  return payTransaction(async tx => {
    if (actor.machine) throw new PayError('گزارش به نشست کاربری نیاز دارد', 403)
    if (scope === 'admin') await payContext(actor, tx, 'mobocom-pay.manage')
    const merchant = scope === 'merchant' ? await merchantRead(actor, tx) : null
    const terminalId = params.get('terminalId')?.trim()
    if (terminalId && (terminalId.length > 100 || !await tx.payTerminal.count({ where: { id: terminalId, ...(merchant && { merchantId: merchant.id }) } })))
      throw new PayError('پایانهٔ گزارش پیدا نشد', 404)
    const [counts] = await tx.$queryRaw<PayFunnel[]>`
      WITH cohort AS (
        SELECT p.status = 'PAID' AS paid, v."paymentId" IS NOT NULL AS observed,
          (p.status = 'PAID' OR p."invoiceId" IS NOT NULL OR p."gatewayAttemptAt" IS NOT NULL) AS started,
          p."payerVerifiedAt" IS NOT NULL AS verified,
          (p.status = 'PENDING' AND p."expiresAt" > ${new Date()}) AS awaiting
        FROM "PayPayment" p LEFT JOIN "PayCheckoutVisit" v ON v."paymentId" = p.id
        WHERE p."createdAt" >= ((${from}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
          AND p."createdAt" < ((((${to}::date + 1)::timestamp) AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
          ${merchant ? Prisma.sql`AND p."merchantId" = ${merchant.id}` : Prisma.empty}
          ${terminalId ? Prisma.sql`AND p."terminalId" = ${terminalId}` : Prisma.empty}
      )
      SELECT count(*)::int AS issued, (count(*) FILTER (WHERE observed OR verified OR started))::int AS opened,
        (count(*) FILTER (WHERE observed))::int AS "observedOpened",
        (count(*) FILTER (WHERE verified OR started))::int AS verified,
        (count(*) FILTER (WHERE started))::int AS started, (count(*) FILTER (WHERE paid))::int AS paid,
        (count(*) FILTER (WHERE awaiting))::int AS awaiting
      FROM cohort
    `
    return { from, to, counts }
  })
}
