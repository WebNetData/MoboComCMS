import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { StoreError } from '@/modules/store/domain/store'
import { queueBand, startEstimate, type CustomerQueueSummary, type CustomerQueueState } from '@/modules/store/domain/customer-queue'
import { normalizeExpertOperationsPolicy } from '@/modules/store/domain/expert-operations'
import { readJsonSetting } from '@/modules/settings/server'
import { listEligibleExperts, stepForTemplate } from './routing'

const pendingBuyer = (now: Date) => ({ OR: [
  { supportTickets: { some: { status: 'PENDING', expertRequestKey: { startsWith: 'store:' } } } },
  { secureRequests: { some: { status: 'OPEN', expiresAt: { gt: now } } } },
  { serviceCharges: { some: { OR: [{ status: 'OFFERED', expiresAt: { gt: now } }, { status: 'ACCEPTED', childOrder: { is: { invoice: { is: { status: 'UNPAID' } } } } }] } } },
] }) satisfies Prisma.OrderWhereInput

export async function customerQueueSummary(orderId: number, userId: number, now = new Date()): Promise<CustomerQueueSummary | null> {
  const order = await db.order.findFirst({ where: { id: orderId, userId, status: 'PAID', invoice: { is: { userId, status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } } }, select: {
    id: true, createdAt: true, storeWorkStartedAt: true, invoice: { select: { paidAt: true } },
    productDelivery: { select: { status: true } }, expertWork: { select: { status: true } },
    returns: { where: { status: 'REFUNDED' }, select: { id: true } },
    lines: { where: { kind: 'VIRTUAL', deliveryMode: 'MANUAL', sellerId: null, sellerStatus: { not: 'CANCELLED' } }, orderBy: { line: 'asc' }, select: { id: true, productId: true, name: true, delivery: { select: { id: true } } } },
  } })
  if (!order) throw new StoreError('سفارش پیدا نشد', 404)
  if (!order.lines.length) return null
  const unfulfilled = order.lines.filter(line => !line.delivery)
  let state: CustomerQueueState
  if (order.returns.length || ['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) state = 'UNAVAILABLE'
  else if (!unfulfilled.length) state = 'COMPLETED'
  else if (await db.order.count({ where: { id: orderId, ...pendingBuyer(now) } })) state = 'WAITING_CUSTOMER'
  else if (await db.orderInputAmendment.count({ where: { orderId, status: 'REQUESTED', erasedAt: null, expiresAt: { gt: now } } })) state = 'WAITING_REVIEW'
  else if (order.expertWork?.status === 'HELD') state = 'ON_HOLD'
  else if (order.storeWorkStartedAt || order.expertWork || order.productDelivery?.status !== 'PENDING') state = 'IN_PROGRESS'
  else state = 'QUEUED'
  const policy = state === 'QUEUED' ? normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1')) : null
  const online = state === 'QUEUED' ? await listEligibleExperts(db) : []
  const services = await Promise.all([...unfulfilled, ...order.lines.filter(line => line.delivery)].slice(0, 20).map(async line => {
    if (state !== 'QUEUED' || line.delivery || !line.productId) return { lineId: line.id, name: line.name, rank: null, estimate: { reason: 'NOT_QUEUED' } as const }
    const queued: Prisma.OrderWhereInput = {
      status: 'PAID', invoice: { is: { status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } },
      storeWorkStartedAt: null, expertWork: { is: null }, productDelivery: { is: { status: 'PENDING' } },
      returns: { none: { status: 'REFUNDED' } },
      lines: { some: { productId: line.productId, kind: 'VIRTUAL', deliveryMode: 'MANUAL', sellerId: null, sellerStatus: { not: 'CANCELLED' }, delivery: { is: null } } },
      NOT: pendingBuyer(now),
      AND: [{ OR: [{ invoice: { is: { paidAt: { lt: order.invoice?.paidAt || order.createdAt } } } }, { invoice: { is: { paidAt: order.invoice?.paidAt || order.createdAt } }, id: { lt: orderId } }] }, { lines: { none: { inputAmendments: { some: { status: 'REQUESTED', erasedAt: null, expiresAt: { gt: now } } } } } }],
    }
    const skill = stepForTemplate(policy?.templates.find(template => template.productId === line.productId))?.skill
    const candidates = online.filter(candidate => (!candidate.productIds.length || candidate.productIds.includes(line.productId!)) && (!skill || candidate.skills.includes(skill)))
    const [ahead, samples] = await Promise.all([
      db.order.count({ where: queued }),
      db.order.findMany({ where: { status: 'PAID', user: { is: { status: 'ACTIVE', erasedAt: null } }, invoice: { is: { status: 'PAID', paidAt: { not: null } } }, storeWorkStartedAt: { gte: new Date(now.getTime() - 30 * 86400000), lte: now }, returns: { none: { status: 'REFUNDED' } }, lines: { some: { productId: line.productId, kind: 'VIRTUAL', deliveryMode: 'MANUAL', sellerId: null } } }, orderBy: { storeWorkStartedAt: 'desc' }, take: 40, select: { id: true, createdAt: true, storeWorkStartedAt: true, invoice: { select: { paidAt: true } } } }),
    ])
    // Conservative historical markers close amendment windows but are not proof
    // of an observed manual start. Only the canonical explicit-init audit supplies
    // timing evidence; do not turn an ambiguous legacy fence into an ETA.
    const starts = samples.length ? await db.auditLog.findMany({ where: { action: 'store.expert_work.initialize', targetType: 'order', targetId: { in: samples.map(sample => String(sample.id)) }, createdAt: { gte: new Date(now.getTime() - 30 * 86400000), lte: now } }, orderBy: { createdAt: 'asc' }, take: 200, select: { targetId: true, createdAt: true } }) : []
    const started = new Map<string, Date>()
    for (const audit of starts) if (!started.has(audit.targetId)) started.set(audit.targetId, audit.createdAt)
    const waits = samples.flatMap(sample => { const at = started.get(String(sample.id)); return sample.invoice?.paidAt && at ? [at.getTime() - sample.invoice.paidAt.getTime()] : [] })
    return { lineId: line.id, name: line.name, rank: queueBand(ahead), estimate: order.invoice?.paidAt ? startEstimate(order.invoice.paidAt, waits, now, candidates.length > 0) : { reason: 'INSUFFICIENT_HISTORY' } as const }
  }))
  return { version: 1, asOf: now.toISOString(), state, services, approximate: true, truncated: order.lines.length > 20 }
}
