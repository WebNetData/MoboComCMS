import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { createInvoiceForOrder } from '@/modules/billing/server/billing'
import { legacyNumber, minorToDecimal, toMinor } from '@/shared/money'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { source, identifier, revision, safeText, serviceMessage, serviceAudit, db, StoreError, type ServiceActor } from './shared'
import { readOrderServices } from './read'
import { isModuleEnabled } from '@/extensions/server/modules'
import { assertAlternativesResolved, availableAlternative } from './alternative-state'

/** Both supplemental work and an accepted replacement use the same invoice owner. */
export async function createServiceChargeInvoice(tx: Prisma.TransactionClient, sourceOrder: { id: number; userId: number }, row: { id: number; amountMinor: bigint; currency: string; title: string }) {
  const { id, amountMinor, currency, title } = row
  const key = `store-supplement:${id}`
  const child = await tx.order.create({
    data: {
      userId: sourceOrder.userId, totalMinor: amountMinor, totalAmount: legacyNumber(amountMinor, currency),
      currency, status: 'PENDING', idempotencyKey: key,
      meta: JSON.stringify({ kind: 'store-supplement', sourceOrderId: sourceOrder.id, chargeId: id, title }),
    },
  })
  await createInvoiceForOrder({
    orderId: child.id, userId: sourceOrder.userId, subtotal: minorToDecimal(amountMinor, currency), currency,
    notes: `هزینه تکمیلی سفارش ${sourceOrder.id}: ${title}`, idempotencyKey: key, dueDays: 1,
  }, tx)
  return child.id
}

/** Approval purchases additional scope through a distinct canonical Order/Invoice. */
export async function changeOrderCharge(req: NextRequest, actor: ServiceActor, orderId: number, staff: boolean, input: Record<string, unknown>) {
  return db.$transaction(async tx => {
    const order = await source(tx, orderId, actor, staff)
    if (order.productDelivery?.status === 'DELIVERED') throw new StoreError('برای سفارش انجام‌شده هزینه تازه ثبت نمی‌شود', 409)
    if (input.action === 'offer' && staff) {
      if (await tx.storeOrderAlternative.count({ where: { orderId, OR: [{ status: 'ACCEPTED' }, availableAlternative(new Date())] } })) {
        throw new StoreError('هزینهٔ این جایگزین از بخش پیشنهادهای جایگزین تعیین می‌شود', 409)
      }
      const title = safeText(input.title, 150), description = safeText(input.description, 2000)
      if (typeof input.amount !== 'string' || !/^\d{1,12}(?:\.\d{1,6})?$/.test(input.amount)) throw new StoreError('مبلغ مثبت و دقیق وارد کنید')
      let amountMinor: bigint
      try { amountMinor = toMinor(input.amount, order.currency) } catch { throw new StoreError('اعشار مبلغ با ارز سفارش سازگار نیست') }
      if (amountMinor <= 0n || amountMinor > 1_000_000_000_000n) throw new StoreError('مبلغ خارج از محدوده است')
      const expiresAt = new Date(String(input.expiresAt))
      if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date() || expiresAt.getTime() > Date.now() + 30 * 86400_000) throw new StoreError('مهلت پیشنهاد باید در سی روز آینده باشد')
      const row = await tx.orderServiceCharge.create({ data: { orderId, createdById: actor.id, title, description, amountMinor, currency: order.currency, expiresAt } })
      await serviceMessage(tx, orderId, actor, true, 'پیشنهاد هزینه تکمیلی ثبت شد. مبلغ و شرح را در بخش هزینه‌های همین سفارش بررسی کنید؛ پرداخت اولیه تغییری نکرده است.')
      await serviceAudit(tx, req, actor, orderId, 'charge.offer', { chargeId: row.id, amountMinor: amountMinor.toString(), currency: order.currency })
    } else {
      const id = identifier(input.chargeId), version = revision(input.version)
      const row = await tx.orderServiceCharge.findFirst({ where: { id, orderId, alternative: null } })
      if (!row) throw new StoreError('پیشنهاد پیدا نشد', 404)
      const action = String(input.action)
      if (staff && action === 'cancel') {
        // Accepted invoices remain independently payable. Never cancel around a concurrent settlement.
        if (row.status !== 'OFFERED') throw new StoreError('فقط پیشنهاد تأییدنشده قابل لغو است', 409)
      } else if (staff || !['accept', 'reject'].includes(action)) throw new StoreError('عملیات مجاز نیست', 403)
      if (row.status === (action === 'accept' ? 'ACCEPTED' : action === 'reject' ? 'REJECTED' : 'CANCELLED') && row.version === version + 1) return readOrderServices(orderId, actor, staff, tx)
      if (row.status !== 'OFFERED' || row.version !== version || row.expiresAt <= new Date()) throw new StoreError('پیشنهاد تغییر کرده یا مهلت آن گذشته است', 409)
      const childOrderId = action === 'accept' ? await createServiceChargeInvoice(tx, order, row) : undefined
      const status = action === 'accept' ? 'ACCEPTED' : action === 'reject' ? 'REJECTED' : 'CANCELLED'
      if ((await tx.orderServiceCharge.updateMany({ where: { id, orderId, version, status: 'OFFERED', expiresAt: { gt: new Date() } }, data: { status, childOrderId, decidedAt: new Date(), version: { increment: 1 } } })).count !== 1) throw new StoreError('پیشنهاد هم‌زمان تغییر کرد', 409)
      await serviceMessage(tx, orderId, actor, staff, action === 'accept' ? 'هزینه تکمیلی تأیید شد؛ انجام بخش اضافه پس از پرداخت فاکتور جداگانه ادامه می‌یابد.' : action === 'reject' ? 'مشتری پیشنهاد هزینه تکمیلی را نپذیرفت.' : 'کارشناس پیشنهاد هزینه تکمیلی را لغو کرد.')
      await serviceAudit(tx, req, actor, orderId, `charge.${action}`, { chargeId: id, version })
    }
    return readOrderServices(orderId, actor, staff, tx)
  })
}

export async function assertOrderChargesSettled(tx: Prisma.TransactionClient, orderId: number) {
  await assertAlternativesResolved(tx, orderId)
  const rows = await tx.orderServiceCharge.findMany({ where: { orderId, alternative: null, OR: [{ status: 'OFFERED', expiresAt: { gt: new Date() } }, { status: 'ACCEPTED' }] }, include: { childOrder: { select: { status: true, totalMinor: true, currency: true, invoice: { select: { status: true, totalMinor: true, currency: true } } } } } })
  if (rows.some(row => row.status === 'OFFERED' || row.childOrder?.status !== 'PAID' || row.childOrder.totalMinor !== row.amountMinor || row.childOrder.currency !== row.currency || row.childOrder.invoice?.status !== 'PAID' || row.childOrder.invoice.totalMinor !== row.amountMinor || row.childOrder.invoice.currency !== row.currency)) throw new StoreError('ابتدا تکلیف پیشنهاد هزینه و پرداخت فاکتور تکمیلی را مشخص کنید', 409, 'SERVICE_CHARGE_PENDING')
}

export async function notifyServiceChargePaid(childOrderId: number) {
  const row = await db.orderServiceCharge.findUnique({ where: { childOrderId }, include: { order: { select: { assigneeId: true } }, childOrder: { select: { status: true, invoice: { select: { status: true } } } } } })
  if (!row || row.status !== 'ACCEPTED' || row.childOrder?.status !== 'PAID' || row.childOrder.invoice?.status !== 'PAID' || row.order.assigneeId === null) return
  await createInboxEvent({ userId: row.order.assigneeId, kind: 'STORE_SERVICE_UPDATE', dedupeKey: `store-charge-paid:${row.id}:${row.order.assigneeId}`, titleEn: 'Supplement paid', titleFa: 'هزینه تکمیلی سفارش پرداخت شد', bodyFa: 'برای ادامه کار، سفارش را بررسی کنید.', href: `/admin/store/orders/${row.orderId}` })
}

export async function serviceChargeNoticeCurrent(event: { userId: number; dedupeKey: string }) {
  if (!await isModuleEnabled('store')) return false
  const match = /^store-charge-paid:(\d+):(\d+)$/.exec(event.dedupeKey)
  if (!match || Number(match[2]) !== event.userId) return false
  const row = await db.orderServiceCharge.findUnique({ where: { id: Number(match[1]) }, include: { order: { select: { assigneeId: true, status: true } }, childOrder: { select: { status: true, invoice: { select: { status: true } } } } } })
  return !!row && row.status === 'ACCEPTED' && row.order.assigneeId === event.userId && row.order.status === 'PAID' && row.childOrder?.status === 'PAID' && row.childOrder.invoice?.status === 'PAID'
}
