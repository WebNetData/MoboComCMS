import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { feedEntries } from '@/modules/site/server/builder-entries'
import { journalAuthors } from '@/modules/site/server/builder-authors'
import { auditAdmin } from '@/platform/audit/server'
import {
  BUILDER_PAGE_ID, SCRIPT_PERMISSION, addUserTemplate, docUsesScripts, listUserTemplates, permFor, removeUserTemplate,
} from '@/modules/site/server/builder'
import { BUNDLED_TEMPLATES, PAGE_TEMPLATES, POST_TEMPLATES, type BundledTemplate } from '@/modules/site/domain/builder-templates'
import { isMediaSource, parseBuilderDoc } from '@/modules/site/domain/builder'

const MAX_BODY = 600_000

function readPageId(value: unknown): string | null {
  const id = String(value || '').trim()
  return BUILDER_PAGE_ID.test(id) ? id : null
}

const summary = (template: BundledTemplate) => ({
  id: template.id,
  fa: template.fa,
  en: template.en,
  descFa: template.descFa,
  descEn: template.descEn,
  sections: template.doc.sections.length,
  doc: template.doc,
})

export async function GET(req: NextRequest) {
  const pageId = readPageId(req.nextUrl.searchParams.get('pageId'))
  if (!pageId) return err('Invalid page ID')
  if (!await requirePerm(req, permFor(pageId))) return err('forbidden', 403)
  const options = req.nextUrl.searchParams.get('options')
  if (options === 'journal-authors' || options === 'feed-entries') {
    const off = await moduleGuard('page-builder')
    if (off) return off
    const params = req.nextUrl.searchParams
    const type = params.get('type')
    if (options === 'feed-entries' && type !== 'posts' && type !== 'products' && type !== 'media') return err('Invalid feed type')
    if (options === 'feed-entries' && type === 'media' && !isMediaSource(params.get('source'))) return err('Invalid media source')
    const response = ok(options === 'feed-entries'
      ? await feedEntries(type === 'posts' || type === 'media' ? type : 'products', params)
      : await journalAuthors(params))
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  return ok({
    bundled: BUNDLED_TEMPLATES.map(summary),
    // Whole pages to start from (a foreign payment page, a service page, a campaign).
    pageBundled: PAGE_TEMPLATES.map(summary),
    postBundled: [], // Article-template authoring retired; stored documents remain readable.
    mine: await listUserTemplates(),
  })
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const pageId = readPageId(body?.pageId)
  if (!pageId) return err('Invalid page ID')
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return err('forbidden', 403)
  if (body?.kind === 'post') return err('قالب نوشته بازنشسته شده است؛ از استایل صفحه و زیباسازی متن استفاده کنید', 410)
  if (JSON.stringify(body?.doc ?? null).length > MAX_BODY) return err('Template too large', 413)
  const name = String(body?.name || '').trim()
  if (!name) return err('Template name is required')
  let doc
  try { doc = parseBuilderDoc(body?.doc, 'submission') } catch (e) { return err(e instanceof Error ? e.message : 'Invalid document') }
  if (!doc.sections.length && doc.mode !== 'code') return err('The page is empty — add at least one section first')
  if (docUsesScripts(doc) && !await requirePerm(req, SCRIPT_PERMISSION)) {
    return err('Advanced code (JavaScript) requires the site settings permission', 403)
  }
  const kind = body?.kind === 'post' && pageId.startsWith('post-') ? 'post' : 'page'
  try {
    const result = await addUserTemplate({ name, nameEn: String(body?.nameEn || ''), doc, kind })
    await auditAdmin({ req, actor: admin, action: 'page.builder.template.create', targetType: 'Setting', targetId: pageId, metadata: { name, kind, sections: doc.sections.length } })
    return ok(result)
  } catch (e) {
    return err(e instanceof Error ? e.message : 'Could not save the template')
  }
}

export async function DELETE(req: NextRequest) {
  const pageId = readPageId(req.nextUrl.searchParams.get('pageId'))
  if (!pageId) return err('Invalid page ID')
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return err('forbidden', 403)
  const id = String(req.nextUrl.searchParams.get('id') || '')
  let result
  try { result = await removeUserTemplate(id) } catch {
    return err('Could not update the template library. Please retry.', 409)
  }
  if (!result.removed) return err('Template not found', 404)
  await auditAdmin({ req, actor: admin, action: 'page.builder.template.delete', targetType: 'Setting', targetId: id, metadata: { pageId } })
  return ok(result)
}
