import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { cloudOrderMeta } from '@/modules/checkout/domain/surface'
import { hostingRenewalHorizon } from '@/modules/hosting/domain/services'
import { renewalWalletReasonLabels, type HostingRenewalHistory, type RenewalInvoice, type RenewalWalletFailure } from '@/modules/hosting/domain/workspace'

const RENEWAL_PREVIEW_LIMIT = 6

type ServiceTerm = { id: number; nextDueAt: Date | null }

const walletReason = (body: string): RenewalWalletFailure['reason'] => body.includes(renewalWalletReasonLabels.balance) ? 'balance' : 'payment'

const walletFailurePrefix = (serviceId: number) => `hosting:${serviceId}:renew-failed:`

export async function currentRenewalWalletFailures(userId: number, services: ServiceTerm[]) {
  const keys = new Map(services.flatMap(({ id, nextDueAt }) => nextDueAt
    ? [[walletFailurePrefix(id) + nextDueAt.toISOString(), id] as const] : []))
  const found = new Map<number, RenewalWalletFailure>()
  if (!keys.size) return found
  const notices = await db.userNotification.findMany({
    where: { userId, kind: 'HOSTING', dedupeKey: { in: [...keys.keys()] } },
    select: { dedupeKey: true, createdAt: true, bodyFa: true },
  })
  for (const notice of notices) {
    const id = keys.get(notice.dedupeKey)
    if (id !== undefined) found.set(id, { at: notice.createdAt.toISOString(), reason: walletReason(notice.bodyFa) })
  }
  return found
}

/** The service record already passed through the Hosting admin guard. Join the existing financial and lifecycle records. */
export async function adminRenewalHistory(service: { id: number; userId: number }, now: Date): Promise<HostingRenewalHistory> {
  const recentLimit = 12
  const prefix = walletFailurePrefix(service.id)
  const [rows, failures] = await Promise.all([
    recentRenewalOrders(service, recentLimit),
    db.userNotification.findMany({
      where: { userId: service.userId, kind: 'HOSTING', dedupeKey: { startsWith: prefix } },
      orderBy: { id: 'desc' }, take: recentLimit, select: { id: true, dedupeKey: true, createdAt: true, bodyFa: true },
    }),
  ])
  const [actions, jobs] = rows.length ? await Promise.all([
    db.hostingAction.findMany({
      where: { serviceId: service.id, kind: 'RENEW', idempotencyKey: { in: rows.map(order => `renew:order:${order.id}`) } },
      select: { idempotencyKey: true, status: true },
    }),
    db.fulfillmentJob.findMany({
      where: { kind: 'HOSTING_RENEW', dedupeKey: { in: rows.map(order => `HOSTING_RENEW:order:${order.id}`) } },
      select: { orderId: true, status: true, attempts: true },
    }),
  ]) : [[], []]
  const applied = new Map(actions.map(action => [action.idempotencyKey, action.status]))
  const delivery = new Map(jobs.map(job => [job.orderId, job]))
  return {
    invoices: rows.map(order => {
      const invoice = order.invoice
      const action = applied.get(`renew:order:${order.id}`)
      const job = delivery.get(order.id)
      return {
        id: order.id, number: invoice?.number ?? null, dueAt: order.dueAt, at: order.createdAt.toISOString(),
        status: invoice?.status === 'UNPAID' && invoice.expiresAt && invoice.expiresAt <= now ? 'EXPIRED' : invoice?.status ?? order.status,
        amountMinor: (invoice?.totalMinor ?? order.totalMinor).toString(), currency: invoice?.currency ?? order.currency,
        method: order.idempotencyKey?.startsWith(`hosting-renew-${service.id}-`) ? 'wallet' : 'manual',
        delivery: action === 'DONE' ? 'applied' : action === 'FAILED' ? 'refunded' : job?.status === 'FAILED' ? 'failed'
          : job?.status === 'PROCESSING' ? 'processing' : invoice?.status === 'PAID' ? 'pending' : null,
        attempts: job?.attempts ?? null,
      }
    }),
    walletFailures: failures.flatMap(notice => {
      const dueAt = notice.dedupeKey.slice(prefix.length)
      return Number.isFinite(Date.parse(dueAt)) ? [{ id: notice.id, dueAt, at: notice.createdAt.toISOString(), reason: walletReason(notice.bodyFa) }] : []
    }),
  }
}

async function recentRenewalOrders(service: { id: number; userId: number }, limit: number) {
  const select = {
    id: true, idempotencyKey: true, meta: true, status: true, totalMinor: true, currency: true, createdAt: true,
    invoice: { select: { userId: true, number: true, status: true, totalMinor: true, currency: true, expiresAt: true } },
  } satisfies Prisma.OrderSelect
  const matched: (Prisma.OrderGetPayload<{ select: typeof select }> & { dueAt: string | null })[] = []
  let before: number | undefined
  const batchSize = 100
  do {
    const candidates = await db.order.findMany({
      where: {
        userId: service.userId, id: { lt: before },
        AND: [{ meta: { contains: '"hosting-renewal"' } }, { meta: { contains: String(service.id) } }],
      },
      orderBy: { id: 'desc' }, take: batchSize, select,
    })
    for (const order of candidates) {
      const meta = cloudOrderMeta(order.meta)
      if (meta?.kind !== 'hosting-renewal' || meta.serviceId !== service.id || (order.invoice && order.invoice.userId !== service.userId)) continue
      const dueAt = typeof meta.dueAt === 'string' && Number.isFinite(Date.parse(meta.dueAt)) ? meta.dueAt : null
      matched.push({ ...order, dueAt })
      if (matched.length === limit) return matched
    }
    if (candidates.length < batchSize) break
    before = candidates.at(-1)?.id
  } while (before !== undefined)
  return matched
}

/** Match only invoices for the same owner, service and still-current term. */
export async function findCurrentRenewalInvoices(userId: number, services: ServiceTerm[], now: Date, client: Pick<Prisma.TransactionClient, 'order'> = db) {
  const terms = new Map(services.flatMap(({ id, nextDueAt }) => nextDueAt ? [[id, nextDueAt.toISOString()] as const] : []))
  const found = new Map<number, RenewalInvoice>()
  if (!terms.size) return found

  const where: Prisma.OrderWhereInput = {
    userId,
    meta: { contains: '"hosting-renewal"' },
    AND: [
      { OR: [...new Set(terms.values())].map(dueAt => ({ meta: { contains: dueAt } })) },
      { OR: [
        { status: 'PAID', invoice: { is: { userId, status: 'PAID' } } },
        { status: 'PENDING', invoice: { is: { userId, status: 'UNPAID', OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } },
      ] },
    ],
  }
  // Paid orders take precedence even if a new checkout was subsequently opened.
  const cursorOrder = [{ status: 'asc' }, { id: 'desc' }] satisfies Prisma.OrderOrderByWithRelationInput[]
  let cursor: number | undefined
  const batchSize = 100
  do {
    const rows = await client.order.findMany({
      where, orderBy: cursorOrder, take: batchSize,
      ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }),
      select: { id: true, meta: true, invoice: { select: { number: true, status: true, totalMinor: true, currency: true } } },
    })
    for (const row of rows) {
      const meta = cloudOrderMeta(row.meta)
      const id = meta?.serviceId
      if (meta?.kind !== 'hosting-renewal' || typeof id !== 'number' || !terms.has(id) || meta.dueAt !== terms.get(id) || found.has(id) || !row.invoice) continue
      const { number, status, totalMinor, currency } = row.invoice
      if (status === 'PAID' || status === 'UNPAID') found.set(id, { number, status, amountMinor: totalMinor.toString(), currency })
    }
    if (rows.length < batchSize || found.size === terms.size) break
    cursor = rows.at(-1)?.id
  } while (cursor !== undefined)
  return found
}

export async function failedPaidRenewalJob(userId: number, invoice: RenewalInvoice | null) {
  if (invoice?.status !== 'PAID') return null
  const owned = await db.invoice.findFirst({ where: { number: invoice.number, userId, status: 'PAID' }, select: { id: true, orderId: true } })
  if (!owned?.orderId) return null
  const job = await db.fulfillmentJob.findUnique({ where: { dedupeKey: 'HOSTING_RENEW:order:' + owned.orderId }, select: { id: true, invoiceId: true, status: true, availableAt: true } })
  return job?.invoiceId === owned.id && job.status === 'FAILED' ? job : null
}

export async function cloudServiceRenewals(userId: number, now = new Date()) {
  const where = {
    userId,
    cycle: { not: 'HOURLY' },
    status: { in: ['ACTIVE', 'SUSPENDED'] },
    nextDueAt: { lte: hostingRenewalHorizon(now) },
  }
  const [services, renewalsTotal] = await Promise.all([
    db.hostingService.findMany({
      where, orderBy: [{ nextDueAt: 'asc' }, { id: 'asc' }], take: RENEWAL_PREVIEW_LIMIT,
      select: { id: true, label: true, status: true, nextDueAt: true, priceMinor: true, currency: true },
    }),
    db.hostingService.count({ where }),
  ])
  const [invoices, walletFailures] = await Promise.all([
    findCurrentRenewalInvoices(userId, services, now),
    currentRenewalWalletFailures(userId, services),
  ])
  const renewals = services.flatMap(row => row.nextDueAt ? [{
    id: row.id, label: row.label, status: row.status, dueAt: row.nextDueAt.toISOString(), overdue: row.nextDueAt <= now,
    renewable: row.priceMinor > 0n, amountMinor: row.priceMinor.toString(), currency: row.currency,
    invoice: invoices.get(row.id) ?? null, walletFailedAt: walletFailures.get(row.id)?.at ?? null, walletFailure: walletFailures.get(row.id) ?? null,
  }] : [])
  return { renewals, renewalsTotal }
}
