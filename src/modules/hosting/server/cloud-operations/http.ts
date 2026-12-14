import { observeResource } from './observe'
import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'
import { HOSTING_ATTENTION, type HostingAttentionKind } from '@/modules/hosting/domain/operations-attention'
import { cloudAttention } from './attention'
import { HostingError } from '@/modules/hosting/domain/catalog'
import { operationOverview, operateCloudResource, reconcileCloudOperation, retryCloudOperation } from './commands'
export async function GET(req: NextRequest) {
  const guard = await adminGuard(req, 'hosting', ['hosting.manage'])
  if ('response' in guard) return guard.response
  const params = new URL(req.url).searchParams
  const attention = params.get('attention')
  const rawPage = params.get('page')
  const page = rawPage === null ? 1 : Number(rawPage)
  if (attention !== null && (
    !HOSTING_ATTENTION.some(kind => kind === attention) || !Number.isSafeInteger(page) || page < 1
  )) return err('فیلتر صف عملیات معتبر نیست', 422)
  const response = ok(attention === null ? await operationOverview() : await cloudAttention(attention as HostingAttentionKind, page))
  response.headers.set('cache-control', 'private, no-store')
  return response
}
export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, 'hosting', ['hosting.manage'])
  if ('response' in guard) return guard.response
  if (!(await rateLimitStrict('hosting-operations:' + guard.admin.id, 20, 60000)).ok)
    return err('کمی بعد تلاش کنید', 429)
  try {
    const body = await readJsonObject(req, 4000)
    if(body.op==='observe'){
      const response=ok(await observeResource(String(body.id),Number(body.version)))
      response.headers.set('cache-control','private, no-store')
      return response
    }
    const result =
        body.op === 'reconcile'
          ? await reconcileCloudOperation(guard.admin.id, String(body.id), Number(body.version))
          : body.op === 'retry'
            ? await retryCloudOperation(guard.admin.id, String(body.id), Number(body.version))
            : body.op === 'command'
              ? await operateCloudResource(guard.admin.id, body)
              : null
    if (!result) return err('عملیات معتبر نیست')
    return ok({ id: result.id })
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2025') return err('درخواست پیدا نشد', 404)
    if (error instanceof JsonBodyError) return err(error.message, error.status)
    if (error instanceof HostingError) return err(error.message, 409)
    throw error
  }
}
