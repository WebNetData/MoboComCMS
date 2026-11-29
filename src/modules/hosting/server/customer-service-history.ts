import { isModuleEnabled } from '@/extensions/server/modules'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { currentAdminHasPermission, type AuthedUser } from '@/modules/identity/server/access'

export async function customerHostingHistory(userId: number, actor: AuthedUser | undefined, id?: number, reader: Pick<Prisma.TransactionClient, 'hostingService' | 'setting'> = db) {
  if (!actor || !currentAdminHasPermission(actor, 'hosting.manage') || !await isModuleEnabled('hosting', reader)) {
    return { status: 'restricted' as const, rows: [], hasMore: false }
  }
  const rows = await reader.hostingService.findMany({
    where: { userId, id }, take: 31, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    select: { id: true, label: true, hostname: true, status: true, nextDueAt: true, updatedAt: true },
  })
  return {
    status: 'available' as const, hasMore: rows.length > 30,
    rows: rows.slice(0, 30).map(row => ({
      id: row.id, label: row.label, hostname: row.hostname, state: row.status,
      due: row.nextDueAt?.toISOString() ?? null,
      at: row.updatedAt.toISOString(), href: '/admin/hosting/services?serviceId=' + row.id,
    })),
  }
}
