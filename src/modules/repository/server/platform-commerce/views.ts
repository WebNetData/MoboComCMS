import type { NextRequest } from 'next/server'
import type { Prisma, RepoPlatformPurchase } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { requireUser } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { walletBalanceMinor } from '@/modules/wallet/server/wallet'
import { RepoError } from '@/modules/repository/domain/repository'
import { PLATFORM_PRODUCT_SLUG, isPlatformMonths } from '@/modules/repository/domain/platform-plan'
import { isPlatformRequestId, type PlatformOffer, type PlatformReceipt } from '@/modules/repository/domain/platform-commerce'
import { platformCustomerQuote, platformSaleAllows, readPlatformPricing } from './settings'

export async function platformUser(req: NextRequest, reader: Prisma.TransactionClient = db) {
  const user = await requireUser(req, reader)
  if (!user) throw new RepoError('ابتدا وارد حساب خود شوید', 401)
  if (await moduleGuard('repository', reader)) throw new RepoError('not found', 404)
  return user
}

export function serializePlatformReceipt(row: Pick<RepoPlatformPurchase, 'id' | 'requestId' | 'operation' | 'licenseId' | 'months' | 'priceMinor' | 'currency' | 'entitlementUntil' | 'createdAt'>, repeated = false): PlatformReceipt {
  if (!['BUY', 'RENEW'].includes(row.operation) || !isPlatformMonths(row.months) || row.currency !== 'IRT' || row.priceMinor <= 0n || !Number.isFinite(row.createdAt.getTime()) || !Number.isFinite(row.entitlementUntil.getTime()))
    throw new RepoError('رسید نیاز به بررسی دارد', 500)
  return { id: row.id, requestId: row.requestId, operation: row.operation as 'BUY' | 'RENEW', licenseId: row.licenseId, months: row.months, priceMinor: row.priceMinor.toString(), currency: 'IRT', entitlementUntil: row.entitlementUntil.toISOString(), createdAt: row.createdAt.toISOString(), repeated }
}

export async function getPlatformPurchase(req: NextRequest, requestId: string): Promise<PlatformReceipt | null> {
  if (!isPlatformRequestId(requestId)) throw new RepoError('شناسهٔ درخواست نامعتبر است', 422)
  const user = await platformUser(req)
  const row = await db.repoPlatformPurchase.findUnique({ where: { userId_requestId: { userId: user.id, requestId } } })
  return row ? serializePlatformReceipt(row) : null
}

export async function getPlatformOffer(req: NextRequest): Promise<PlatformOffer> {
  const user = await platformUser(req)
  const config = await readPlatformPricing()
  const vendor = await db.setting.findUnique({ where: { key: 'repository.vendor.v1' } })
  let vendorEnabled = false
  try { vendorEnabled = Boolean(vendor && JSON.parse(vendor.value)?.enabled === true) } catch { /* fail closed */ }
  const claims = await db.repoLicense.findMany({ where: { userId: user.id, product: { slug: PLATFORM_PRODUCT_SLUG, kind: 'PLATFORM' } }, orderBy: { id: 'desc' } })
  const active = claims.filter(row => row.status === 'ACTIVE')
  const row = active[0] ?? claims[0]
  const valid = row && isPlatformMonths(row.subscriptionMonths) && row.entitlementUntil && Number.isFinite(row.entitlementUntil.getTime()) && row.siteLimit === 1 && row.currency === 'IRT'
  const legacy = active.length > 1 || (active.length === 1 && !valid)
  const saleEnabled = platformSaleAllows(config, user.id)
  const available = saleEnabled && vendorEnabled && !legacy
  return {
    userId: user.id, available,
    reason: legacy ? 'شرایط اشتراک فعلی نیاز به بررسی پشتیبانی دارد' : !available ? 'فروش اشتراک پایه در حال حاضر فعال نیست' : undefined,
    pricing: { ...config.pricing, enabled: saleEnabled }, quoteHash: platformCustomerQuote(config),
    balanceMinor: (await walletBalanceMinor(user.id, 'IRT', db)).toString(),
    license: valid && row && isPlatformMonths(row.subscriptionMonths) && row.entitlementUntil ? { id: row.id, status: row.status, months: row.subscriptionMonths, entitlementUntil: row.entitlementUntil.toISOString(), updatesUntil: row.updatesUntil?.toISOString() ?? null } : null,
  }
}
