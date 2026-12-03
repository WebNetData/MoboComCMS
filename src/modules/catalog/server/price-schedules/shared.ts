import { createHash } from 'node:crypto'
import type { Prisma, ProductPriceSchedule } from '@prisma/client'
import { PriceScheduleError } from '@/modules/catalog/domain/price-schedules'
import { minorToDecimal } from '@/shared/money'

export const hashPriceBasis = (value: unknown) => createHash('sha256').update(JSON.stringify(value, (_key, value) => typeof value === 'bigint' ? value.toString() : value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value)).digest('hex')
export const productPriceSelect = { id: true, name: true, kind: true, currency: true, pricingMode: true, openAmount: true, active: true, approval: true, price: true, priceMinor: true, memberPriceMinor: true, compareAtMinor: true, saleEndsAt: true } satisfies Prisma.ProductSelect
export const variantPriceSelect = { id: true, name: true, attributes: true, active: true, price: true, priceMinor: true, memberPriceMinor: true, compareAtMinor: true } satisfies Prisma.ProductVariantSelect
export async function priceTarget(tx: Prisma.TransactionClient, productId: number, variantId: number | null) {
  const product = await tx.product.findFirst({ where: { id: productId, sellerId: null }, select: productPriceSelect })
  if (!product) throw new PriceScheduleError('محصول پیدا نشد', 404)
  if (product.pricingMode !== 'FIXED' || product.openAmount) throw new PriceScheduleError('زمان‌بندی قیمت ثابت برای این نوع قیمت‌گذاری فعال نیست', 422)
  const variant = variantId ? await tx.productVariant.findFirst({ where: { id: variantId, productId }, select: variantPriceSelect }) : null
  if (variantId && !variant) throw new PriceScheduleError('طرح محصول پیدا نشد', 404)
  return { product, variant, basis: hashPriceBasis({ product, variant }) }
}
export function priceScheduleView(row: ProductPriceSchedule) {
  return { id: row.id, variantId: row.variantId, currency: row.currency, price: minorToDecimal(row.priceMinor, row.currency), compareAt: row.compareAtMinor ? minorToDecimal(row.compareAtMinor, row.currency) : '', memberPrice: row.memberPriceMinor ? minorToDecimal(row.memberPriceMinor, row.currency) : '', activate: row.activate, runAt: row.runAt.toISOString(), status: row.status, reason: row.reason, version: row.version, createdAt: row.createdAt.toISOString(), decidedAt: row.decidedAt?.toISOString() || null }
}
export async function priceScheduleAudit(tx: Prisma.TransactionClient, actor: { id: number; email: string }, scheduleId: number, productId: number, action: string) {
  await tx.auditLog.create({ data: { actorUserId: actor.id, actorEmail: actor.email, action: `catalog.price_schedule.${action}`, targetType: 'product', targetId: String(productId), metadata: JSON.stringify({ scheduleId }) } })
}
