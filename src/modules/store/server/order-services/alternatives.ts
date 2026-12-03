import type { NextRequest } from 'next/server'
import { creditStoreAdjustment } from '@/modules/billing/server/store-adjustments'
import { requirePerm } from '@/modules/identity/server/access'
import { toMinor } from '@/shared/money'
import { alternativeCharge, alternativeScope, alternativeSettlement, availableAlternative } from './alternative-state'
import { createServiceChargeInvoice } from './charges'
import { readOrderServices } from './read'
import { db, identifier, revision, safeText, serviceAudit, serviceMessage, source, StoreError, type ServiceActor } from './shared'

const decisions = {
  'accept-alternative': 'ACCEPTED',
  'reject-alternative': 'REJECTED',
  'cancel-alternative': 'CANCELLED',
} as const

const requestId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const maxAmount = 1_000_000_000_000n

function offerTotal(value: unknown, currency: string) {
  if (typeof value !== 'string' || !/^\d{1,12}(?:\.\d{1,6})?$/.test(value)) throw new StoreError('مبلغ نهایی جایگزین را وارد کنید')
  let amount: bigint
  try { amount = toMinor(value, currency) } catch { throw new StoreError('اعشار مبلغ با ارز سفارش سازگار نیست') }
  if (amount <= 0n || amount > maxAmount) throw new StoreError('مبلغ نهایی خارج از محدوده است')
  return amount
}

export async function changeOrderAlternative(req: NextRequest, actor: ServiceActor, orderId: number, staff: boolean, input: Record<string, unknown>) {
  const action = String(input.action)
  const offering = action === 'offer-alternative'
  const status = decisions[action as keyof typeof decisions]
  if ((!offering && !Object.hasOwn(decisions, action)) || staff !== (offering || status === 'CANCELLED')) {
    throw new StoreError('عملیات مجاز نیست', 403)
  }
  return db.$transaction(async tx => {
    if (staff) {
      const authority = await requirePerm(req, 'orders.manage', tx) || await requirePerm(req, 'store.orders.handle', tx)
      if (authority?.id !== actor.id) throw new StoreError('دسترسی فعلی کافی نیست', 403)
    }
    const order = await source(tx, orderId, actor, staff)
    const now = new Date()
    if (offering) {
      const title = safeText(input.title, 150)
      const description = safeText(input.description, 2000)
      const totalMinor = offerTotal(input.total, order.currency)
      const expiresAt = new Date(typeof input.expiresAt === 'string' ? input.expiresAt : '')
      const requestKey = typeof input.requestKey === 'string' ? input.requestKey.toLowerCase() : ''
      if (!requestId.test(requestKey)) throw new StoreError('شناسهٔ ثبت پیشنهاد معتبر نیست')
      const previous = await tx.storeOrderAlternative.findUnique({ where: { requestKey } })
      if (previous) {
        if (previous.orderId !== orderId || previous.createdById !== actor.id || previous.title !== title ||
          previous.description !== description || previous.totalMinor !== totalMinor || previous.expiresAt.getTime() !== expiresAt.getTime()) {
          throw new StoreError('شناسهٔ پیشنهاد برای اطلاعات دیگری ثبت شده است', 409)
        }
        return readOrderServices(orderId, actor, staff, tx)
      }
      if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= now || expiresAt.getTime() > now.getTime() + 30 * 86_400_000) {
        throw new StoreError('مهلت انتخاب باید در سی روز آینده باشد')
      }
      const scope = await alternativeScope(tx, orderId)
      if (!scope) throw new StoreError('ثبت جایگزین برای این سفارش در دسترس نیست', 409)
      const [active, all] = await Promise.all([
        tx.storeOrderAlternative.count({ where: { orderId, OR: [{ status: 'ACCEPTED' }, availableAlternative(now)] } }),
        tx.storeOrderAlternative.count({ where: { orderId } }),
      ])
      if (active >= 5 || all >= 50) throw new StoreError('سقف پیشنهادهای این سفارش پر شده است', 409)
      if (await tx.storeOrderAlternative.count({ where: { orderId, status: 'ACCEPTED' } })) {
        throw new StoreError('مشتری پیش‌تر یک جایگزین را انتخاب کرده است', 409)
      }
      const amountDeltaMinor = totalMinor - scope.totalMinor
      if (amountDeltaMinor > maxAmount || amountDeltaMinor < -maxAmount) throw new StoreError('اختلاف مبلغ خارج از محدوده است')
      const row = await tx.storeOrderAlternative.create({
        data: { requestKey, orderId, lineId: scope.line.id, createdById: actor.id, title, description, totalMinor, amountDeltaMinor, currency: scope.currency, expiresAt },
      })
      await serviceMessage(tx, orderId, actor, true, 'کارشناس یک راه جایگزین پیشنهاد داده است. شرایط، مبلغ و مهلت تصمیم را در بخش پیشنهادهای جایگزین همین سفارش ببینید.')
      await serviceAudit(tx, req, actor, orderId, 'alternative.offer', { alternativeId: row.id, lineId: row.lineId, amountDeltaMinor: amountDeltaMinor.toString(), currency: row.currency })
      return readOrderServices(orderId, actor, staff, tx)
    }

    const id = identifier(input.alternativeId)
    const version = revision(input.version)
    const row = await tx.storeOrderAlternative.findFirst({ where: { id, orderId }, include: { charge: alternativeCharge } })
    if (!row) throw new StoreError('پیشنهاد جایگزین پیدا نشد', 404)
    if (row.status === status && row.version === version + 1) return readOrderServices(orderId, actor, staff, tx)
    const reopening = staff && row.status === 'ACCEPTED' && alternativeSettlement(row) === 'CLOSED'
    if (row.version !== version || order.productDelivery?.status === 'DELIVERED' || (!reopening && (row.status !== 'OFFERED' || row.expiresAt <= now))) {
      throw new StoreError('پیشنهاد تغییر کرده یا مهلت آن گذشته است؛ سفارش را تازه کنید', 409)
    }

    let chargeId: number | undefined
    if (status === 'ACCEPTED') {
      const scope = await alternativeScope(tx, orderId)
      if (!scope || scope.line.id !== row.lineId || scope.currency !== row.currency || scope.totalMinor + row.amountDeltaMinor !== row.totalMinor ||
        await tx.storeOrderAlternative.count({ where: { orderId, status: 'ACCEPTED' } })) {
        throw new StoreError('شرایط سفارش برای انتخاب این جایگزین تغییر کرده است', 409)
      }
      if (row.amountDeltaMinor > 0n) {
        const charge = await tx.orderServiceCharge.create({
          data: { orderId, createdById: row.createdById, title: row.title, description: row.description, currency: row.currency, amountMinor: row.amountDeltaMinor, expiresAt: row.expiresAt },
        })
        const childOrderId = await createServiceChargeInvoice(tx, scope, charge)
        if ((await tx.orderServiceCharge.updateMany({
          where: { id: charge.id, status: 'OFFERED', version: charge.version },
          data: { childOrderId, status: 'ACCEPTED', decidedAt: now, version: { increment: 1 } },
        })).count !== 1) throw new StoreError('فاکتور جایگزین هم‌زمان تغییر کرد', 409)
        chargeId = charge.id
      } else if (row.amountDeltaMinor < 0n) {
        await creditStoreAdjustment(tx, { orderId, amountMinor: -row.amountDeltaMinor, currency: row.currency, reason: 'ALTERNATIVE_PRICE', key: String(row.id), actorUserId: actor.id })
      }
    }
    if ((await tx.storeOrderAlternative.updateMany({
      where: { id, orderId, version, status: row.status, ...(reopening ? {} : { expiresAt: { gt: new Date() } }) },
      data: { status, chargeId, decidedAt: now, version: { increment: 1 } },
    })).count !== 1) throw new StoreError('پیشنهاد هم‌زمان تغییر کرده است', 409)
    if (status === 'ACCEPTED') {
      await tx.storeOrderAlternative.updateMany({
        where: { orderId, id: { not: id }, ...availableAlternative(now) },
        data: { status: 'CANCELLED', decidedAt: now, version: { increment: 1 } },
      })
    }
    const message = status === 'ACCEPTED'
      ? row.amountDeltaMinor > 0n
        ? 'مشتری جایگزین را پذیرفت. انجام جایگزین بعد از پرداخت فاکتور اختلاف مبلغ ادامه پیدا می‌کند.'
        : row.amountDeltaMinor < 0n ? 'مشتری جایگزین را پذیرفت و اختلاف مبلغ به کیف پول او برگشت.' : 'مشتری جایگزین هم‌قیمت را پذیرفت.'
      : status === 'REJECTED' ? 'مشتری این پیشنهاد جایگزین را رد کرد.' : 'کارشناس این پیشنهاد جایگزین را لغو کرد.'
    await serviceMessage(tx, orderId, actor, staff, message)
    await serviceAudit(tx, req, actor, orderId, `alternative.${status.toLowerCase()}`, { alternativeId: id, lineId: row.lineId, amountDeltaMinor: row.amountDeltaMinor.toString(), chargeId: chargeId ?? row.chargeId, version })
    return readOrderServices(orderId, actor, staff, tx)
  }, { timeout: 15_000 })
}
