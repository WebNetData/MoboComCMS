import type { NextRequest } from 'next/server'
import { ok, err } from '@/platform/http/response'
import { clientIp, rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { RepoError } from '@/modules/repository/domain/repository'
import { getPlatformHistory, getPlatformOffer, getPlatformPurchase, purchasePlatformSubscription } from '@/modules/repository/server/platform-commerce'

function failure(error: unknown) {
  if (error instanceof RepoError || error instanceof JsonBodyError) return err(error.message, error.status)
  console.error('repository.platform request failed')
  return err('درخواست انجام نشد', 500)
}
function noStore<T extends Response>(response: T): T {
  response.headers.set('Cache-Control', 'private, no-store')
  const vary = response.headers.get('Vary')
  if (!vary?.split(',').some(value => value.trim() === '*' || value.trim().toLowerCase() === 'cookie')) response.headers.append('Vary', 'Cookie')
  return response
}
export async function GET(req: NextRequest) {
  try {
    const limit = await rateLimitStrict(`repo:platform:get:${clientIp(req.headers)}`, 120, 60_000)
    if (!limit.ok) return noStore(err('درخواست بیش از حد مجاز است', 429))
    const id = req.nextUrl.searchParams.get('requestId')
    return noStore(ok(id === null ? await getPlatformOffer(req) : { receipt: await getPlatformPurchase(req, id) }))
  } catch (error) { return noStore(failure(error)) }
}

export async function GET_purchases(req: NextRequest) {
  try {
    const limit = await rateLimitStrict(`repo:platform:history:${clientIp(req.headers)}`, 120, 60_000)
    if (!limit.ok) return noStore(err('درخواست بیش از حد مجاز است', 429))
    const params = req.nextUrl.searchParams
    const query = Object.fromEntries([...new Set(params.keys())].map(key => [key, params.getAll(key).length === 1 ? params.get(key) : params.getAll(key)]))
    return noStore(ok(await getPlatformHistory(req, query)))
  } catch (error) { return noStore(failure(error)) }
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return noStore(err('forbidden', 403))
  try {
    const limit = await rateLimitStrict(`repo:platform:post:${clientIp(req.headers)}`, 30, 60_000)
    if (!limit.ok) return noStore(err('درخواست بیش از حد مجاز است', 429))
    const body = await readJsonObject(req, 16_384)
    return noStore(ok({ receipt: await purchasePlatformSubscription(body, { req }) }))
  } catch (error) { return noStore(failure(error)) }
}
