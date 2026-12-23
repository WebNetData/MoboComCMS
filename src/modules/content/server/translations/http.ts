import { automaticDraftLocales } from './editions'
import type { NextRequest } from 'next/server'
import { blockDescriptors } from '@/modules/editor/domain/descriptors'
import { readDocument } from '@/modules/editor/domain/validate'
import { EditorError } from '@/modules/editor/server/errors'
import { activeEditorRegistry, blockEditorEnabled, publicBlocksHtml } from '@/modules/editor/server/documents'
import { listRevisions } from '@/modules/content/server/revisions'
import { requirePerm } from '@/modules/identity/server/access'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { purgeAll } from '@/modules/performance/server/pagecache'
import { isTranslationKind, isTranslationLocale, localizedPath } from '../../domain/publication-locales'
import { readTranslation, TranslationError, translationHistory, translationInfo, translationPermission, writeTranslation, type TranslationTarget } from './commands'
import { generationSourceDigest, readTranslationSource, translationOwnerEnabled, translationSourceIsPublic } from './source'
import { machineTranslation } from './machine'

type Context = { params: Promise<{ kind: string; id: string; locale: string }> }

async function target(context: Context): Promise<TranslationTarget | null> {
  const { kind, id, locale } = await context.params
  const number = Number(id)
  if (!isTranslationKind(kind) || !isTranslationLocale(locale) || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(number) || number > 2147483647) return null
  return { kind, id: number, locale }
}

function failure(error: unknown) {
  if (error instanceof TranslationError || error instanceof EditorError) return err(error.message, error.status, { code: error.code })
  if (error instanceof JsonBodyError) return err(error.message, error.status)
  return err('عملیات ترجمه انجام نشد.', 500)
}

export async function GET(req: NextRequest, context: Context) {
  const at = await target(context)
  if (!at) return err('ترجمه پیدا نشد.', 404)
  if (!await requirePerm(req, translationPermission(at.kind))) return err('دسترسی مجاز نیست.', 403)
  try {
    if (!await translationOwnerEnabled(at.kind)) return err('بخش محتوا غیرفعال است.', 404)
    const [source, row] = await Promise.all([readTranslationSource(at.kind, at.id), readTranslation(at)])
    if (!source || source.status === 'TRASHED') return err('محتوای مرجع پیدا نشد.', 404)
    const sourceInfo = {
      title: source.title, slug: source.slug, generationVersion: generationSourceDigest(source),
      legacy: source.editorFormat !== 'blocks-v1',
    }
    if (!row || (req.nextUrl.searchParams.get('editor') !== '1' && req.nextUrl.searchParams.get('preview') !== '1')) {
      const history = row ? await listRevisions(translationHistory, row.id) : []
      return Response.json({
        translation: row ? translationInfo(row, source) : null, history,
        source: { ...sourceInfo, canGenerate: await translationSourceIsPublic(source) },
      }, { headers: { 'cache-control': 'private, no-store' } })
    }
    const info = translationInfo(row, source)
    if (req.nextUrl.searchParams.get('preview') === '1') {
      const html = await publicBlocksHtml({ id: row.id, editorFormat: 'blocks-v1', contentDocument: row.document })
      return Response.json({ html: html || '' }, { headers: { 'cache-control': 'private, no-store' } })
    }
    const registry = await activeEditorRegistry()
    const read = readDocument(row.document || { version: 1, blocks: [] }, registry)
    return Response.json({
      ...info, document: read.document, unsupported: read.unsupported, blockDefinitions: blockDescriptors(registry),
      status: row.publishedAt ? 'PUBLISHED' : 'DRAFT', editorFormat: 'blocks-v1', legacyHtml: '',
      enabled: await blockEditorEnabled(), canManagePatterns: false, editingMode: 'live',
      publicPath: row.publishedAt ? localizedPath(at.locale, at.kind, row.liveSlug) : null,
    }, { headers: { 'cache-control': 'private, no-store' } })
  } catch (error) { return failure(error) }
}

export async function POST(req: NextRequest, context: Context) {
  const at = await target(context)
  if (!at) return err('ترجمه پیدا نشد.', 404)
  const actor = await requirePerm(req, translationPermission(at.kind))
  if (!actor) return err('دسترسی مجاز نیست.', 403)
  try {
    if (!(await rateLimitStrict(`ai:translation:${actor.id}`, 10, 10 * 60_000)).ok) {
      return err('تعداد درخواست‌های ترجمه زیاد است. چند دقیقه بعد دوباره تلاش کنید.', 429)
    }
    const input = await readJsonObject(req, 2 * 1024 * 1024)
    if (input.automatic === true && (input.freeBatch !== true || !(await automaticDraftLocales()).includes(at.locale))) {
      return err('تهیهٔ خودکار پیش‌نویس برای این زبان فعال نیست.', 403)
    }
    return ok(await machineTranslation(req, at, actor, input))
  } catch (error) { return failure(error) }
}

export async function PATCH(req: NextRequest, context: Context) {
  const at = await target(context)
  if (!at) return err('ترجمه پیدا نشد.', 404)
  if (!await requirePerm(req, translationPermission(at.kind))) return err('دسترسی مجاز نیست.', 403)
  try {
    const { action, slug, title, summary, updatedAt, sourceVersion } = await readJsonObject(req, 8192)
    switch (action) {
      case 'create': return ok(await writeTranslation(req, at, { action, slug, title, summary }), 201)
      case 'details': return ok(await writeTranslation(req, at, { action, expected: updatedAt, slug, title, summary }))
      case 'baseline': return ok(await writeTranslation(req, at, { action, expected: updatedAt, sourceVersion }))
      case 'publish':
      case 'withdraw': {
        const row = await writeTranslation(req, at, action === 'publish' ? { action, expected: updatedAt, sourceVersion } : { action, expected: updatedAt })
        await purgeAll('translation-publication').catch(() => undefined)
        return ok(row)
      }
      default: return err('عملیات ترجمه نامعتبر است.', 400)
    }
  } catch (error) { return failure(error) }
}

export async function PUT(req: NextRequest, context: Context) {
  const at = await target(context)
  if (!at) return err('ترجمه پیدا نشد.', 404)
  if (!await requirePerm(req, translationPermission(at.kind))) return err('دسترسی مجاز نیست.', 403)
  try {
    const { document, updatedAt } = await readJsonObject(req, 1024 * 1024)
    return ok(await writeTranslation(req, at, { action: 'document', document, expected: updatedAt }))
  } catch (error) { return failure(error) }
}
