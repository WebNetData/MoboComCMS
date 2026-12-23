import type { Prisma } from '@prisma/client'
import { proxmoxSnapshotId, whmBackupSessionId } from '@/modules/hosting/domain/recovery'
import { decode } from './common'

type RecoveryScope = {
  serviceId: number
  providerId: number
  ownerId: number
  binding: string
  resourceId: string
  hostname: string
}

/** Match the provider's marker to the completed snapshot intent of this guest. */
export async function confirmedProxmoxSnapshots(
  reader: Pick<Prisma.TransactionClient, 'hostingOperation'>, scope: RecoveryScope, images: readonly string[],
) {
  const ids = images.filter(proxmoxSnapshotId)
  if (ids.length === 0) return new Set<string>()
  const rows = await reader.hostingOperation.findMany({
    where: { id: { in: ids }, serviceId: scope.serviceId, providerId: scope.providerId, command: 'SNAPSHOT', status: 'DONE' },
    select: { id: true, snapshot: true },
  })
  return new Set(rows.filter(row => {
    const snap = decode(row.snapshot)
    return snap.binding === scope.binding && snap.ownerId === scope.ownerId && snap.input.action === 'SNAPSHOT' &&
      snap.input.operationId === row.id && snap.input.resourceId === scope.resourceId && snap.input.name === scope.hostname
  }).map(row => row.id))
}

export async function confirmedWhmBackups(
  reader: Pick<Prisma.TransactionClient, 'hostingOperation'>,
  scope: RecoveryScope & { namespace: string },
  page: number,
  imageId?: string,
) {
  const pageSize = 30
  const rows = await reader.hostingOperation.findMany({
    where: {
      id: imageId, serviceId: scope.serviceId, providerId: scope.providerId,
      command: 'SNAPSHOT', status: 'DONE', code: 'WHM_BACKUP_CONFIRMED',
    },
    select: { id: true, snapshot: true, updatedAt: true, reference: true },
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    skip: (page - 1) * pageSize, take: imageId ? 1 : pageSize + 1,
  })
  const backups = rows.slice(0, pageSize).filter(row => {
    if (!whmBackupSessionId(row.reference)) return false
    const saved = decode(row.snapshot)
    return saved.binding === scope.binding && saved.ownerId === scope.ownerId && saved.connection.driver === 'CPANEL' &&
      saved.input.action === 'SNAPSHOT' && saved.input.operationId === row.id && saved.input.namespace === scope.namespace &&
      saved.input.resourceId === scope.resourceId && saved.input.name === scope.hostname
  })
  return { backups, hasOlder: rows.length > pageSize }
}
