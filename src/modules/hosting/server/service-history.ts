import { Prisma, type HostingAction } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import {
  operationStages, walletRenewalFailureActionPrefix, walletRenewalFailureDetail,
  type OperationHistoryPage, type ServiceHistoryEntry, type ServiceHistoryPage,
} from '@/modules/hosting/domain/service-history'
import { DNS_RECORD_ACTION } from '@/modules/hosting/domain/dns-records'
import { presentDnsRecordAction } from '@/modules/hosting/server/domain-dns-records'
import { terminatedActionDetail } from './termination-actions'

const pageSize = 20
type Cursor = { source: ServiceHistoryEntry['source']; id: string; createdAt: Date }

export function readServiceHistoryCursor(value: string | null): Cursor | null | undefined {
  if (value === null) return null
  if (!/^[A-Za-z0-9_-]{1,384}$/.test(value)) return undefined
  try {
    const { source, id, createdAt } = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (source !== 'record' && source !== 'provider' && source !== 'notice') return undefined
    if (typeof id !== 'string' || (source !== 'provider'
      ? !/^\d{1,10}$/.test(id) || Number(id) < 1 || Number(id) > 2_147_483_647
      : !/^[A-Za-z0-9._:-]{1,128}$/.test(id))) return undefined
    if (typeof createdAt !== 'string') return undefined
    const date = new Date(createdAt)
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== createdAt) return undefined
    return { source, id, createdAt: date }
  } catch {
    return undefined
  }
}

/** Tied timestamps order provider requests, actions and legacy notices in that sequence. */
function historyBoundary(cursor: Cursor | null) {
  if (!cursor) return {}
  const { createdAt, source, id } = cursor
  const earlier = { createdAt: { lt: createdAt } }
  return source === 'provider' ? { OR: [earlier, { createdAt, id: { lt: id } }] } : earlier
}

const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }]
type RecordRow = Pick<HostingAction, 'id' | 'kind' | 'status' | 'detail' | 'createdAt' | 'finishedAt'>

// PostgreSQL stores these Prisma timestamps in UTC without a time zone. A
// timestamptz parameter otherwise compares using the database session's zone.
function historyTimestamp(date: Date) {
  return process.env.DATABASE_URL?.startsWith('file:')
    ? Prisma.sql`${date.getTime()}`
    : Prisma.sql`CAST(${date.toISOString().slice(0, -1)} AS TIMESTAMP)`
}

function historyRecords(tx: Prisma.TransactionClient, resource: 'service' | 'domain', target: { id: number; userId: number }, cursor: Cursor | null) {
  const service = resource === 'service'
  const table = service ? Prisma.sql`"HostingAction"` : Prisma.sql`"DomainAction"`
  const targetColumn = service ? Prisma.sql`"serviceId"` : Prisma.sql`"domainId"`
  const visible = service
    ? Prisma.sql`a.kind <> 'REVEAL'`
    : Prisma.sql`(a.kind <> ${DNS_RECORD_ACTION} OR a."actorId" = ${target.userId})`
  const at = cursor ? historyTimestamp(cursor.createdAt) : Prisma.empty
  const boundary = !cursor ? Prisma.empty : cursor.source === 'provider'
    ? Prisma.sql`AND a."createdAt" <= ${at}`
    : cursor.source === 'notice' ? Prisma.sql`AND a."createdAt" < ${at}`
    : Prisma.sql`AND (a."createdAt" < ${at} OR (a."createdAt" = ${at} AND a.id < ${Number(cursor.id)}))`
  const command = service ? Prisma.sql`CASE WHEN o.command = 'CREATE' THEN 'PROVISION' ELSE o.command END` : Prisma.sql`o.command`
  const resultPrefix = 'cloud-result:'

  // Keep the settlement record for operational consumers. Omit its mirror
  // from member history only when its matching completed provider row exists.
  return tx.$queryRaw<RecordRow[]>`
    SELECT a.id, a.kind, a.status, a.detail, a."createdAt", a."finishedAt"
    FROM ${table} a
    WHERE a.${targetColumn} = ${target.id} AND ${visible} ${boundary}
      AND NOT EXISTS (
        SELECT 1 FROM "HostingOperation" o
        WHERE a.status = 'DONE' AND o.status = 'DONE' AND o.${targetColumn} = a.${targetColumn}
          AND a."idempotencyKey" LIKE ${resultPrefix + '%'}
          AND o.id = substr(a."idempotencyKey", CAST(${resultPrefix.length + 1} AS INTEGER))
          AND a.kind = ${command}
      )
    ORDER BY a."createdAt" DESC, a.id DESC LIMIT ${pageSize + 1}`
}

function recordEntry(row: RecordRow, detail: Pick<ServiceHistoryEntry, 'detail' | 'dnsRecordChange' | 'dnsRecordNote' | 'dnsRecordEvidence'>): ServiceHistoryEntry {
  return { id: String(row.id), source: 'record', kind: row.kind, status: row.status,
    createdAt: row.createdAt.toISOString(), updatedAt: row.finishedAt?.toISOString() ?? null, ...detail }
}

function providerOperations(where: Prisma.HostingOperationWhereInput, reader: Pick<Prisma.TransactionClient, 'hostingOperation'>) {
  return reader.hostingOperation.findMany({ where, orderBy, take: pageSize + 1,
    select: { id: true, command: true, status: true, createdAt: true, updatedAt: true } })
}

async function historyPage(local: ServiceHistoryEntry[], remote: Awaited<ReturnType<typeof providerOperations>>): Promise<ServiceHistoryPage> {
  const rows: ServiceHistoryEntry[] = [
    ...remote.map(row => ({ id: row.id, source: 'provider' as const, kind: row.command, status: row.status,
      createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() })),
    ...local,
  ]
  // The stable sort preserves each ledger's DB tie order, including older rows.
  rows.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const result = rows.slice(0, pageSize)
  const last = result[result.length - 1]
  const next = rows.length > pageSize && last
    ? Buffer.from(JSON.stringify({ source: last.source, id: last.id, createdAt: last.createdAt })).toString('base64url')
    : null
  const operations = result.filter(row => row.source === 'provider')
  if (operations.length) {
    const reviews = await db.auditLog.groupBy({
      by: ['targetId'],
      where: { targetType: 'hosting-operation', targetId: { in: operations.map(row => row.id) },
        action: 'hosting.operation.inspect' },
      _max: { createdAt: true },
    })
    const lastReview = new Map(reviews.map(row => [row.targetId, row._max.createdAt?.toISOString()]))
    for (const row of operations) {
      const verificationStartedAt = lastReview.get(row.id)
      if (verificationStartedAt) row.verificationStartedAt = verificationStartedAt
    }
  }
  return { rows: result, next }
}

/** Older renewal failures were written only to the owner's inbox. Return the event, never the message. */
async function legacyRenewalFailures(tx: Prisma.TransactionClient, kind: 'service' | 'domain', target: { id: number; userId: number }, cursor: Cursor | null) {
  const noticePrefix = `${kind === 'service' ? 'hosting' : 'domain'}:${target.id}:renew-failed:`
  const actionPrefix = walletRenewalFailureActionPrefix(target.id)
  const ledger = kind === 'service' ? Prisma.sql`"HostingAction"` : Prisma.sql`"DomainAction"`
  const targetColumn = kind === 'service' ? Prisma.sql`a."serviceId"` : Prisma.sql`a."domainId"`
  const postgres = !process.env.DATABASE_URL?.startsWith('file:')
  const iso = 'yyyy-MM-ddTHH:mm:ss.SSSZ'.replace(/[yMdHmsS]/g, '[0-9]')
  const termKey = postgres
    ? Prisma.sql`n."dedupeKey" ~ ${'^' + noticePrefix + iso.replace('.', '\\.') + '$'}`
    : Prisma.sql`n."dedupeKey" GLOB ${noticePrefix + iso}`
  const at = cursor ? historyTimestamp(cursor.createdAt) : Prisma.empty
  const boundary = !cursor ? Prisma.empty : cursor.source === 'notice'
    ? Prisma.sql`AND (n."createdAt" < ${at} OR (n."createdAt" = ${at} AND n.id < ${Number(cursor.id)}))`
    : Prisma.sql`AND n."createdAt" <= ${at}`
  const notices = await tx.$queryRaw<{ id: number; createdAt: Date }[]>`
    SELECT n.id, n."createdAt"
    FROM "UserNotification" n
    WHERE n."userId" = ${target.userId} AND n.kind = 'HOSTING'
      AND n."dedupeKey" LIKE ${noticePrefix + '%'} AND ${termKey} ${boundary}
      AND NOT EXISTS (
        SELECT 1 FROM ${ledger} a
        WHERE a."idempotencyKey" = ${actionPrefix} || substr(n."dedupeKey", CAST(${noticePrefix.length + 1} AS INTEGER))
          AND ${targetColumn} = ${target.id} AND a.kind = 'RENEW' AND a.status = 'FAILED'
      )
    ORDER BY n."createdAt" DESC, n.id DESC LIMIT ${pageSize + 1}`
  return notices.map((notice): ServiceHistoryEntry => ({
    id: String(notice.id), source: 'notice', kind: 'RENEW', status: 'FAILED',
    detail: walletRenewalFailureDetail, createdAt: notice.createdAt.toISOString(), updatedAt: notice.createdAt.toISOString(),
  }))
}

/** Every ledger query remains scoped to the member's service. */
export async function memberServiceHistory(userId: number, serviceId: number, cursor: Cursor | null): Promise<ServiceHistoryPage | null> {
  const service = { id: serviceId, userId }
  const boundary = historyBoundary(cursor)
  const ledgers = await db.$transaction(async tx => {
    const owned = await tx.hostingService.findFirst({ where: service, select: { terminatedAt: true } })
    if (!owned) return null
    const [local, remote, legacy] = await Promise.all([
      historyRecords(tx, 'service', service, cursor),
      providerOperations({ serviceId, service, ...boundary }, tx),
      legacyRenewalFailures(tx, 'service', service, cursor),
    ])
    return { local, remote, legacy, terminatedAt: owned.terminatedAt }
  }, { isolationLevel: process.env.DATABASE_URL?.startsWith('file:') ? 'Serializable' : 'RepeatableRead' })
  if (!ledgers) return null
  const local = ledgers.local.map(row => {
    const terminatedAt = ledgers.terminatedAt
    if (terminatedAt && ['DELIVER', 'TRAFFIC', 'UPGRADE'].includes(row.kind)) {
      const oldCancellation = row.status === 'DONE' && row.detail === 'سرویس حذف شد' &&
        row.finishedAt?.getTime() === terminatedAt.getTime()
      if (row.status === 'WAITING' || oldCancellation) {
        return recordEntry({ ...row, status: 'FAILED', finishedAt: row.createdAt > terminatedAt ? row.createdAt : terminatedAt },
          { detail: terminatedActionDetail })
      }
    }
    return recordEntry(row, { detail: row.detail })
  })
  return historyPage([...local, ...ledgers.legacy], ledgers.remote)
}

/** Registrar requests and manual records share the same history used by services. */
export async function memberDomainHistory(userId: number, domainId: number, cursor: Cursor | null): Promise<ServiceHistoryPage | null> {
  const domain = { id: domainId, userId }
  const boundary = historyBoundary(cursor)
  const ledgers = await db.$transaction(async tx => {
    const owned = await tx.domain.findFirst({ where: domain, select: { name: true, status: true, registeredAt: true } })
    if (!owned) return null
    const [local, remote, legacy] = await Promise.all([
      historyRecords(tx, 'domain', domain, cursor),
      providerOperations({ domainId, domain, ...boundary }, tx),
      legacyRenewalFailures(tx, 'domain', domain, cursor),
    ])
    return { name: owned.name, cancelledBeforeRegistration: owned.status === 'CANCELLED' && owned.registeredAt === null, local, remote, legacy }
  }, { isolationLevel: process.env.DATABASE_URL?.startsWith('file:') ? 'Serializable' : 'RepeatableRead' })
  if (!ledgers) return null
  const local = ledgers.local.map(row => {
    const entry = recordEntry(row, row.kind === 'AUTHCODE' ? {} : presentDnsRecordAction(row, ledgers.name))
    // Older cancellations closed pending registration and transfer rows as DONE.
    if (ledgers.cancelledBeforeRegistration && row.status === 'DONE' && (row.kind === 'REGISTER' || row.kind === 'TRANSFER')) {
      return { ...entry, status: 'FAILED' }
    }
    return entry
  })
  return historyPage([...local, ...ledgers.legacy], ledgers.remote)
}

/** Reuse the canonical audit events and expose only stage labels and times to the owner. */
export async function memberOperationHistory(userId: number, kind: 'service' | 'domain', id: number, operation: string, before: number | null): Promise<OperationHistoryPage | null> {
  const where: Prisma.HostingOperationWhereInput = kind === 'service'
    ? { id: operation, serviceId: id, service: { userId } }
    : { id: operation, domainId: id, domain: { userId } }
  return db.$transaction(async tx => {
    if (!await tx.hostingOperation.findFirst({ where, select: { id: true } })) return null
    const rows = await tx.auditLog.findMany({
      where: { targetType: 'hosting-operation', targetId: operation,
        action: { in: Object.keys(operationStages) }, ...(before === null ? {} : { id: { lt: before } }) },
      orderBy: { id: 'desc' }, take: pageSize + 1, select: { id: true, action: true, createdAt: true },
    })
    const result = rows.slice(0, pageSize)
    return {
      rows: result.map(row => ({ id: row.id, stage: row.action as keyof typeof operationStages, at: row.createdAt.toISOString() })),
      next: rows.length > pageSize ? result[result.length - 1].id : null,
    }
  }, { isolationLevel: 'Serializable' })
}

export function readOperationHistoryTarget(query: URLSearchParams) {
  const operation = query.get('operation') ?? ''
  const raw = query.get('before')
  const before = raw === null ? null : Number(raw)
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(operation)
    || (raw !== null && (!/^[1-9]\d{0,9}$/.test(raw) || !before || before > 2_147_483_647))) return null
  return { operation, before }
}
