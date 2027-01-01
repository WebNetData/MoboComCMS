import type { Prisma } from '@prisma/client'
import { normalizePrivacy, normalizeUsername } from '@/modules/identity/domain/profile'
import { containsLiteral } from '@/shared/text/search'

/** Legacy empty settings are public. Invalid settings or handles opt out. */
export function hasPublicHandle(profile: { username: string; privacy: string }) {
  try {
    const privacy: unknown = JSON.parse(profile.privacy)
    if (!privacy || typeof privacy !== 'object' || Array.isArray(privacy)) return false
    if ('profile' in privacy && privacy.profile !== 'PUBLIC') return false
    return normalizePrivacy(privacy).profile === 'PUBLIC' && normalizeUsername(profile.username) === profile.username
  } catch {
    return false
  }
}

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
    if (hasPublicHandle(profile)) handles.set(profile.userId, profile.username)
  }
  return handles
}

/** Guest-only projection. Read existing profiles without provisioning missing handles. */
export async function publicMemberSamples(reader: Pick<Prisma.TransactionClient, 'userProfile'>, {
  ids, exclude, query, limit,
}: { ids?: number[]; exclude?: number[]; query?: string; limit: number }) {
  const search = { contains: containsLiteral(query?.trim().replace(/^@/, '') ?? ''), mode: 'insensitive' as const }
  const results: { id: number; slug: string; title: string }[] = []
  // Privacy is stored as text. Apply the result limit only after validating it.
  let before: number | undefined
  while (results.length < limit) {
    const rows = await reader.userProfile.findMany({
      where: {
        userId: { in: ids, notIn: exclude, lt: before },
        user: { status: 'ACTIVE', erasedAt: null },
        ...(search.contains && { OR: [{ username: search }, { user: { name: search } }] }),
      },
      select: { userId: true, username: true, privacy: true, user: { select: { name: true } } },
      orderBy: { userId: 'desc' }, take: 100,
    })
    for (const row of rows) {
      if (!hasPublicHandle(row)) continue
      results.push({ id: row.userId, slug: row.username, title: row.user.name || row.username })
      if (results.length === limit) break
    }
    if (rows.length < 100) break
    before = rows[rows.length - 1].userId
  }
  return results
}
