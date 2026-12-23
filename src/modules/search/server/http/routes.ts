import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { clientIp, rateLimitHit } from '@/platform/http/rate-limit'
import { moduleGuard } from '@/extensions/server/modules'
import { parseTypes, searchSite, suggest } from '@/modules/search/server/search'
import { searchEditions, wantsSearchEdition } from '@/modules/search/server/editions'

/** GET /api/search?q=&type=&page=&lang= — or ?suggest=1[&types=title,album] for autocomplete. */
export async function GET(req: NextRequest) {
  const off = await moduleGuard('search')
  if (off) return off
  if (!rateLimitHit(`search:${clientIp(req.headers)}`, 60, 60_000).ok) return err('درخواست‌های زیادی فرستادید؛ چند ثانیه صبر کنید', 429)
  const params = req.nextUrl.searchParams
  const q = params.get('q') || ''
  const locale = params.get('lang')
  const suggestion = params.get('suggest') === '1'
  const facets = { access: params.get('access'), rated: params.get('rated'), since: params.get('since'), sort: params.get('sort'), dimension: params.get('dimension'), dimensionMin: params.get('dimensionMin') }
  const type = params.get('type')
  const page = params.get('page')
  const only = params.get('types')
  let response: Response
  if (wantsSearchEdition(locale)) {
    const types = suggestion ? parseTypes(only) : undefined
    const localized = await searchEditions({ q, locale, type, types, page, suggestion, facets })
    if (!localized.locale) response = err('زبان انتخاب‌شده در دسترس نیست.', 404)
    else if (suggestion) response = ok({ results: localized.hits.slice(0, 8).map(({ type, title, subtitle, url, image }) => ({ type, title, subtitle, url, image })) })
    else response = ok(localized)
  } else response = suggestion
    ? ok({ results: await suggest(q, parseTypes(only)) })
    : ok(await searchSite({ q, type, page, cursor: params.get('cursor'), facets }))
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
