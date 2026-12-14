import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requireUser } from '@/modules/identity/server/access'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'
import { SEED_WEIGHT } from '../domain/provider'

const key = (userId: number) => 'recommendations.shelf.' + userId
const valid = (value: unknown): value is string =>
  typeof value === 'string' && (value === '' || Object.hasOwn(SEED_WEIGHT, value))

/** Only the chosen tab. Never persist the member's item IDs or activity in a setting. */
export async function shelfPreference(userId: number) {
  const pref = await db.setting.findUnique({ where: { key: key(userId) }, select: { value: true } })
  return valid(pref?.value) ? pref.value : ''
}

export async function PUT(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  const user = await requireUser(req)
  if (!user) return err('unauthorized', 401)
  if (!(await rateLimitStrict('recommendations:shelf:' + user.id, 12, 60000)).ok) return err('busy', 429)
  const data = await readJsonObject(req, 256).catch(() => null)
  const value = data?.kind
  if (!valid(value)) return err('invalid', 400)
  const saved = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user.id} FOR UPDATE`
    const member = await tx.user.findUnique({
      where: { id: user.id },
      select: { status: true, erasedAt: true, recommendationOptIn: true, recommendationListeningOptIn: true },
    })
    const where = { key: key(user.id) }
    if (!member || member.status !== 'ACTIVE' || member.erasedAt) return false
    if (!value) {
      await tx.setting.deleteMany({ where })
      return true
    }
    if (!member.recommendationOptIn || (value === 'listen' && !member.recommendationListeningOptIn)) return false
    if ((await tx.setting.findUnique({ where: { key: 'personalRecommendationsEnabled' } }))?.value === 'false')
      return false
    await tx.setting.upsert({ where, create: { ...where, value }, update: { value } })
    return true
  })
  return saved ? ok({ kind: value }) : err('disabled', 403)
}
