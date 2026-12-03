import { db } from '@/platform/database/prisma'
import { resolveCurrentUser, adminNeedsTwoFactor } from '@/modules/identity/server/access'
import { hasPermission } from '@/modules/identity/rbac'
import { isModuleEnabled } from '@/extensions/server/modules'
import { prepareProductPriceCapture, capturePublicProductPrices } from '@/modules/catalog/server/price-history'
import { enqueue } from '@/modules/operations/server/enqueue'
import { contentChanged } from '@/modules/content/server/events'
import { legacyNumber } from '@/shared/money'
import { PriceScheduleError } from '@/modules/catalog/domain/price-schedules'
import { priceTarget, priceScheduleAudit } from './shared'

export async function publishScheduledPrice(payload: Record<string, unknown>, now = new Date()) {
  const id = Number(payload.scheduleId)
  if (!Number.isSafeInteger(id) || id < 1) throw new PriceScheduleError('برنامه معتبر نیست')
  const row = await db.productPriceSchedule.findUnique({ where: { id } })
  if (!row) return { skipped: 'missing' }
  const result = await db.$transaction(async tx => {
    if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '')) await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${row.createdById} FOR UPDATE`
    const before = await prepareProductPriceCapture(tx, row.productId)
    const schedule = await tx.productPriceSchedule.findUniqueOrThrow({ where: { id } })
    if (schedule.status !== 'SCHEDULED') return { status: schedule.status }
    if (schedule.runAt > now) {
      await enqueue('store.price-publication', { scheduleId: id }, { dedupeKey: `product-price-schedule:${id}:not-before:${schedule.runAt.getTime()}`, runAt: schedule.runAt }, tx)
      return { status: 'NOT_DUE' }
    }
    if (!await isModuleEnabled('store')) {
      const runAt = new Date(now.getTime() + 3600000)
      await enqueue('store.price-publication', { scheduleId: id }, { dedupeKey: `product-price-schedule:${id}:deferred:${Math.floor(runAt.getTime() / 3600000)}`, runAt }, tx)
      return { status: 'DEFERRED' }
    }
    const actor = await resolveCurrentUser(schedule.createdById, schedule.authAt, tx, schedule.authMethod || undefined)
    let reason = !actor || actor.role !== 'ADMIN' || await adminNeedsTwoFactor(actor, tx) || actor.roleId != null && !hasPermission(actor.permissions || [], 'cms.products') ? 'AUTHORITY_CHANGED' : ''
    let target: Awaited<ReturnType<typeof priceTarget>> | null = null
    try { target = await priceTarget(tx, schedule.productId, schedule.variantId) } catch (error) { if (!(error instanceof PriceScheduleError)) throw error; reason ||= 'TARGET_CHANGED' }
    if (!target || target.basis !== schedule.basis || target.product.currency !== schedule.currency) reason ||= 'PRICE_BASIS_CHANGED'
    const claimed = await tx.productPriceSchedule.updateMany({ where: { id, status: 'SCHEDULED', version: schedule.version }, data: { status: reason ? 'CONFLICT' : 'APPLIED', reason, version: { increment: 1 }, decidedAt: now } })
    if (claimed.count !== 1) throw new PriceScheduleError('برنامه هم‌زمان تغییر کرد', 409)
    if (reason || !target || !actor) { await priceScheduleAudit(tx, actor || { id: schedule.createdById, email: '' }, id, schedule.productId, 'conflict'); return { status: 'CONFLICT', reason } }
    const data = { price: legacyNumber(schedule.priceMinor, schedule.currency), priceMinor: schedule.priceMinor, compareAtMinor: schedule.compareAtMinor, memberPriceMinor: schedule.memberPriceMinor }
    if (schedule.variantId) {
      const changed = await tx.productVariant.updateMany({ where: { id: schedule.variantId, productId: schedule.productId, priceMinor: target.variant!.priceMinor, active: target.variant!.active }, data: { ...data, ...(schedule.activate ? { active: true } : {}) } })
      if (!changed.count) throw new PriceScheduleError('طرح هم‌زمان تغییر کرد', 409)
    } else {
      const changed = await tx.product.updateMany({ where: { id: schedule.productId, currency: schedule.currency, pricingMode: 'FIXED', priceMinor: target.product.priceMinor }, data })
      if (!changed.count) throw new PriceScheduleError('قیمت هم‌زمان تغییر کرد', 409)
    }
    await capturePublicProductPrices(tx, schedule.productId, before, now)
    await priceScheduleAudit(tx, actor, id, schedule.productId, 'apply')
    return { status: 'APPLIED' }
  })
  // Repeat invalidation on a committed replay too; a crash between commit and this hook must not retain an old public price.
  if (result.status === 'APPLIED') { const current = await db.product.findUnique({ where: { id: row.productId } }); if (current) contentChanged({ type: 'product', id: current.id }, current, current) }
  return result
}
