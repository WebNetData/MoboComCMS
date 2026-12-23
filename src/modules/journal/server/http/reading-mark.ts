import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { visibleReadingRevision } from '@/modules/journal/server/reading-marks'
import { db } from '@/platform/database/prisma'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'

type Context = { params: Promise<{ id: string }> }

const noStore = <T extends Response>(response: T) => {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

async function input(req: NextRequest, { params }: Context) {
  const member = await requireUser(req)
  if (!member) return { error: noStore(err('unauthorized', 401)) } as const
  const postId = Number((await params).id)
  const edition = req.nextUrl.searchParams.get('edition')
  if (!Number.isSafeInteger(postId) || postId <= 0 || (edition !== 'fa' && edition !== 'en'))
    return { error: noStore(err('invalid reading mark', 400)) } as const
  return { key: { userId: member.id, postId, edition } } as const
}

export async function GET(req: NextRequest, context: Context) {
  const { key, error } = await input(req, context)
  if (error) return error
  const revision = await visibleReadingRevision(key.userId, key.postId, key.edition)
  if (!revision) return noStore(err('reading mark unavailable', 404))
  const mark = await db.journalReadingMark.findFirst({
    where: { ...key, postUpdatedAt: revision },
    select: { percent: true },
  })
  return noStore(ok({ percent: mark?.percent ?? null }))
}

async function write(req: NextRequest, context: Context, remove: boolean) {
  const origin = req.headers.get('Origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host))
    return noStore(err('forbidden', 403))
  const { key, error } = await input(req, context)
  if (error) return error
  if (!(await rateLimitStrict(`journal:reading-mark:${key.userId}`, 20, 60_000)).ok)
    return noStore(err('try again later', 429))
  if (remove) {
    await db.journalReadingMark.deleteMany({ where: key })
    return noStore(ok({ percent: null }))
  }
  const body = await readJsonObject(req, 256).catch(() => null)
  const percent = body?.percent
  if (typeof percent !== 'number' || !Number.isSafeInteger(percent) || percent < 1 || percent > 99 || typeof body?.revision !== 'string')
    return noStore(err('invalid reading mark', 400))
  const revision = await visibleReadingRevision(key.userId, key.postId, key.edition)
  if (!revision) return noStore(err('reading mark unavailable', 404))
  if (revision.toISOString() !== body.revision)
    return noStore(err('article changed', 409))

  // Erasure locks this same identity row before removing its personal data.
  const saved = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${key.userId} FOR UPDATE`
    const active = await tx.user.count({ where: { id: key.userId, status: 'ACTIVE', erasedAt: null } })
    if (!active) return 'unauthorized'
    // Post timestamps store UTC without a zone. Compare UTC values regardless of the database session.
    const posts = await tx.$queryRaw<{ id: number }[]>`SELECT "id" FROM "Post" WHERE "id" = ${key.postId}
      AND "updatedAt" = (${revision.toISOString()}::timestamptz AT TIME ZONE 'UTC')
      AND "status" = 'PUBLISHED' AND "publishedAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
      AND "audienceGroups" = '' AND "access" = 'PUBLIC' FOR SHARE`
    if (!posts.length) return 'changed'
    await tx.journalReadingMark.upsert({
      where: { userId_postId_edition: key },
      create: { ...key, percent, postUpdatedAt: revision },
      update: { percent, postUpdatedAt: revision },
    })
    return 'saved'
  })
  if (saved === 'unauthorized') return noStore(err('unauthorized', 401))
  if (saved === 'changed') return noStore(err('article changed', 409))
  return noStore(ok({ percent }))
}

export const PUT = (req: NextRequest, context: Context) => write(req, context, false)
export const DELETE = (req: NextRequest, context: Context) => write(req, context, true)
