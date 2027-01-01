import type { Prisma } from '@prisma/client'
import { templatePermissions } from '@/modules/site/domain/page-destinations'
import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdmin, auditAdminStrict } from '@/platform/audit/server'
import { permFor } from '@/modules/site/server/builder'
import { moduleGuard } from '@/extensions/server/modules'
import {
  createThemeTemplate, deleteThemeTemplate, duplicateThemeTemplate, getPostCategoryOptions, getProductCategoryOptions,
  getThemeTemplate, listThemeTemplates, updateThemeTemplate, ThemeIndexError,
} from '@/modules/site/server/theme-templates'
import { THEME_TEMPLATE_TYPES, TYPE_CODE, validateConditions, type ThemeTemplateMeta, type ThemeTemplateType } from '@/modules/site/domain/theme-templates'
import { SURFACE_PRESETS } from '@/modules/site/domain/builder-surface-presets'
import { recordSamples } from '@/modules/site/server/preview-samples'
import { businessDesignAvailable, historyDesignAvailable, promptDesignAvailable, publicProfilesAvailable } from '@/modules/site/server/builder-surfaces'
import { singleRuleSamples } from '@/modules/site/server/single-preview-samples'
import { probeEntry } from '@/modules/site/server/entry-probe'
import { profileSources } from '@/modules/celebrities/server/visibility'
import { studioSources } from '@/modules/studios/server/visibility'
import { hasSurfaceSamples, isHistorySurface, isBuilderSurface, isBusinessSurface, isForumScope, isMediaTerm, isSampleScope, isStudioSurface, BUILDER_SURFACES, surfacePreset } from '@/modules/site/domain/builder-surfaces'
import { OWNER_FRAME_PRESETS, POST_TEMPLATES, PRODUCT_TEMPLATES, THEME_PRESETS, type BundledTemplate } from '@/modules/site/domain/builder-templates'

const TYPE_PERMISSION = (type: ThemeTemplateType) => permFor(`tpl-${TYPE_CODE[type]}-xxxx`)

/** Starting points for a new template of each type. */
function presetsFor(type: ThemeTemplateType): BundledTemplate[] {
  if (type === 'single-post') return POST_TEMPLATES
  if (type === 'surface') return SURFACE_PRESETS
  if (type === 'single-product') return PRODUCT_TEMPLATES
  if (type === 'archive' || type === 'search' || type === 'not-found') return OWNER_FRAME_PRESETS[type]
  return THEME_PRESETS[type]
}

async function checkWrite(req: NextRequest, tx: Prisma.TransactionClient, ...entries: ThemeTemplateMeta[]) {
  const permissions = new Set([TYPE_PERMISSION(entries[0].type) as string, ...entries.flatMap(templatePermissions)])
  for (const permission of permissions) {
    if (!await requirePerm(req, permission, tx)) throw new ThemeIndexError('forbidden', 403)
  }
}

async function anyBuilderUser(req: NextRequest) {
  for (const permission of ['cms.pages', 'cms.posts', 'cms.products', 'settings.manage']) {
    const user = await requirePerm(req, permission)
    if (user) return user
  }
  return null
}

// Fetch labels in batches for the manager, never one request per card.
// A deleted or no-longer-public target falls back to its stored numeric ID.
async function browseLabels(templates: ThemeTemplateMeta[], editable: ThemeTemplateType[]) {
  const labels: Record<string, string> = {}
  const surfaces = editable.includes('surface') ? BUILDER_SURFACES.filter(hasSurfaceSamples) : []
  await Promise.all(surfaces.map(async surface => {
    const ids = new Set<number>()
    for (const meta of templates) {
      if (meta.surface !== surface) continue
      for (const { target } of meta.conditions) {
        if (target.startsWith('entry:')) ids.add(Number(target.slice(6)))
      }
    }
    if (!ids.size) return
    const items = await recordSamples(surface, { ids: [...ids].slice(0, 200) })
    for (const item of items) labels[surface + ':entry:' + item.id] = item.title
  }))
  await Promise.all((['single-post', 'single-product'] as const).map(async type => {
    if (!editable.includes(type)) return
    const prefix = type === 'single-post' ? 'post-id:' : 'product-id:'
    const ids = new Set<number>()
    for (const meta of templates) {
      if (meta.type !== type || (type === 'single-post' && meta.generation !== 1)) continue
      for (const { target } of meta.conditions) {
        if (target.startsWith(prefix)) ids.add(Number(target.slice(prefix.length)))
      }
    }
    if (!ids.size) return
    const items = await singleRuleSamples(type, { ids: [...ids] })
    for (const item of items) labels[prefix + item.id] = item.title
  }))
  return labels
}

function privateResponse(data: unknown) {
  const response = ok(data)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function GET(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const params = req.nextUrl.searchParams
  const probe = params.get('entryProbe')
  if (probe !== null) {
    const id = params.get('selected')
    if ((probe !== 'single-post' && probe !== 'single-product') || !id || !/^[1-9]\d{0,8}$/.test(id)) {
      return err('Invalid probe selection', 400)
    }
    if (!await requirePerm(req, TYPE_PERMISSION(probe))) return err('forbidden', 403)
    const result = await probeEntry(probe, Number(id))
    return privateResponse({ options: result ? [result] : [] })
  }
  const legacy = params.get('forumScope')
  const scope = legacy ?? params.get('browseScope')
  if (scope !== null) {
    const single = scope === 'single-post' || scope === 'single-product'
    if (!await requirePerm(req, TYPE_PERMISSION(single ? scope : 'surface'))) return err('forbidden', 403)
    if ((!single && !hasSurfaceSamples(scope)) || (legacy !== null && !isForumScope(scope))) return err('Invalid browse scope', 400)
    const query = req.nextUrl.searchParams.get('q')?.trim().slice(0, 80)
    const id = req.nextUrl.searchParams.get('selected')
    if (id && !/^[1-9]\d{0,8}$/.test(id)) return err('Invalid selection', 400)
    const lookup = (filter: { query?: string; ids?: number[] }) =>
      single ? singleRuleSamples(scope, filter) : recordSamples(scope, filter)
    const rows = await lookup({ query })
    if (id && !rows.some(row => row.id === Number(id))) {
      rows.unshift(...await lookup({ ids: [Number(id)] }))
    }
    return privateResponse({ options: rows.map(({ id, title, slug }) => ({ id, title, slug })) })
  }
  if (!await anyBuilderUser(req)) return err('forbidden', 403)
  const [templates, postCategories, productCategories] = await Promise.all([listThemeTemplates(), getPostCategoryOptions(), getProductCategoryOptions()])
  const canEdit = await Promise.all(THEME_TEMPLATE_TYPES.map(type => requirePerm(req, TYPE_PERMISSION(type))))
  const editableTypes = THEME_TEMPLATE_TYPES.filter((_type, index) => !!canEdit[index])
  const presets = Object.fromEntries(THEME_TEMPLATE_TYPES.map((type) => [type, presetsFor(type).map((entry) => ({
    id: entry.id, fa: entry.fa, en: entry.en, descFa: entry.descFa, descEn: entry.descEn, sections: entry.doc.sections.length,
  }))]))
  const scopes = params.get('browseLabels') === '1' ? editableTypes
    : params.get('forumLabels') === '1' ? editableTypes.filter(type => type === 'surface') : []
  const ruleLabels = scopes.length ? await browseLabels(templates, scopes) : undefined
  return privateResponse({ editableTypes, ruleLabels, templates: templates.filter(meta => meta.type !== 'single-post' || meta.generation === 1), postCategories, productCategories, presets })
}

export async function POST(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const body = await req.json().catch(() => null)
  if (body?.action === 'duplicate') {
    const source = await getThemeTemplate(String(body?.id || ''))
    if (!source) return err('Template not found', 404)
    const admin = await requirePerm(req, TYPE_PERMISSION(source.type))
    if (!admin) return err('forbidden', 403)
    if (source.type === 'single-post' && source.generation !== 1) return err('قالب نوشته بازنشسته شده است؛ از استایل صفحه استفاده کنید', 410)
    try {
      const meta = await duplicateThemeTemplate(source.id, { id: admin.id, email: admin.email })
      await auditAdmin({ req, actor: admin, action: 'theme.template.duplicate', targetType: 'Setting', targetId: meta.id, metadata: { from: source.id } })
      return ok({ template: meta })
    } catch (e) {
      return err(e instanceof Error ? e.message : 'Could not duplicate')
    }
  }
  const type = THEME_TEMPLATE_TYPES.find((entry) => entry === body?.type)
  if (!type) return err('Invalid template type')
  const admin = await requirePerm(req, TYPE_PERMISSION(type))
  if (!admin) return err('forbidden', 403)
  if (type === 'surface' && !isBuilderSurface(body?.surface)) return err('نوع بخش را انتخاب کنید')
  const archiveTarget = body?.archiveTarget
  if (archiveTarget !== undefined && (type !== 'archive' || (archiveTarget !== 'blog' && archiveTarget !== 'shop'))) {
    return err('مقصد آرشیو معتبر نیست', 400)
  }
  const ownerPermission = archiveTarget === 'blog' ? 'cms.posts' : archiveTarget === 'shop' ? 'cms.products' : null
  if (ownerPermission && !await requirePerm(req, ownerPermission)) return err('forbidden', 403)
  const blank = type === 'surface' && body?.preset === 'surface-blank'
  const presetId = blank ? '' : String(body?.preset || (type === 'surface' ? surfacePreset(body.surface) : ''))
  const preset = presetId ? presetsFor(type).find((entry) => entry.id === presetId) : null
  if (presetId && !preset) return err('Preset not found', 404)
  try {
    const meta = await createThemeTemplate({
      type, conditions: archiveTarget ? [{ mode: 'include', target: archiveTarget }] : undefined,
      name: String(body?.name || ''), nameEn: String(body?.nameEn || ''), doc: preset?.doc || null, solution: preset?.module, surface: isBuilderSurface(body?.surface) ? body.surface : undefined }, { id: admin.id, email: admin.email }, async (tx, created) => {
      await checkWrite(req, tx, created)
      if (ownerPermission && !await requirePerm(req, ownerPermission, tx)) throw new ThemeIndexError('forbidden', 403)
      await auditAdminStrict({ req, actor: admin, action: 'theme.template.create', targetType: 'Setting', targetId: created.id, metadata: { type, preset: presetId || 'blank', archiveTarget } }, tx)
    })
    return ok({ template: meta })
  } catch (e) {
    if (e instanceof ThemeIndexError) return err(e.message, e.status)
    return err(e instanceof Error ? e.message : 'Could not create the template')
  }
}

export async function PATCH(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const body = await req.json().catch(() => null)
  const existing = await getThemeTemplate(String(body?.id || ''))
  if (!existing) return err('Template not found', 404)
  const admin = await requirePerm(req, TYPE_PERMISSION(existing.type))
  if (!admin) return err('forbidden', 403)
  const patch: Record<string, unknown> = {}
  for (const key of ['name', 'nameEn', 'status', 'conditions', 'placement', 'priority', 'sticky', 'window', 'expectedUpdatedAt']) if (body && key in body) patch[key] = body[key]
  if (patch.window !== undefined && typeof patch.expectedUpdatedAt !== 'string') return err('نسخهٔ قالب برای زمان‌بندی لازم است', 400)
  try {
    // The public listing readers use their own database clients. Finish that lookup
    // before locking the template index and reject a changed template on commit.
    if (isSampleScope(existing.surface) && (patch.conditions !== undefined ||
      (existing.status !== 'published' && patch.status === 'published'))) {
      if (patch.conditions !== undefined && !Array.isArray(patch.conditions)) return err('Invalid conditions', 400)
      const rules = validateConditions('surface', patch.conditions ?? existing.conditions)
      const ids = [...new Set(rules.flatMap(rule =>
        rule.target.startsWith('entry:') ? [Number(rule.target.slice(6))] : []))]
      if (ids.length && (await recordSamples(existing.surface, { ids })).length !== ids.length) {
        if (existing.surface === 'community-post') return err('پست انتخاب‌شده دیگر در دسترس عموم نیست.', 400)
        if (existing.surface === 'prompt-template') return err('الگوی انتخاب‌شده دیگر در دسترس عموم نیست.', 400)
        if (existing.surface === 'business-profile') return err('کسب‌وکار انتخاب‌شده دیگر در دسترس عموم نیست.', 400)
        if (existing.surface === 'member-profile') return err('پروفایل انتخاب‌شده دیگر عمومی نیست یا در دسترس نیست.', 400)
        if (existing.surface === 'celebrity') return err('چهرهٔ انتخاب‌شده دیگر پروفایل عمومی در دسترس ندارد.', 400)
        if (isStudioSurface(existing.surface)) return err('سازندهٔ انتخاب‌شده دیگر محصول عمومی در دسترس ندارد یا بخش غیرفعال است.', 400)
        if (existing.surface === 'browse-games-franchise') return err('مجموعهٔ انتخاب‌شده بازی عمومی ندارد یا در دسترس نیست.', 400)
        if (existing.surface === 'browse-software-release') return err('نسخهٔ انتخاب‌شده یا نرم‌افزار آن دیگر در دسترس عموم نیست.', 400)
        if (existing.surface === 'browse-music-playlist') return err('پلی‌لیست انتخاب‌شده عمومی نیست یا در دسترس نیست.', 400)
        if (existing.surface === 'browse-music-language') return err('زبان یا گویش انتخاب‌شده در دسترس نیست.', 400)
        if (isMediaTerm(existing.surface)) return err('دستهٔ انتخاب‌شده در این بخش در دسترس نیست.', 400)
        return err('دسته یا برچسب انتخاب‌شده دیگر در فهرست عمومی انجمن نیست.', 400)
      }
      if (patch.expectedUpdatedAt === undefined) patch.expectedUpdatedAt = existing.updatedAt
    }
    const meta = await updateThemeTemplate(existing.id, patch, async (tx, updated, previous) => {
      await checkWrite(req, tx, previous, updated)
      if (isHistorySurface(updated.surface) && updated.status === 'published' && previous.status !== 'published'
        && !await historyDesignAvailable(updated.surface, tx)) throw new ThemeIndexError('بخش رسانه در دسترس نیست')
      if (isBusinessSurface(updated.surface) && updated.status === 'published' && previous.status !== 'published'
        && !await businessDesignAvailable(tx)) throw new ThemeIndexError('بخش تجربهٔ خرید در دسترس نیست')
      if (updated.surface === 'prompt-template' && updated.status === 'published' && previous.status !== 'published'
        && !await promptDesignAvailable(tx)) throw new ThemeIndexError('پرامپت مستر در دسترس نیست')
      if ((updated.surface === 'member-profile' || updated.surface === 'community-post') && updated.status === 'published' && previous.status !== 'published'
        && !await publicProfilesAvailable(tx)) throw new ThemeIndexError('بخش جامعه در دسترس نیست')
      if (updated.surface === 'celebrity' && updated.status === 'published' && previous.status !== 'published') {
        const { cinema, music } = await profileSources(tx)
        if (!cinema && !music) throw new ThemeIndexError('بخش چهره‌ها در دسترس نیست')
      }
      if (isStudioSurface(updated.surface) && updated.status === 'published' && previous.status !== 'published') {
        const { games, software } = await studioSources(updated.surface === 'studio-reviews', tx)
        if (!games && !software) throw new ThemeIndexError('بخش سازندگان یا دیدگاه‌ها در دسترس نیست')
      }
      await auditAdminStrict({ req, actor: admin, action: 'theme.template.update', targetType: 'Setting', targetId: updated.id, metadata: {
        status: updated.status, conditions: updated.conditions.length, placement: updated.placement.kind,
        ...(patch.window !== undefined && { previousWindow: previous.window ?? null, window: updated.window ?? null }),
      } }, tx) })
    return ok({ template: meta })
  } catch (e) {
    return err(e instanceof Error ? e.message : 'Could not update the template', e instanceof ThemeIndexError ? e.status : 400)
  }
}

export async function DELETE(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const id = String(req.nextUrl.searchParams.get('id') || '')
  const existing = await getThemeTemplate(id)
  if (!existing) return err('Template not found', 404)
  const admin = await requirePerm(req, TYPE_PERMISSION(existing.type))
  if (!admin) return err('forbidden', 403)
  try {
    await deleteThemeTemplate(id, async (tx, current) => {
      await checkWrite(req, tx, current)
      await auditAdminStrict({ req, actor: admin, action: 'theme.template.delete', targetType: 'Setting', targetId: id, metadata: { type: current.type, name: current.name } }, tx)
    })
  } catch (e) {
    if (e instanceof ThemeIndexError) return err(e.message, e.status)
    throw e
  }
  return ok({ deleted: true })
}
