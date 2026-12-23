import type { NextRequest } from 'next/server'
import { requireAdmin } from '@/modules/identity/server/access'
import { db } from '@/platform/database/prisma'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { err } from '@/platform/http/response'
import { publicCatalogPage } from '../registry'
import { catalogPublicationMatches, catalogType } from './catalog'
import { siteEditions } from './editions'

const pageSize = 100
const cacheControl = 'private, no-store'

function coverageError(message: string, status: number) {
  const response = err(message, status)
  response.headers.set('cache-control', cacheControl)
  return response
}

export async function GET(req: NextRequest) {
  const actor = await requireAdmin(req)
  if (!actor || actor.roleId != null) return coverageError('دسترسی مدیریت کامل لازم است.', 403)
  const type = req.nextUrl.searchParams.get('type')
  const after = Number(req.nextUrl.searchParams.get('after') ?? '0')
  if (!catalogType(type) || !Number.isSafeInteger(after) || after < 0 || after > 2147483647) {
    return coverageError('بخش یا موقعیت گزارش معتبر نیست.', 400)
  }
  if (!(await rateLimitStrict('catalog-edition-coverage:' + actor.id, 120, 60_000)).ok) {
    return coverageError('کمی صبر کنید و بررسی را ادامه دهید.', 429)
  }

  const [{ codes }, candidates] = await Promise.all([siteEditions(), publicCatalogPage(type, after, pageSize + 1)])
  if (!codes.length) return coverageError('هیچ زبان فعالی برای بررسی وجود ندارد.', 404)
  if (!candidates) return coverageError('این بخش برای انتشار عمومی در دسترس نیست.', 404)
  const page = candidates.slice(0, pageSize)
  const sources = new Map(page.filter((item) => item.access === 'PUBLIC').map((item) => [item.id, item]))
  const editions = sources.size ? await db.catalogEdition.findMany({
    where: { type, locale: { in: codes }, itemId: { in: [...sources.keys()] } },
    select: { itemId: true, locale: true, publishedAt: true, liveHash: true, liveSummary: true, liveBody: true },
  }) : []
  const counts = codes.map((code) => {
    const entries = editions.filter((row) => row.locale === code)
    const published = entries.filter((row) => row.publishedAt)
    const live = published.filter((row) => catalogPublicationMatches(row, sources.get(row.itemId)!))
    return {
      code,
      live: live.length,
      stale: published.length - live.length,
      unpublished: entries.length - published.length,
      missing: sources.size - entries.length,
      incomplete: live.filter((row) => !row.liveSummary.trim()).length,
      withoutBody: live.filter((row) => !row.liveBody.trim()).length,
    }
  })

  return Response.json(
    { counts, total: sources.size, nextAfter: candidates.length > pageSize ? page.at(-1)?.id ?? null : null },
    { headers: { 'cache-control': cacheControl } },
  )
}
