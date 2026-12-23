import type { Prisma } from '@prisma/client'

export async function hasActiveForumBadge(reader: Pick<Prisma.TransactionClient, 'forumUserBadge'>, userId: number) {
  return !!await reader.forumUserBadge.findFirst({
    where: { userId, badge: { enabled: true } },
    select: { id: true },
  })
}
