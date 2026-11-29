import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { HostingAttentionItem, HostingAttentionKind, HostingAttentionPage, HostingAttentionReason } from '@/modules/hosting/domain/operations-attention'
import { hostingRenewalHorizon } from '@/modules/hosting/domain/services'

const pageSize = 20
const provisioningWhere = { status: { in: ['PENDING', 'PROVISIONING', 'FAILED'] } } satisfies Prisma.HostingServiceWhereInput
const serviceSelect = {
  id: true, label: true, hostname: true, status: true, nextDueAt: true, createdAt: true,
  product: { select: { fulfillment: true } },
  actions: {
    where: { kind: { not: 'REVEAL' } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1,
    select: { kind: true, status: true, createdAt: true, finishedAt: true },
  },
  cloudOperations: {
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 1,
    select: { command: true, status: true, updatedAt: true },
  },
} satisfies Prisma.HostingServiceSelect

type Service = Prisma.HostingServiceGetPayload<{ select: typeof serviceSelect }>
type RenewalIssue = { serviceId: number; at: Date; reason: 'WALLET_RENEWAL_FAILED' | 'PAID_RENEWAL_FAILED' }

function renewalFailures() {
  // Use the current term and same customer on both existing evidence sources.
  // The guarded cast lets valid renewal metadata coexist with legacy orders.
  return Prisma.sql`
    WITH current_term AS (
      SELECT s.id, s."userId", to_char(s."nextDueAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS due
      FROM "HostingService" s
      WHERE s.status IN ('ACTIVE', 'SUSPENDED') AND s.cycle <> 'HOURLY' AND s."nextDueAt" IS NOT NULL
    ), failed_job AS (
      SELECT o."userId", j."updatedAt" AS at,
        CASE WHEN o.meta IS JSON OBJECT THEN o.meta::jsonb END AS meta
      FROM "FulfillmentJob" j
      JOIN "Order" o ON o.id = j."orderId" AND o.status = 'PAID'
      JOIN "Invoice" i ON i."orderId" = o.id AND i."userId" = o."userId" AND i.status = 'PAID'
      WHERE j.kind = 'HOSTING_RENEW' AND j.status = 'FAILED'
    ), signals AS (
      SELECT s.id AS "serviceId", n."createdAt" AS at, 'WALLET_RENEWAL_FAILED'::text AS reason
      FROM current_term s
      JOIN "UserNotification" n ON n."dedupeKey" = ('hosting:' || s.id || ':renew-failed:' || s.due)
        AND n."userId" = s."userId" AND n.kind = 'HOSTING'
      UNION ALL
      SELECT s.id, j.at, 'PAID_RENEWAL_FAILED'
      FROM failed_job j
      JOIN current_term s ON s."userId" = j."userId" AND j.meta ->> 'serviceId' = s.id::text
        AND j.meta ->> 'dueAt' = s.due AND j.meta ->> 'kind' = 'hosting-renewal'
    )
    SELECT DISTINCT ON ("serviceId") "serviceId", at, reason
    FROM signals ORDER BY "serviceId", at DESC, reason
  `
}

function provisioningReason(service: Service): HostingAttentionReason {
  const operation = service.cloudOperations[0]
  switch (operation?.command === 'CREATE' ? operation.status : null) {
    case 'BLOCKED': return 'PROVISIONING_BLOCKED'
    case 'PENDING':
    case 'UNKNOWN': return 'PROVISIONING_UNCERTAIN'
    case 'QUEUED': return 'PROVISIONING_QUEUED'
    case 'RUNNING': return 'PROVISIONING_RUNNING'
    case 'FAILED': return 'PROVISIONING_FAILED'
  }
  if (service.status === 'FAILED') return 'PROVISIONING_FAILED'
  return service.product.fulfillment === 'MANUAL' ? 'MANUAL_DELIVERY' : 'AWAITING_PROVISIONING'
}

function item(service: Service, reason: HostingAttentionReason, issueAt: Date): HostingAttentionItem {
  const action = service.actions[0]
  const actionAt = action && (action.finishedAt || action.createdAt)
  const operation = service.cloudOperations[0]
  const lastServiceAction = operation && (!actionAt || operation.updatedAt > actionAt)
    ? { kind: operation.command, status: operation.status, at: operation.updatedAt.toISOString() }
    : action && actionAt ? { kind: action.kind, status: action.status, at: actionAt.toISOString() } : null
  const failedRenewal = reason === 'WALLET_RENEWAL_FAILED' || reason === 'PAID_RENEWAL_FAILED'
  const lastAction = failedRenewal && (!lastServiceAction || issueAt >= new Date(lastServiceAction.at))
    ? { kind: 'RENEW', status: 'FAILED', at: issueAt.toISOString() }
    : lastServiceAction
  return {
    id: service.id, label: service.label, hostname: service.hostname,
    dueAt: service.nextDueAt?.toISOString() ?? null, issueAt: issueAt.toISOString(), reason, lastAction,
  }
}

export async function cloudAttention(kind: HostingAttentionKind, requestedPage: number, now = new Date()): Promise<HostingAttentionPage> {
  const dueWhere = {
    status: { in: ['ACTIVE', 'SUSPENDED'] }, cycle: { not: 'HOURLY' }, nextDueAt: { lte: hostingRenewalHorizon(now) },
  } satisfies Prisma.HostingServiceWhereInput
  const failures = renewalFailures()
  return db.$transaction(async tx => {
    const [due, provisioning, [renewals]] = await Promise.all([
      tx.hostingService.count({ where: dueWhere }),
      tx.hostingService.count({ where: provisioningWhere }),
      tx.$queryRaw<{ count: number }[]>`SELECT count(*)::int AS count FROM (${failures}) current_failures`,
    ])
    const counts = { DUE: due, PROVISIONING: provisioning, RENEWAL_FAILED: renewals.count }
    const pages = Math.max(1, Math.ceil(counts[kind] / pageSize))
    const page = Math.max(1, Math.min(requestedPage, pages))
    const skip = (page - 1) * pageSize
    let items: HostingAttentionItem[]
    if (kind === 'RENEWAL_FAILED') {
      const issues = await tx.$queryRaw<RenewalIssue[]>`
        SELECT * FROM (${failures}) current_failures ORDER BY at DESC, "serviceId" DESC LIMIT ${pageSize} OFFSET ${skip}
      `
      const services = await tx.hostingService.findMany({ where: { id: { in: issues.map(row => row.serviceId) } }, select: serviceSelect })
      const byId = new Map(services.map(service => [service.id, service]))
      items = issues.flatMap(issue => {
        const service = byId.get(issue.serviceId)
        return service ? [item(service, issue.reason, issue.at)] : []
      })
    } else if (kind === 'DUE') {
      const services = await tx.hostingService.findMany({
        where: dueWhere, orderBy: [{ nextDueAt: 'asc' }, { id: 'asc' }], skip, take: pageSize, select: serviceSelect,
      })
      items = services.flatMap(service => service.nextDueAt
        ? [item(service, service.nextDueAt <= now ? 'OVERDUE' : 'DUE_SOON', service.nextDueAt)] : [])
    } else {
      const services = await tx.hostingService.findMany({
        where: provisioningWhere, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], skip, take: pageSize, select: serviceSelect,
      })
      items = services.map(service => item(service, provisioningReason(service), service.createdAt))
    }
    return { kind, checkedAt: now.toISOString(), page, pages, counts, items }
  }, { isolationLevel: 'RepeatableRead' })
}
