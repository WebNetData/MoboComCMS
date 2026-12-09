import type { Prisma } from '@prisma/client'
import { RepoError } from '@/modules/repository/domain/repository'
import type { PlatformPurchaseRow } from '@/modules/repository/domain/platform-purchases'

/** A deliberate projection: never load key material, request hashes or Wallet descriptions. */
export const purchaseSelect = {
  id: true, userId: true, requestId: true, operation: true, months: true,
  priceMinor: true, currency: true, expectedUntil: true, entitlementUntil: true,
  walletTxId: true, licenseId: true, createdAt: true,
  license: { select: { status: true, entitlementUntil: true } },
  walletTx: { select: { id: true, userId: true, status: true, type: true, currency: true, amountMinor: true, idempotencyKey: true } },
} satisfies Prisma.RepoPlatformPurchaseSelect

type PurchaseShape = Prisma.RepoPlatformPurchaseGetPayload<{ select: typeof purchaseSelect }>
function date(value: Date | null): string | null {
  if (value === null) return null
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new RepoError('تاریخ رسید نیاز به بررسی دارد', 500)
  return value.toISOString()
}

export function projectPlatformPurchase(row: PurchaseShape): PlatformPurchaseRow {
  if ((row.operation !== 'BUY' && row.operation !== 'RENEW') || (row.months !== 1 && row.months !== 12) || row.currency !== 'IRT' || typeof row.priceMinor !== 'bigint' || row.priceMinor <= 0n || row.priceMinor > 900719925474099n)
    throw new RepoError('دادهٔ رسید نیاز به بررسی دارد', 500)
  if (!row.license || typeof row.license.status !== 'string' || !row.walletTx || typeof row.walletTx.id !== 'number' || typeof row.walletTx.userId !== 'number' || typeof row.walletTx.currency !== 'string' || typeof row.walletTx.amountMinor !== 'bigint' || typeof row.walletTx.status !== 'string' || typeof row.walletTx.type !== 'string' || (row.walletTx.idempotencyKey !== null && typeof row.walletTx.idempotencyKey !== 'string'))
    throw new RepoError('رابطهٔ رسید نیاز به بررسی دارد', 500)
  const entitlementUntil = date(row.entitlementUntil), createdAt = date(row.createdAt)
  if (!entitlementUntil || !createdAt) throw new RepoError('دورهٔ رسید نیاز به بررسی دارد', 500)
  const proof = row.walletTx.id === row.walletTxId && row.walletTx.userId === row.userId &&
    row.walletTx.currency === 'IRR' && row.walletTx.amountMinor === -row.priceMinor * 10n &&
    row.walletTx.status === 'DONE' && row.walletTx.type === 'PURCHASE' &&
    row.walletTx.idempotencyKey === `repo:platform:${row.userId}:${row.requestId}` ? 'MATCH' : 'MISMATCH'
  return {
    id: row.id, userId: row.userId, requestId: row.requestId, operation: row.operation,
    months: row.months, priceMinor: row.priceMinor.toString(), currency: row.currency,
    expectedUntil: date(row.expectedUntil), entitlementUntil, walletTxId: row.walletTxId,
    licenseId: row.licenseId, createdAt, proof,
    // This is current state, not evidence that the historical receipt expired or was reversed.
    currentLicense: { status: row.license.status, entitlementUntil: date(row.license.entitlementUntil) },
  }
}
