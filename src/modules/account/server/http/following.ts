import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { ProfileError } from '@/modules/identity/domain/profile'
import { ReviewError } from '@/modules/reviews/domain/reviews'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'
import { followingId, isFollowingKind } from '../../domain/following'
import { setFollowing } from '../following'

function privateResponse(response: Response) {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function PUT(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (!origin || !originIsThisSite(origin, request.headers.get('host') || request.nextUrl.host)) {
    return privateResponse(err('مبدأ درخواست معتبر نیست', 403))
  }
  const member = await requireUser(request)
  if (!member) return privateResponse(err('وارد شوید', 401))
  if (!(await rateLimitStrict(`account-following:${member.id}`, 60, 60_000)).ok) {
    return privateResponse(err('کمی صبر کنید و دوباره تلاش کنید', 429))
  }
  try {
    const input = await readJsonObject(request, 512)
    const id = followingId(input.id)
    if (!id || !isFollowingKind(input.kind) || typeof input.on !== 'boolean') {
      return privateResponse(err('درخواست دنبال‌کردن معتبر نیست'))
    }
    if (input.memberId !== member.id) return privateResponse(err('حساب تغییر کرده است', 409))
    const following = await setFollowing(member.id, input.kind, id, input.on, followingId(input.postId))
    return privateResponse(ok({ following }))
  } catch (error) {
    if (error instanceof ProfileError || error instanceof ReviewError || error instanceof JsonBodyError) {
      return privateResponse(err(error.message, error.status))
    }
    throw error
  }
}
