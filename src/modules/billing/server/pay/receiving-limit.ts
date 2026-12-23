import type { PayMerchant, Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { rial } from '@/modules/billing/domain/pay-policy'
import type { PayReceivingUsage } from '@/modules/billing/domain/pay-receiving-limit'
import { payAudit, payContext, payTransaction, type PayActor } from './context'
import { assertMerchantAdministration, merchantAdminNote } from './merchant-admin/access'
import { merchantRead } from './views'
import { payUtcTimestamp } from './utc-timestamp'

type ReceivingMerchant = Pick<PayMerchant, 'id' | 'dailyReceivingLimitMinor'>
const tehranDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran' })

async function totals(tx: Prisma.TransactionClient, merchantId: string, now: Date) {
  const day = tehranDay.format(now)
  const [row] = await tx.$queryRaw<{ paid: string; reserved: string }[]>`
    SELECT
      coalesce(sum(p."totalMinor") FILTER (
        WHERE p.status = 'PAID' AND p."paidAt" >= ((${day}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
          AND p."paidAt" < ((((${day}::date + 1)::timestamp) AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC')
      ), 0)::text AS paid,
      coalesce(sum(p."totalMinor") FILTER (
        WHERE p.status IN ('PENDING', 'EXPIRED') AND (
          (p.status = 'PENDING' AND p."expiresAt" > ${payUtcTimestamp(now)})
          OR (p."invoiceId" IS NOT NULL AND (i.status IS DISTINCT FROM 'VOID' OR EXISTS (
            SELECT 1 FROM "PaymentReceipt" r WHERE r."invoiceId" = p."invoiceId" AND r.status = 'PENDING'
          )))
          OR (p."invoiceId" IS NULL AND (p."transferReference" <> '' OR EXISTS (
            SELECT 1 FROM "PayBankEvent" b WHERE b."targetPaymentId" = p.id AND b.status IN ('UNMATCHED', 'MATCHED')
          )))
        )
      ), 0)::text AS reserved
    FROM "PayPayment" p LEFT JOIN "Invoice" i ON i.id=p."invoiceId"
    WHERE p."merchantId"=${merchantId} AND (
      p.status IN ('PENDING', 'EXPIRED') OR (p.status='PAID' AND p."paidAt" >= ((${day}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC'))
    )
  `
  return { day, paid: BigInt(row.paid), reserved: BigInt(row.reserved) }
}

export async function assertReceivingCapacity(tx: Prisma.TransactionClient, merchant: ReceivingMerchant, amount: bigint, now: Date) {
  if (merchant.dailyReceivingLimitMinor === null) return
  const { paid, reserved } = await totals(tx, merchant.id, now)
  if (paid + reserved + amount > merchant.dailyReceivingLimitMinor)
    throw new PayError('ظرفیت دریافت روزانهٔ پذیرنده برای این مبلغ کافی نیست', 409, 'PAY_DAILY_RECEIVING_LIMIT')
}

async function usage(tx: Prisma.TransactionClient, merchant: ReceivingMerchant): Promise<PayReceivingUsage> {
  const { day, paid, reserved } = await totals(tx, merchant.id, new Date())
  const cap = merchant.dailyReceivingLimitMinor
  const balance = cap === null ? null : cap - paid - reserved
  return {
    day, paidRial: paid.toString(), reservedRial: reserved.toString(), limitRial: cap?.toString() ?? null,
    remainingRial: balance === null ? null : (balance < 0n ? 0n : balance).toString(),
    exceededRial: balance !== null && balance < 0n ? (-balance).toString() : '0',
  }
}

async function managedMerchant(tx: Prisma.TransactionClient, actor: PayActor, id: unknown) {
  if (actor.machine || typeof id !== 'string' || !id || id.length > 64) throw new PayError('پذیرنده معتبر نیست', 422)
  await payContext(actor, tx, 'mobocom-pay.manage')
  const merchant = await tx.payMerchant.findUnique({ where: { id } })
  if (!merchant) throw new PayError('پذیرنده پیدا نشد', 404)
  await assertMerchantAdministration(actor, merchant.userId, tx)
  return merchant
}

export function readReceivingUsage(actor: PayActor) {
  return payTransaction(async tx => {
    if (actor.machine) throw new PayError('نشست پذیرنده لازم است', 403)
    return usage(tx, await merchantRead(actor, tx))
  })
}

export function adminReceivingUsage(actor: PayActor, id: unknown) {
  return payTransaction(async tx => {
    const merchant = await managedMerchant(tx, actor, id)
    return { ...await usage(tx, merchant), version: merchant.version }
  })
}

export function saveReceivingLimit(actor: PayActor, input: Record<string, unknown>) {
  const note = merchantAdminNote(input.note)
  const limit = input.limitRial === null ? null : rial(input.limitRial)
  const { version } = input
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 || input.confirmed !== true)
    throw new PayError('نسخه و تأیید تغییر سقف دریافت لازم است', 422)
  return payTransaction(async tx => {
    const merchant = await managedMerchant(tx, actor, input.id)
    const changed = await tx.payMerchant.updateMany({
      where: { id: merchant.id, version }, data: { dailyReceivingLimitMinor: limit, version: { increment: 1 } },
    })
    if (changed.count !== 1) throw new PayError('تنظیمات پذیرنده تغییر کرده است؛ اطلاعات را بازخوانی کنید', 409)
    await payAudit(tx, actor, 'merchant.daily-receiving-limit', merchant.id,
      { before: merchant.dailyReceivingLimitMinor?.toString() ?? null, after: limit?.toString() ?? null, note })
    return { ...await usage(tx, { ...merchant, dailyReceivingLimitMinor: limit }), version: version + 1 }
  })
}
