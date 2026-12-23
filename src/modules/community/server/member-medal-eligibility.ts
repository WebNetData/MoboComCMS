import type { Prisma } from '@prisma/client'
import { normalizePrivacy } from '@/modules/identity/domain/profile'

/** Match the public community feed's post visibility and author privacy. */
export async function hasPublicCommunityPost(reader: Prisma.TransactionClient, userId: number) {
  const profile = await reader.userProfile.findUnique({ where: { userId }, select: { privacy: true } })
  if (normalizePrivacy(profile?.privacy).profile !== 'PUBLIC') return false
  const post = await reader.communityPost.findFirst({
    where: { authorId: userId, status: 'VISIBLE', visibility: 'PUBLIC' }, select: { id: true },
  })
  return Boolean(post)
}
