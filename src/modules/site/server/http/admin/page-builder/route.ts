import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import {
  activePagePermissions, readBuilderState, BUILDER_PAGE_ID, SCRIPT_PERMISSION, clearBuilderDraft, docUsesScripts, introducesScripts, getBuilderDoc, getBuilderDraft, permFor, sanitizeBuilderDoc, saveBuilderDoc,
} from '@/modules/site/server/builder'
import { BUILDER_DOC_LIMIT, emptyDoc, parseBuilderDoc } from '@/modules/site/domain/builder'
import { THEME_TYPE_LABELS, templateTypeOf } from '@/modules/site/domain/theme-templates'
import { isDetailTemplate, type ArchiveOption, type DetailOption } from '@/modules/site/domain/preview-samples'
import { BROWSE_PAGES, hasSurfaceSamples, isBrowseSurface, isScopedBrowse } from '@/modules/site/domain/builder-surfaces'
import { archiveOptions, detailOptions } from '@/modules/site/server/preview-samples'
import { getThemeTemplate } from '@/modules/site/server/theme-templates'
import { RevisionError } from '@/modules/content/server/revisions'
import { moduleGuard } from '@/extensions/server/modules'


function readPageId(value: unknown): string | null {
  const id = String(value || '').trim()
  return BUILDER_PAGE_ID.test(id) ? id : null
}

async function locate(pageId: string, sample: string | null): Promise<{ title: string; titleEn: string; path: string; status?: string; archiveOptions?: ArchiveOption[]; browse?: boolean; sampleLookup?: boolean; detailOptions?: DetailOption[] }> {
  if (templateTypeOf(pageId)) {
    const meta = await getThemeTemplate(pageId)
    if (!meta) return { title: pageId, titleEn: pageId, path: '' }
    const p = meta.placement
    const browse = meta.type === 'surface' && isBrowseSurface(meta.surface) ? BROWSE_PAGES[meta.surface] : null
    const options = (!browse || isScopedBrowse(meta.surface)) && isDetailTemplate(meta.type) && meta.surface !== 'dashboard' && meta.surface !== 'account'
      ? await detailOptions(meta) : undefined
    // A link from the inspector can point past the first window. Keep the
    // automatic sample first and recheck owner visibility and template rules.
    if (options && sample && !options.some(item => item.key === sample)) {
      const selected = (await detailOptions(meta, undefined, sample)).find(item => item.key === sample)
      if (selected) options.push(selected)
    }
    const path = isScopedBrowse(meta.surface) ? '' : browse ? browse.href : meta.type !== 'page' ? '' : p.kind === 'home' ? '/' : p.kind === 'blog' ? '/blog' : p.kind === 'shop' ? '/products' : p.kind === 'section' ? `/${p.slug}` : ''
    return { ...(meta.type === 'archive' && { archiveOptions: await archiveOptions(meta) }),
      ...(browse?.searchable && { browse: true }),
      ...(meta.type === 'surface' && { surface: meta.surface }),
      ...((hasSurfaceSamples(meta.surface) || meta.type === 'single-product' || meta.type === 'single-post') && { sampleLookup: true }),
      ...(options && { detailOptions: options }),
      title: `${THEME_TYPE_LABELS[meta.type].fa}: ${meta.name}`, titleEn: `${THEME_TYPE_LABELS[meta.type].en}: ${meta.nameEn || meta.name}`, path: meta.status === 'published' ? path : '', status: meta.status === 'published' ? 'PUBLISHED' : 'DRAFT' }
  }
  if (pageId === 'home') return { title: 'صفحه اصلی', titleEn: 'Home', path: '/' }
  if (pageId === 'blog') return { title: 'مجله', titleEn: 'Journal', path: '/blog' }
  const post = /^post-(\d+)$/.exec(pageId)
  if (post) {
    const row = await db.post.findUnique({ where: { id: Number(post[1]) }, select: { title: true, titleEn: true, slug: true } })
    return row ? { title: row.title, titleEn: row.titleEn || row.title, path: `/blog/${row.slug}` } : { title: pageId, titleEn: pageId, path: '/blog' }
  }
  const product = /^product-(\d+)$/.exec(pageId)
  if (product) {
    const row = await db.product.findUnique({ where: { id: Number(product[1]) }, select: { name: true, nameEn: true, slug: true } })
    return row ? { title: row.name, titleEn: row.nameEn || row.name, path: `/products/${row.slug}` } : { title: pageId, titleEn: pageId, path: '/products' }
  }
  if (!/^\d+$/.test(pageId)) return { title: pageId, titleEn: pageId, path: '/' }
  const page = await db.page.findUnique({ where: { id: Number(pageId) }, select: { title: true, titleEn: true, slug: true, status: true } })
  return page ? { title: page.title, titleEn: page.titleEn || page.title, path: `/p/${page.slug}`, status: page.status } : { title: pageId, titleEn: pageId, path: '/' }
}

export async function GET(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const pageId = readPageId(req.nextUrl.searchParams.get('pageId'))
  if (!pageId) return err('Invalid page ID')
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return err('forbidden', 403)
  const search = req.nextUrl.searchParams.get('sampleQuery')
  if (search !== null) {
    if (!isDetailTemplate(templateTypeOf(pageId)) || search.length > 80) return err('Invalid sample query', 400)
    const template = await getThemeTemplate(pageId)
    if (!template || (template.type === 'surface' && !hasSurfaceSamples(template.surface))) return err('Sample list not found', 404)
    const response = ok({ options: await detailOptions(template, search.trim()) })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  const [snapshot, draft] = await Promise.all([readBuilderState(pageId), getBuilderDraft(pageId, admin.id)])
  const visible = draft.present && (!draft.legacy || await requirePerm(req, SCRIPT_PERMISSION))
  const meta = await locate(pageId, req.nextUrl.searchParams.get('sample'))
  return ok({ revision: snapshot.revision, pageId, templateType: templateTypeOf(pageId), meta, doc: snapshot.doc || emptyDoc(), draft: visible ? { doc: draft.doc, version: draft.version, baseRevision: draft.baseRevision ?? null } : null })
}

export async function PUT(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const body = await req.json().catch(() => null)
  const pageId = readPageId(body?.pageId)
  if (!pageId) return err('Invalid page ID')
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return err('forbidden', 403)
  if (JSON.stringify(body?.doc ?? null).length > BUILDER_DOC_LIMIT) return err('Builder document too large', 413)
  let doc
  try { doc = sanitizeBuilderDoc(parseBuilderDoc(body?.doc, 'submission')) } catch (e) { return err(e instanceof Error ? e.message : 'Invalid document') }
  const draftDoc = doc
  if (/^post-\d+$/.test(pageId)) doc = { ...doc, layout: { header: doc.layout?.header || 'default', footer: doc.layout?.footer || 'default', ...doc.layout, designVersion: 1 as const } }
  const scripts = docUsesScripts(doc)
  if (await introducesScripts(pageId, doc) && !await requirePerm(req, SCRIPT_PERMISSION)) {
    return err('Advanced code (JavaScript) requires the site settings permission', 403)
  }
  if (body.expectedRevision !== undefined && (typeof body.expectedRevision !== 'string' || !/^[a-f0-9]{64}$/.test(body.expectedRevision))) return err('نسخهٔ طرح معتبر نیست')
  let cleared = false
  let revision: string
  try {
    revision = await saveBuilderDoc(pageId, doc, { id: admin.id, email: admin.email }, undefined, body.expectedRevision, async tx => {
      for (const permission of await activePagePermissions(pageId, tx)) {
        if (!await requirePerm(req, permission, tx)) throw new RevisionError('دسترسی ویرایش این جایگاه را ندارید', 403)
      }
      cleared = await clearBuilderDraft(pageId, draftDoc, admin.id, tx, body.draftVersion)
      await auditAdminStrict({ req, actor: admin, action: 'page.builder.update', targetType: 'Setting', targetId: pageId, metadata: { mode: doc.mode, sections: doc.sections.length, pageId, advancedCode: scripts } }, tx)
    })
  } catch (error) {
    if (error instanceof RevisionError) return err(error.message, error.status)
    if ((error as { code?: string } | null)?.code === 'P2028') {
      // Do not replay a write automatically. An explicit retry still has to
      // claim the same document revision and respect newer private drafts.
      return err('ذخیرهٔ طرح تأیید نشد. تغییرات را بررسی کنید و دوباره ذخیره کنید.', 503, { code: 'BUILDER_SAVE_INTERRUPTED' })
    }
    throw error
  }
  return ok({ saved: true, pageId, revision, doc, cleared })
}
