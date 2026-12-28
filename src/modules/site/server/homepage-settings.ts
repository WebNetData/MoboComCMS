import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { currentAdminHasPermission, requirePerm } from '@/modules/identity/server/access'
import { isModuleEnabled, moduleGuard, getModuleStates } from '@/extensions/server/modules'
import { auditAdminStrict } from '@/platform/audit/server'
import { atDestination, destinationPlacement, DESIGN_DESTINATIONS, isSurfaceDefault, matchesDestinationType, type PageDestination } from '../domain/page-destinations'
import { emptyPlacement, pickTemplate, type ThemeTemplateMeta } from '../domain/theme-templates'
import { hasDashboardContent } from '../domain/builder-surfaces'
import { SPECIALIST_HOMES } from '../domain/specialist-homes'
import { createThemeTemplate, mutateThemeIndex, readThemeIndex, ThemeIndexError } from './theme-templates'
import { builderKey } from './builder'
import { parseBuilderDoc } from '../domain/builder'
import { closedSectionPlugins } from './maintenance'

async function manager(req: NextRequest, tx?: Prisma.TransactionClient) {
  const actor = await requirePerm(req, 'settings.manage', tx)
  if (!actor || !await requirePerm(req, 'cms.pages', tx)) throw new ThemeIndexError('مجوز تنظیمات و مدیریت صفحات لازم است', 403)
  if (await moduleGuard('page-builder', tx)) throw new ThemeIndexError('صفحه‌ساز غیرفعال است', 404)
  return actor
}
/** Only an unambiguous catch-all belongs to the default picker. Exact entries always keep their rules. */
function surfaceState(list: ThemeTemplateMeta[], target: PageDestination) {
  const published = list.filter(t => t.status === 'published' && matchesDestinationType(t, target))
  const general = published.filter(t => t.conditions.some(rule => rule.mode === 'include' && rule.target === 'all'))
  const conflict = general.length > 1 || general.some(t => !isSurfaceDefault(t))
  const selected = pickTemplate(general, 'surface', { route: 'surface', surface: target.surface, entryId: 0 })
  return { selectedId: selected?.id ?? null, conflict, exceptions: published.filter(t => !isSurfaceDefault(t)).length }
}

export async function homepageSettings(req: NextRequest) {
  const actor = await manager(req)
  const [{ list, revision }, modules, closed] = await Promise.all([readThemeIndex(), getModuleStates(), closedSectionPlugins()])
  const available = (id: string) => modules[id] !== false && !closed.has(id)
  const allowed = DESIGN_DESTINATIONS.filter(d => !d.permission || currentAdminHasPermission(actor, d.permission))
  const destinations = allowed.map(d => ({
    id: d.id, enabled: !d.modules.length || d.modules.some(available),
    ...(d.surface ? surfaceState(list, d) : {}),
  }))
  const templates = list.filter(t => t.type === 'page' || (t.type === 'surface' && allowed.some(d => d.surface === t.surface)))
  return { revision, destinations, templates,
    selectedId: list.find(t => t.type === 'page' && t.status === 'published' && t.placement.kind === 'home')?.id || null,
    presets: SPECIALIST_HOMES.map(({ id, fa, descFa, module, doc }) => ({ id, name: fa, description: descFa, module, sections: doc.sections.length })),
    modules: Object.fromEntries(SPECIALIST_HOMES.map(p => [p.module, available(p.module)])) }
}
export async function createHomepageDraft(req: NextRequest, presetId: unknown) {
  const actor = await manager(req), preset = SPECIALIST_HOMES.find(p => p.id === presetId)
  if (!preset) throw new ThemeIndexError('طرح پیدا نشد', 404)
  const template = await createThemeTemplate({ type: 'page', name: preset.fa, doc: preset.doc, solution: preset.module }, actor, async (tx, meta) => {
    await manager(req, tx)
    await auditAdminStrict({ req, actor, action: 'site.homepage.draft', targetType: 'theme-template', targetId: meta.id, metadata: { preset: preset.id } }, tx)
  })
  return { ...await homepageSettings(req), createdId: template.id }
}
export async function selectHomepage(req: NextRequest, input: Record<string, unknown>) {
  if (typeof input.revision !== 'string' || (input.templateId !== null && typeof input.templateId !== 'string')) throw new ThemeIndexError('درخواست انتخاب طرح معتبر نیست', 400)
  const destination = DESIGN_DESTINATIONS.find(d => d.id === (input.destination === undefined ? 'home' : input.destination))
  if (!destination) throw new ThemeIndexError('مقصد طرح معتبر نیست', 400)
  await manager(req)
  await mutateThemeIndex(async (list, tx, revision) => {
    const actor = await manager(req, tx)
    if (destination.permission && !currentAdminHasPermission(actor, destination.permission)) throw new ThemeIndexError('دسترسی به این بخش ندارید', 403)
    if (revision !== input.revision) throw new ThemeIndexError('قالب‌ها تغییر کرده‌اند؛ فهرست را تازه کنید')
    if (destination.surface && surfaceState(list, destination).conflict) {
      throw new ThemeIndexError('چند پیش‌فرض یا شرط ترکیبی وجود دارد. ابتدا شرط‌ها را در مدیریت قالب‌ها بررسی کنید.')
    }
    const chosen = input.templateId === null ? null : list.find(t => t.id === input.templateId && matchesDestinationType(t, destination))
    if (input.templateId !== null && !chosen) throw new ThemeIndexError('صفحه پیدا نشد', 404)
    if (chosen) {
      if (destination.surface && !isSurfaceDefault(chosen)) throw new ThemeIndexError('شرط‌های اختصاصی این طرح را در مدیریت قالب‌ها ویرایش کنید.')
      if (chosen.placement.kind !== 'none' && !atDestination(chosen, destination)) throw new ThemeIndexError('برای حفظ جایگاه قبلی، ابتدا از این قالب نسخهٔ کپی بسازید')
      const closed = await closedSectionPlugins()
      const available = async (id: string) => !closed.has(id) && await isModuleEnabled(id, tx)
      if (destination.modules.length && !(await Promise.all(destination.modules.map(available))).some(Boolean)) throw new ThemeIndexError('مقصد غیرفعال یا در حال نگهداری است')
      if (chosen.solution && !await available(chosen.solution)) throw new ThemeIndexError('بخش این طرح غیرفعال یا در حال نگهداری است')
      const row = await tx.setting.findUnique({ where: { key: builderKey(chosen.id) } })
      const doc = row && parseBuilderDoc(JSON.parse(row.value))
      if (!doc?.sections.length || (destination.surface && doc.mode !== 'builder')) throw new ThemeIndexError('طرح خالی یا نامعتبر را نمی‌توان منتشر کرد')
      if (destination.surface === 'dashboard' && !hasDashboardContent(doc)) {
        throw new ThemeIndexError('برای پیشخوان حداقل یک بخش زنده یا بلوک محتوای اصلی لازم است.')
      }
    }
    const previous = list.find(t => t.status === 'published' && atDestination(t, destination))
    const now = new Date().toISOString()
    if (previous && previous !== chosen) {
      if (destination.surface) previous.status = 'draft'
      else previous.placement = emptyPlacement()
      previous.updatedAt = now
    }
    if (chosen) {
      chosen.status = 'published'
      if (!destination.surface) chosen.placement = { ...destinationPlacement(destination),
        postCategoryId: chosen.placement.postCategoryId, productCategoryId: chosen.placement.productCategoryId }
      chosen.updatedAt = now
    }
    await auditAdminStrict({ req, actor, action: 'site.homepage.select', targetType: 'theme-template', targetId: chosen?.id || 'default', metadata: { destination: destination.id, before: previous?.id || null, after: chosen?.id || null } }, tx)
  })
  return homepageSettings(req)
}
