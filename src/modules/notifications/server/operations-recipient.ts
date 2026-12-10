import { db } from '@/platform/database/prisma'
import { adminNeedsTwoFactor, currentAdminHasPermission, resolveCurrentUser, type AuthedUser } from '@/modules/identity/server/access'
import type { Prisma } from '@prisma/client'

export async function activeOperationsStaff(reader: Prisma.TransactionClient, permission: string, managerPermission: string,
  assignedToId?: number | null, accepts?: (user: AuthedUser) => Promise<boolean>) {
  const rows = await reader.user.findMany({
    where: { role: 'ADMIN', status: 'ACTIVE', erasedAt: null, OR: [{ roleId: null }, { roleRef: { is: { permissions: { contains: managerPermission } } } }] },
    select: { id: true }, orderBy: { id: 'asc' }, take: 30,
  })
  for (const id of new Set(assignedToId ? [assignedToId, ...rows.map(row => row.id)] : rows.map(row => row.id))) {
    const user = await resolveCurrentUser(id, Date.now(), reader)
    if (user && currentAdminHasPermission(user, permission) &&
      (id === assignedToId || currentAdminHasPermission(user, managerPermission)) &&
      !await adminNeedsTwoFactor(user, reader) && (!accepts || await accepts(user))) {
      return user
    }
  }
  return null
}

export const runNoticeTransaction = <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) =>
  db.$transaction(run, { isolationLevel: 'Serializable' })
