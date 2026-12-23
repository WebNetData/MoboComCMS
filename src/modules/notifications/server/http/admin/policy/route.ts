import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { RevisionError } from '@/modules/content/server/revisions'
import { sectionSettingsRevision } from '@/modules/settings/server/section-history'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { deliveryFailureQueue, deliveryReceipts, getNotificationPolicy, saveNotificationPolicy } from '@/modules/notifications/server/policy'
import { notificationTranslationCoverage, readNotificationCoverageCursor } from '@/modules/notifications/server/translation-coverage'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { siteEditions } from '@/modules/content/server/translations/editions'

const guard = (req: NextRequest) => adminGuard(req, null, ['settings.manage'])

/** GET /api/admin/notifications — keeping times, the daily summary and the delivery receipts of the last week. */
export async function GET(req: NextRequest) {
  const g = await guard(req)
  if ('response' in g) return g.response
  const params = req.nextUrl.searchParams
  if (params.get('view') === 'translation-coverage') {
    const cursor = readNotificationCoverageCursor(params)
    if (!cursor) return err('موقعیت گزارش معتبر نیست.', 400)
    if (!(await rateLimitStrict('notification-translation-coverage:' + g.admin.id, 120, 60_000)).ok) {
      return err('کمی صبر کنید و بررسی را ادامه دهید.', 429)
    }
    const [{ codes }, page] = await Promise.all([siteEditions(), notificationTranslationCoverage(cursor.after, cursor.until)])
    if (!codes.length) return err('هیچ زبان فعالی برای بررسی وجود ندارد.', 404)
    const counts = codes.map(code => {
      const live = code === 'en' ? page.english : page.localized
      return { code, live, missing: page.total - live, unpublished: 0, incomplete: 0 }
    })
    return Response.json({ ...page, counts }, { headers: { 'cache-control': 'private, no-store' } })
  }
  if (params.get('view') === 'failures') {
    const response = ok(await deliveryFailureQueue(params))
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  const [policy, receipts] = await Promise.all([getNotificationPolicy(), deliveryReceipts()])
  const response = ok({ policy, receipts, revision: sectionSettingsRevision(policy) }); response.headers.set('Cache-Control', 'private, no-store'); return response
}

/** PUT /api/admin/notifications { policy } */
export async function PUT(req: NextRequest) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  const g = await guard(req)
  if ('response' in g) return g.response
  try {
  const body = await readJsonObject(req, 8192)
  if (!body.policy || typeof body.policy !== 'object') return err('تنظیمات معتبر نیست', 400)
  const policy = await saveNotificationPolicy(body.policy, { req, actor: g.admin, expected: req.headers.get('if-match') })
  return ok({ policy, revision: sectionSettingsRevision(policy) })
  } catch (error) {
    if (error instanceof RevisionError || error instanceof JsonBodyError) return err(error.message, error.status)
    if ((error as { code?: string }).code === 'P2034') return err('تنظیمات هم‌زمان تغییر کرده است.', 409)
    console.error('[notifications.policy]', error); return err('ذخیره نشد.', 500)
  }
}
