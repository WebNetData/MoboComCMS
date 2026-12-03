import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm, getRawToken } from '@/modules/identity/server/access'
import { scheduledPrice, PriceScheduleError } from '@/modules/catalog/domain/price-schedules'
import { lockProductPricing } from '@/modules/catalog/server/price-history'
import { enqueue } from '@/modules/operations/server/enqueue'
import { hashPriceBasis, priceTarget, priceScheduleView, priceScheduleAudit, productPriceSelect, variantPriceSelect } from './shared'

export async function inspectPriceSchedules(productId: number) {
  const row = await db.product.findFirst({ where: { id: productId, sellerId: null }, select: { ...productPriceSelect, variants: { orderBy: { id: 'asc' }, take: 201, select: variantPriceSelect } } })
  if (!row) throw new PriceScheduleError('محصول پیدا نشد', 404)
  const { variants: allVariants, ...product } = row, variants = allVariants.slice(0, 200)
  const supported = product.pricingMode === 'FIXED' && !product.openAmount
  const targets = supported ? [null, ...variants].map(variant => ({ variantId: variant?.id || null, basis: hashPriceBasis({ product, variant }) })) : []
  const [pending, history] = await Promise.all([
    db.productPriceSchedule.findMany({ where: { productId, status: 'SCHEDULED' }, orderBy: [{ runAt: 'asc' }, { id: 'asc' }], take: 201 }),
    db.productPriceSchedule.findMany({ where: { productId, status: { not: 'SCHEDULED' } }, orderBy: { id: 'desc' }, take: 50 }),
  ])
  const rows = [...pending, ...history]
  return { supported, currency: product.currency, variants: variants.map(variant => ({ id: variant.id, name: variant.name, active: variant.active })), variantsTruncated: allVariants.length > 200, targets, schedules: rows.map(priceScheduleView) }
}

export async function createPriceSchedule(req: NextRequest, productId: number, input: Record<string, unknown>, now = new Date()) {
  const token = await getRawToken(req)
  return db.$transaction(async tx => {
    if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '') && Number.isSafeInteger(Number(token?.uid))) await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${Number(token!.uid)} FOR UPDATE`
    const actor = await requirePerm(req, 'cms.products', tx)
    if (!actor) throw new PriceScheduleError('دسترسی مجاز نیست', 403)
    await lockProductPricing(tx, productId)
    const product = await tx.product.findFirst({ where: { id: productId, sellerId: null }, select: { currency: true } })
    if (!product) throw new PriceScheduleError('محصول پیدا نشد', 404)
    const replay = typeof input.requestKey === 'string' ? await tx.productPriceSchedule.findUnique({ where: { requestKey: input.requestKey } }) : null
    const price = scheduledPrice(input, replay?.currency || product.currency), requestHash = hashPriceBasis({ productId, ...price })
    if (replay) {
      if (replay.createdById !== actor.id || replay.requestHash !== requestHash) throw new PriceScheduleError('شناسهٔ درخواست با برنامهٔ دیگری ثبت شده است', 409)
      return priceScheduleView(replay)
    }
    if (price.runAt.getTime() < now.getTime() + 60_000 || price.runAt.getTime() > now.getTime() + 180 * 86400000) throw new PriceScheduleError('زمان اجرا باید از یک دقیقه تا ۱۸۰ روز آینده باشد')
    const target = await priceTarget(tx, productId, price.variantId)
    if (target.basis !== price.expected) throw new PriceScheduleError('اطلاعات قیمت تغییر کرده است؛ برنامه را با اطلاعات تازه ثبت کنید', 409)
    if (price.activate && (target.variant?.active || !target.product.active || target.product.approval !== 'APPROVED')) throw new PriceScheduleError('فعال‌سازی زمان‌دار فقط برای طرح غیرفعالِ محصول منتشرشده است', 422)
    if (await tx.productPriceSchedule.count({ where: { productId, variantId: price.variantId, status: 'SCHEDULED' } })) throw new PriceScheduleError('برای این قیمت برنامهٔ فعال وجود دارد؛ ابتدا آن را لغو کنید', 409)
    if (await tx.productPriceSchedule.count({ where: { productId, status: 'SCHEDULED' } }) >= 200) throw new PriceScheduleError('برای هر محصول تا ۲۰۰ برنامهٔ در انتظار اجرا مجاز است', 409)
    const row = await tx.productPriceSchedule.create({ data: { productId, variantId: price.variantId, createdById: actor.id, authAt: typeof token?.authAt === 'number' ? token.authAt : null, authMethod: typeof token?.authMethod === 'string' ? token.authMethod : '', requestKey: price.requestKey, requestHash, basis: price.expected, currency: product.currency, priceMinor: price.priceMinor, compareAtMinor: price.compareAtMinor, memberPriceMinor: price.memberPriceMinor, activate: price.activate, runAt: price.runAt } })
    await enqueue('store.price-publication', { scheduleId: row.id }, { dedupeKey: `product-price-schedule:${row.id}`, runAt: row.runAt }, tx)
    await priceScheduleAudit(tx, actor, row.id, productId, 'create')
    return priceScheduleView(row)
  })
}

export async function cancelPriceSchedule(req: NextRequest, productId: number, input: Record<string, unknown>) {
  const token = await getRawToken(req)
  if (!Number.isSafeInteger(input.id) || !Number.isSafeInteger(input.version)) throw new PriceScheduleError('برنامه یا نسخهٔ آن معتبر نیست')
  return db.$transaction(async tx => {
    if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '') && Number.isSafeInteger(Number(token?.uid))) await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${Number(token!.uid)} FOR UPDATE`
    const actor = await requirePerm(req, 'cms.products', tx)
    if (!actor) throw new PriceScheduleError('دسترسی مجاز نیست', 403)
    await lockProductPricing(tx, productId)
    const existing = await tx.productPriceSchedule.findFirst({ where: { id: Number(input.id), productId } })
    if (existing?.status === 'CANCELLED' && existing.version === Number(input.version) + 1) return { cancelled: true }
    const claim = await tx.productPriceSchedule.updateMany({ where: { id: Number(input.id), productId, status: 'SCHEDULED', version: Number(input.version) }, data: { status: 'CANCELLED', version: { increment: 1 }, decidedAt: new Date() } })
    if (!claim.count) throw new PriceScheduleError('برنامه اجرا شده یا هم‌زمان تغییر کرده است', 409)
    await priceScheduleAudit(tx, actor, Number(input.id), productId, 'cancel')
    return { cancelled: true }
  })
}
