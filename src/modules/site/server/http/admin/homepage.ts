import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { ThemeIndexError } from '@/modules/site/server/theme-templates'
import { browseCopySummary, copyBrowseDraft, createEntryDraft, createHomepageDraft, homepageItemDesigns, homepageSamples, homepageSettings, selectHomepage } from '@/modules/site/server/homepage-settings'

const reply = (data: unknown) => { const response = ok(data); response.headers.set('Cache-Control', 'private, no-store'); return response }
const failure = (e: unknown) => e instanceof ThemeIndexError || e instanceof JsonBodyError ? err(e.message, e.status) : err('تغییر طرح انجام نشد؛ طرح فعلی و مدارک قبلی حفظ شده‌اند', 503)
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const id = params.get('samples')
  try {
    if (params.has('browseSource')) return reply(await browseCopySummary(req, {
      sourceId: params.get('browseSource'), destination: params.get('destination'), revision: params.get('revision'),
    }))
    const key = params.get('designsFor')
    if (key !== null) return reply(await homepageItemDesigns(req, id ?? '', key))
    return reply(id === null ? await homepageSettings(req) : await homepageSamples(req, id, params.get('q') ?? ''))
  } catch (e) { return failure(e) }
}
async function mutate(req: NextRequest, create: boolean) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  try {
    const input = await readJsonObject(req, 4000)
    if (!create) return reply(await selectHomepage(req, input))
    if (input.action === 'browse-copy') return reply(await copyBrowseDraft(req, input))
    return reply(input.action === 'entry-draft' ? await createEntryDraft(req, input) : await createHomepageDraft(req, input.presetId))
  } catch (e) { return failure(e) }
}
export const POST = (req: NextRequest) => mutate(req, true)
export const PUT = (req: NextRequest) => mutate(req, false)
