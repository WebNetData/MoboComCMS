import type { Prisma } from '@prisma/client'

export function activeMembershipWhere(userId: number, now: Date): Prisma.UserMembershipWhereInput {
  return { userId, revokedAt: null, startsAt: { lte: now }, endsAt: { gt: now } }
}

export async function hasActiveMembershipPeriod(reader: Pick<Prisma.TransactionClient, 'userMembership'>, userId: number) {
  return !!await reader.userMembership.findFirst({
    where: activeMembershipWhere(userId, new Date()),
    select: { id: true },
  })
}
