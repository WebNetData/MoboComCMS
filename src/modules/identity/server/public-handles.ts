import type { Prisma } from '@prisma/client'
import { normalizePrivacy, normalizeUsername } from '@/modules/identity/domain/profile'

/** Resolve existing public handles for an optional directory or ranking without creating profiles. */
export async function publicHandlesFor(reader: Pick<Prisma.TransactionClient, 'userProfile'>, viewerId: number, userIds: number[]) {
  const profiles = await reader.userProfile.findMany({
    where: {
      userId: { in: userIds },
      user: {
        status: 'ACTIVE',
        erasedAt: null,
        blocking: { none: { blockedId: viewerId } },
        blockedBy: { none: { blockerId: viewerId } },
      },
    },
    select: { userId: true, username: true, privacy: true },
  })
  const handles = new Map<number, string>()
  for (const profile of profiles) {
    try {
      const privacy: unknown = JSON.parse(profile.privacy)
      if (!privacy || typeof privacy !== 'object' || Array.isArray(privacy)) continue
      if ('profile' in privacy && privacy.profile !== 'PUBLIC') continue
      if (normalizePrivacy(privacy).profile !== 'PUBLIC' || normalizeUsername(profile.username) !== profile.username) continue
      handles.set(profile.userId, profile.username)
    } catch {
      // Malformed privacy or an invalid handle opts the profile out of this projection.
    }
  }
  return handles
}
