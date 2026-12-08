import type { NextRequest } from 'next/server'
import { ok, err } from '@/platform/http/response'
import { clientIp, rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { RepoError } from '@/modules/repository/domain/repository'
import { getPlatformOffer, getPlatformPurchase, purchasePlatformSubscription } from '@/modules/repository/server/platform-commerce'

function failure(error: unknown) {
  if (error instanceof RepoError || error instanceof JsonBodyError) return err(error.message, error.status)
  throw error
}
function noStore<T extends Response>(response: T): T {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
export async function GET(req: NextRequest) {
  const limit = await rateLimitStrict(`repo:platform:get:${clientIp(req.headers)}`, 120, 60_000)
  if (!limit.ok) return noStore(err('درخواست بیش از حد مجاز است', 429))
  try {
    const id = req.nextUrl.searchParams.get('requestId')
    return noStore(ok(id === null ? await getPlatformOffer(req) : { receipt: await getPlatformPurchase(req, id) }))
  } catch (error) { return noStore(failure(error)) }
}
export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return noStore(err('forbidden', 403))
  const limit = await rateLimitStrict(`repo:platform:post:${clientIp(req.headers)}`, 30, 60_000)
  if (!limit.ok) return noStore(err('درخواست بیش از حد مجاز است', 429))
  try {
    const body = await readJsonObject(req, 16_384)
    return noStore(ok({ receipt: await purchasePlatformSubscription(body, { req }) }))
  } catch (error) { return noStore(failure(error)) }
}
