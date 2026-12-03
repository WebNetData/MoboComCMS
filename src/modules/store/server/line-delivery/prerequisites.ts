import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { requirePerm } from '@/modules/identity/server/access'
import { lineDeliveryMode, returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import type { LinePrerequisiteView } from '@/modules/store/domain/line-prerequisite'
import { StoreError } from '@/modules/store/domain/store'
import { expertWorkView } from '@/modules/store/server/expert-operations'
import { lockOrderDispatch } from '@/modules/store/server/packing'

type Tx = Prisma.TransactionClient
type Gate = { prerequisiteLineId: number | null; prerequisiteStepKey: string | null }
const pending = ['PENDING', 'PROCESSING', 'PARTIAL']
const sameOrderLine = { id: true, line: true, name: true, accountLabel: true, quantity: true, kind: true, deliveryMode: true,
  product: { select: { digitalMode: true } }, delivery: { select: { status: true, erasedAt: true } },
} as const
const conflict = (message: string) => new StoreError(message, 409, 'LINE_PREREQUISITE')

async function gateContext(tx: Tx, orderId: number) {
  const [work, order, options] = await Promise.all([
    tx.storeExpertWork.findUnique({ where: { orderId } }),
    tx.order.findUnique({ where: { id: orderId },
      select: { status: true, invoice: { select: { status: true } }, productDelivery: { select: { status: true } }, returns: { where: { status: 'REFUNDED' }, select: { lines: true } } },
    }),
    tx.orderLine.findMany({ where: { orderId, kind: 'VIRTUAL', sellerId: null, sellerStatus: { not: 'CANCELLED' } }, orderBy: { line: 'asc' }, select: {
      ...sameOrderLine, prerequisiteLineId: true, prerequisiteStepKey: true, prerequisiteVersion: true,
    } }),
  ])
  return {
    work: work ? expertWorkView(work) : null,
    refunds: order?.returns ?? [],
    active: order?.status === 'PAID' && order.invoice?.status === 'PAID' &&
      !!order.productDelivery && !['CANCELLED', 'RETURNED'].includes(order.productDelivery.status),
    options: options.filter(line => lineDeliveryMode(line) === 'MANUAL'),
  }
}

type Context = Awaited<ReturnType<typeof gateContext>>
type Line = Context['options'][number]
const hasGate = (line: Gate) => line.prerequisiteStepKey !== null || line.prerequisiteLineId !== null
const fullyReturned = (context: Context, line: Line) => returnedLineQuantity(line.line, line.quantity, context.refunds) >= line.quantity

function gateReason(context: Context, line: Line) {
  if (!hasGate(line)) return null
  if (context.work?.status === 'HELD') return 'روند رسیدگی فعلاً متوقف است'
  if (line.prerequisiteStepKey && !context.work?.steps.some(step => step.key === line.prerequisiteStepKey && step.state === 'DONE')) return 'ابتدا مرحلهٔ پیش‌نیاز را تکمیل کنید'
  if (line.prerequisiteLineId) {
    const dependency = context.options.find(item => item.id === line.prerequisiteLineId && item.line < line.line)
    if (!dependency || dependency.delivery?.status !== 'DELIVERED' || dependency.delivery.erasedAt ||
      returnedLineQuantity(dependency.line, dependency.quantity, context.refunds) !== 0) return 'ابتدا تحویل معتبر ردیف پیش‌نیاز را ثبت کنید'
  }
  return null
}

export async function linePrerequisites(orderId: number, manager: boolean): Promise<LinePrerequisiteView[]> {
  const context = await gateContext(db, orderId)
  return context.options.map(line => ({
    lineId: line.id,
    version: line.prerequisiteVersion,
    stepKey: line.prerequisiteStepKey,
    dependsOn: line.prerequisiteLineId,
    blocked: line.delivery ? null : gateReason(context, line),
    editable: manager && context.active && !line.delivery && !fullyReturned(context, line),
    stepOptions: context.work?.steps.map(({ key, label }) => ({ key, label })) ?? [],
    lineOptions: context.options.filter(item => item.line < line.line && !fullyReturned(context, item)).map(item => ({
      id: item.id, label: `ردیف ${(item.line + 1).toLocaleString('fa-IR')} · ${item.name}${item.accountLabel ? ' · ' + item.accountLabel : ''}`,
    })),
  }))
}

export async function setLinePrerequisite(req: NextRequest, actor: { id: number; email: string }, orderId: number, lineId: number, input: Record<string, unknown>) {
  const { version, stepKey, dependsOn } = input
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0 ||
    (stepKey !== null && (typeof stepKey !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(stepKey))) ||
    (dependsOn !== null && (typeof dependsOn !== 'number' || !Number.isInteger(dependsOn) || dependsOn < 1))) throw new StoreError('پیش‌نیاز انتخاب‌شده معتبر نیست')
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    if ((await requirePerm(req, 'orders.manage', tx))?.id !== actor.id) throw new StoreError('فقط مدیر سفارش می‌تواند پیش‌نیاز را تغییر دهد', 403)
    const context = await gateContext(tx, orderId)
    const line = context.options.find(item => item.id === lineId)
    if (!context.active || !line || line.delivery || fullyReturned(context, line)) throw conflict('پیش‌نیاز این ردیف دیگر قابل‌تغییر نیست')
    const same = line.prerequisiteStepKey === stepKey && line.prerequisiteLineId === dependsOn
    if (same && line.prerequisiteVersion === version + 1) return { version: line.prerequisiteVersion }
    if (line.prerequisiteVersion !== version) throw conflict('پیش‌نیاز هم‌زمان تغییر کرد؛ صفحه را تازه کنید')
    if (stepKey && !context.work?.steps.some(step => step.key === stepKey)) throw new StoreError('مرحله باید از روند همین سفارش انتخاب شود')
    if (dependsOn && !context.options.some(item => item.id === dependsOn && item.line < line.line && !fullyReturned(context, item))) throw new StoreError('فقط یکی از ردیف‌های قبلی همین سفارش را انتخاب کنید')
    if (same) return { version }
    const claimed = await tx.orderLine.updateMany({
      where: { id: lineId, orderId, prerequisiteVersion: version, delivery: null },
      data: { prerequisiteStepKey: stepKey, prerequisiteLineId: dependsOn, prerequisiteVersion: { increment: 1 } },
    })
    if (!claimed.count) throw conflict('پیش‌نیاز هم‌زمان تغییر کرد؛ صفحه را تازه کنید')
    await auditAdminStrict({
      req, actor, action: 'store.line.prerequisite', targetType: 'order', targetId: orderId,
      metadata: { lineId, stepKey, dependsOn, version: version + 1 },
    }, tx)
    return { version: version + 1 }
  })
}

export async function canDeliverAfterPrerequisites(tx: Tx, orderId: number, lineId: number, gate: Gate, userId: number) {
  if (!hasGate(gate)) return false
  const context = await gateContext(tx, orderId)
  const line = context.options.find(item => item.id === lineId)
  if (!line || !context.active) throw conflict('پیش‌نیاز این ردیف در دسترس نیست')
  const blocked = gateReason(context, line)
  if (blocked) throw conflict(blocked)
  if (!context.work || context.work.status !== 'ACTIVE') return false
  // The canonical whole-order completion gate still owns the final virtual line.
  const { customerOrderLineDeliveries } = await import('../line-delivery')
  return (await customerOrderLineDeliveries(userId, orderId, false, tx)).some(item =>
    item.lineId !== lineId && item.mode === 'MANUAL' && pending.includes(item.status))
}
