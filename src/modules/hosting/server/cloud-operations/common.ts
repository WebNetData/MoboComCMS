import { randomUUID, createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { encryptPanelCredential, decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { auditSystemStrict } from '@/platform/audit/server'
import { enqueue } from '@/modules/operations/server/enqueue'
import type { DriverConnection } from '@/modules/hosting/server/drivers/contract'
import type { CloudOperationInput } from '@/modules/hosting/server/drivers/operations'
import { HostingError } from '@/modules/hosting/domain/catalog'
import { hasUnappliedPaidRenewal } from '../renewal-terms'
export type Snapshot = {
  input: CloudOperationInput
  connection: DriverConnection
  binding: string
  ownerId: number
  expected: string
  expectedDue?: string
  actorId?: number
  actor: 'SYSTEM' | 'STAFF' | 'CUSTOMER'
  initiatedBy?: 'SYSTEM' | 'STAFF' | 'CUSTOMER'
}
export const live = ['QUEUED', 'RUNNING', 'PENDING', 'UNKNOWN', 'BLOCKED']
export const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
export const config = (v: string): Record<string, unknown> => {
  try {
    const c = JSON.parse(v)
    if (c && typeof c === 'object' && !Array.isArray(c)) return c
  } catch {}
  return {}
}
export const binding = (p: { driver: string; url: string; username: string; secret: string; config: string }) =>
  hash([p.driver, p.url, p.username, p.secret, p.config])
export const decode = (text: string) => JSON.parse(decryptPanelCredential(text)) as Snapshot
export const encode = (s: Snapshot) => encryptPanelCredential(JSON.stringify(s))
export const uid = () => randomUUID()
export async function transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let n = 0; ; n++)
    try {
      return await db.$transaction(fn, { isolationLevel: 'Serializable', timeout: 15000 })
    } catch (e) {
      const error = e as { code?: string; meta?: { code?: string } } | null
      // Prisma can surface a serialization failure from raw SQL as P2010.
      const retryable = error?.code === 'P2034' || error?.code === 'P2002' ||
        (error?.code === 'P2010' && error.meta?.code === '40001')
      if (n < 3 && retryable) continue
      throw e
    }
}
export async function audit(tx: Prisma.TransactionClient, id: string, code: string) {
  const row = await tx.hostingOperation.findUniqueOrThrow({ where: { id }, select: { snapshot: true } }),
    snapshot = decode(row.snapshot)
  await auditSystemStrict(
    {
      actor: { id: snapshot.actorId || snapshot.ownerId, email: '' },
      action: 'hosting.operation.' + code,
      targetType: 'hosting-operation',
      targetId: id,
    },
    tx,
  )
}
export async function schedule(tx: Prisma.TransactionClient, id: string, version: number, delay = 0) {
  await enqueue(
    'hosting.operation',
    { id },
    { dedupeKey: 'hosting-operation:' + id + ':' + version, runAt: new Date(Date.now() + delay) },
    tx,
  )
}
/** The fixed-term scheduler encodes its original due date in the immutable operation key. */
export function scheduledUnpaidTerm(serviceId: number | null, command: string, key: string) {
  if (!serviceId || (command !== 'SUSPEND' && command !== 'TERMINATE')) return undefined
  const prefix = `cloud-command:${serviceId}:${command === 'SUSPEND' ? 'due' : 'terminate'}:`
  if (!key.startsWith(prefix)) return undefined
  const term = key.slice(prefix.length)
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(term) ? term : undefined
}

export async function unchangedUnpaidTerm(
  tx: Prisma.TransactionClient,
  row: { serviceId: number | null; command: string; key: string },
  snap: Snapshot,
  nextDueAt: Date | null,
) {
  const scheduled = scheduledUnpaidTerm(row.serviceId, row.command, row.key)
  const automatic = (snap.initiatedBy ?? snap.actor) === 'SYSTEM' && (row.command === 'SUSPEND' || row.command === 'TERMINATE')
  if (scheduled === undefined && !automatic) return true
  const term = scheduled ?? snap.expectedDue
  if (term !== nextDueAt?.toISOString()) return false
  return !term || !row.serviceId || !(await hasUnappliedPaidRenewal(tx, row.serviceId, snap.ownerId, term))
}

export function refusal(message: string): never {
  throw new HostingError(message)
}
