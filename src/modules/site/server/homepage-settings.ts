import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import type { EntryDesignChoice, EntryStarter, ItemDesigns } from '../domain/entry-probe'
import { currentAdminHasPermission, requirePerm } from '@/modules/identity/server/access'
import { isModuleEnabled, moduleGuard, getModuleStates } from '@/extensions/server/modules'
import { storefrontEnabledFrom } from '@/modules/catalog/server/storefront'
import { auditAdminStrict } from '@/platform/audit/server'
import { atDestination, destinationPlacement, destinationPermissions, DESIGN_DESTINATIONS, hasDestinationSamples, hasGeneralInclude, isDestinationDefault, matchesDestinationType, type PageDestination } from '../domain/page-destinations'
import { emptyPlacement, placementConflict, type ThemeTemplateMeta } from '../domain/theme-templates'
import type { BundledTemplate } from '../domain/builder-templates'
import { hasDashboardContent, isBrowseSurface, isBusinessSurface, surfacePreset } from '../domain/builder-surfaces'
import { transferFragment } from '../domain/builder-transfer'
import { safeTransferLinks } from './builder-transfer'
import { SPECIALIST_HOMES } from '../domain/specialist-homes'
import { createThemeTemplate, mutateThemeIndex, readThemeIndex, ThemeIndexError } from './theme-templates'
import { builderKey, builderRevision, readBuilderState, sanitizeBuilderDoc } from './builder'
import { parseBuilderDoc } from '../domain/builder'
import { closedSectionPlugins } from './maintenance'

async function manager(req: NextRequest, tx?: Prisma.TransactionClient) {
  const actor = await requirePerm(req, 'settings.manage', tx)
  if (!actor || !await requirePerm(req, 'cms.pages', tx)) throw new ThemeIndexError('مجوز تنظیمات و مدیریت صفحات لازم است', 403)
  if (await moduleGuard('page-builder', tx)) throw new ThemeIndexError('صفحه‌ساز غیرفعال است', 404)
  return actor
}
/** Only an unambiguous catch-all belongs to the default picker. Exact entries always keep their rules. */
function defaultState(list: ThemeTemplateMeta[], target: PageDestination) {
  const published = list.filter(t => t.status === 'published' && matchesDestinationType(t, target))
  const general = published.filter(t => hasGeneralInclude(t, target))
  const conflict = general.length > 1 || general.some(t => !isDestinationDefault(t, target))
  return { selectedId: conflict ? null : general[0]?.id ?? null, conflict, exceptions: published.filter(t => !isDestinationDefault(t, target)).length }
}

/** Look up only the requested destination. No private draft or template
 * conditions are accepted from the client, even for a full manager. */
async function sampleAccess(req: NextRequest, id: unknown, tx?: Prisma.TransactionClient) {
  const actor = await manager(req, tx)
  const target = DESIGN_DESTINATIONS.find(item => item.id === id)
  if (!target || !hasDestinationSamples(target)) throw new ThemeIndexError('درخواست نمونه معتبر نیست', 400)
  if (!destinationPermissions(target).every(key => currentAdminHasPermission(actor, key))) {
    throw new ThemeIndexError('دسترسی به این بخش ندارید', 403)
  }
  return { actor, target }
}

async function publicOptions(target: PageDestination, query: string, choice?: string) {
  if (query.length > 80) throw new ThemeIndexError('درخواست نمونه معتبر نیست', 400)
  if (target.surface === 'studio-reviews' && (await closedSectionPlugins()).has('reviews')) return { options: [] }
  const { detailOptions } = await import('./preview-samples')
  const options = await detailOptions({
    type: target.ownerFrame ?? 'surface', surface: target.surface, generation: 1,
    conditions: [{ mode: 'include', target: 'all' }],
  }, query.trim(), choice)
  return { options: options.filter(item => item.path) }
}

export async function homepageSamples(req: NextRequest, id: string, query: string) {
  return publicOptions((await sampleAccess(req, id)).target, query)
}

async function selectedExample(req: NextRequest, destination: unknown, key: unknown) {
  const { actor, target } = await sampleAccess(req, destination)
  if (typeof key !== 'string' || !/^entry:[1-9]\d{0,8}$/.test(key)) throw new ThemeIndexError('نمونه را انتخاب کنید', 400)
  const { options } = await publicOptions(target, '', key)
  const item = options.find(option => option.key === key)
  if (!item) throw new ThemeIndexError('این مورد دیگر در دسترس نیست. فهرست نمونه‌ها را تازه کنید.', 409)
  const type = target.ownerFrame ?? 'surface'
  const rule = type === 'single-post' ? 'post-id:' + key.slice(6) : type === 'single-product' ? 'product-id:' + key.slice(6) : key
  return { actor, target, item, type, rule, id: Number(key.slice(6)) } as const
}

/** The actual resolver chooses the live layout. A direct assignment can
 * override a published condition. Return only authorized edit links. */
export async function homepageItemDesigns(req: NextRequest, destination: string, key: string): Promise<{ options: ItemDesigns[] }> {
  const resolved = await resolveItemDesigns(await selectedExample(req, destination, key))
  return { options: resolved ? [resolved.result] : [] }
}

async function resolveItemDesigns({ target, type, id, rule }: Awaited<ReturnType<typeof selectedExample>>) {
  let choice: EntryDesignChoice
  if (type === 'single-post' || type === 'single-product') {
    const { probeEntry } = await import('./entry-probe')
    const probe = await probeEntry(type, id)
    if (!probe) return null
    choice = probe.layout
  } else if (target.surface) {
    const { resolveSurfaceTemplate } = await import('./builder-surfaces')
    const frame = await resolveSurfaceTemplate(target.surface, id)
    choice = frame ? { source: 'rule', id: frame.meta.id } : { source: 'default' }
  } else return null

  const { list, revision } = await readThemeIndex()
  const eligible = list.filter(t => matchesDestinationType(t, target))
  const summary = ({ id, name, status }: ThemeTemplateMeta) => ({ id, name, status })
  const active = eligible.find(t => t.id === choice.id)
  const specific = eligible.filter(t => t.id !== choice.id && t.conditions.length === 1 &&
    t.conditions[0].mode === 'include' && t.conditions[0].target === rule)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(summary)
  const result: ItemDesigns = { source: choice.source, ...(active && { active: summary(active) }), specific }
  if (!active || active.status !== 'published') return { result }
  const state = await readBuilderState(active.id)
  if (!state.doc) return { result }
  result.copyRevision = builderRevision(JSON.stringify([target.id, rule, active.id, active.updatedAt, state.revision]))
  return { result, copy: { id: active.id, doc: state.doc, revision: state.revision, index: revision } }
}

function staleCopy() {
  return new ThemeIndexError('قالب فعال تغییر کرده است. «بررسی دوباره» را بزنید و سپس نسخه بسازید.', 409)
}

async function entryPresets(type: 'single-post' | 'single-product') {
  const { POST_TEMPLATES, PRODUCT_TEMPLATES } = await import('../domain/builder-templates')
  return type === 'single-post' ? POST_TEMPLATES : PRODUCT_TEMPLATES
}

async function destinationStarters(target: PageDestination): Promise<EntryStarter[]> {
  let presets: BundledTemplate[] = []
  if (target.ownerFrame === 'single-post' || target.ownerFrame === 'single-product') presets = await entryPresets(target.ownerFrame)
  else if (target.ownerFrame === 'archive' || target.ownerFrame === 'search' || target.ownerFrame === 'not-found') {
    presets = (await import('../domain/builder-templates')).OWNER_FRAME_PRESETS[target.ownerFrame]
  } else if (target.surface) {
    const { SURFACE_PRESETS } = await import('../domain/builder-surface-presets')
    const id = surfacePreset(target.surface)
    presets = SURFACE_PRESETS.filter(item => item.id === id)
  }
  return presets.map(({ id, fa, descFa, doc }) => ({
    id, title: fa, description: descFa,
    rows: doc.sections.map(section => section.columns.map(column => column.width)),
  }))
}

async function draftSource(example: Awaited<ReturnType<typeof selectedExample>>, revision: unknown, starter: unknown) {
  if (starter !== undefined && (revision !== undefined || example.target.surface || typeof starter !== 'string')) {
    throw new ThemeIndexError('طرح اولیه را برای همین بخش انتخاب کنید', 400)
  }
  if (revision !== undefined) {
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) throw staleCopy()
    const resolved = await resolveItemDesigns(example)
    if (!resolved?.copy || resolved.result.copyRevision !== revision) throw staleCopy()
    return { doc: resolved.copy.doc, copy: resolved.copy }
  }
  const { type, target } = example
  const single = type === 'single-post' || type === 'single-product'
  const presetId = target.surface ? surfacePreset(target.surface) : starter ?? (type === 'single-post' ? 'post-classic' : 'product-classic')
  const presets = single ? await entryPresets(type) : (await import('../domain/builder-surface-presets')).SURFACE_PRESETS
  const preset = presets.find(p => p.id === presetId)
  if (!preset) throw new ThemeIndexError('طرح اولیه برای این مقصد موجود نیست', 409)
  return { doc: preset.doc, preset: preset.id }
}

/** A scoped draft is created with its exact rule in the initial transaction.
 * Never briefly create a general layout or trust a title, URL or rule from the browser. */
export async function createEntryDraft(req: NextRequest, input: Record<string, unknown>) {
  const example = await selectedExample(req, input.destination, input.sample)
  const { actor, target, item, type, rule } = example
  const { doc, copy, preset } = await draftSource(example, input.copyRevision, input.starter)
  const template = await createThemeTemplate({
    type, surface: target.surface, name: (copy ? 'نسخهٔ اختصاصی · ' : target.name + ' · ') + item.title, doc,
    conditions: [{ mode: 'include', target: rule }],
  }, actor, async (tx, created) => {
    await sampleAccess(req, target.id, tx)
    if (copy) {
      const stored = await tx.setting.findUnique({ where: { key: builderKey(copy.id) }, select: { value: true } })
      if (!stored || builderRevision(stored.value) !== copy.revision || (await readThemeIndex(tx)).revision !== copy.index) throw staleCopy()
    }
    await auditAdminStrict({ req, actor, action: 'site.homepage.draft', targetType: 'theme-template', targetId: created.id,
      metadata: { destination: target.id, rule, ...(copy ? { sourceTemplate: copy.id } : { preset }) } }, tx)
  })
  return { ...await homepageSettings(req), createdId: template.id }
}

async function listingAccess(actor: Awaited<ReturnType<typeof manager>>, from: PageDestination, to: PageDestination, tx?: Prisma.TransactionClient) {
  const owners = [from, to]
  if (!owners.flatMap(destinationPermissions).every(permission => currentAdminHasPermission(actor, permission))) {
    throw new ThemeIndexError('برای کپی طرح به دسترسی مدیریت هر دو بخش نیاز دارید.', 403)
  }
  const closed = await closedSectionPlugins(tx)
  for (const id of new Set(owners.flatMap(owner => owner.modules))) {
    if (closed.has(id) || !await isModuleEnabled(id, tx)) throw new ThemeIndexError('یکی از بخش‌ها غیرفعال یا در حال نگهداری است.')
  }
}

async function browseSource(req: NextRequest, input: Record<string, unknown>) {
  const actor = await manager(req)
  const target = DESIGN_DESTINATIONS.find(d => d.id === input.destination)
  if (!target || !isBrowseSurface(target.surface) || typeof input.sourceId !== 'string' || typeof input.revision !== 'string') {
    throw new ThemeIndexError('درخواست کپی طرح فهرست معتبر نیست.', 400)
  }
  const { list, revision } = await readThemeIndex()
  const stale = () => new ThemeIndexError('طرح مبدأ تغییر کرده است. فهرست طرح‌ها را تازه و دوباره بررسی کنید.')
  if (input.revision !== revision) throw stale()
  const source = list.find(t => t.id === input.sourceId && t.type === 'surface')
  const from = DESIGN_DESTINATIONS.find(d => d.surface && d.surface === source?.surface)
  if (!source || !from || !isBrowseSurface(from.surface)) throw new ThemeIndexError('طرح فهرست پیدا نشد.', 404)
  await listingAccess(actor, from, target)
  if (source.solution || from.id === target.id || !isDestinationDefault(source, from)) {
    throw new ThemeIndexError('یک طرح عمومی از فهرست دیگری انتخاب کنید.', 400)
  }
  const saved = await readBuilderState(source.id)
  const fragment = saved.doc && transferFragment(saved.doc, { kind: 'design', id: '' })
  if (!fragment) throw new ThemeIndexError('برای کپی، ابتدا یک طرح دیداری غیرخالی ذخیره کنید.', 422)
  const doc = sanitizeBuilderDoc(fragment)
  const copyRevision = builderRevision(JSON.stringify([target.id, source.id, revision, saved.revision]))
  return { actor, target, from, source, doc, revision, sourceRevision: saved.revision, copyRevision }
}

export async function browseCopySummary(req: NextRequest, input: Record<string, unknown>) {
  const { doc, copyRevision } = await browseSource(req, input)
  const widgets = doc.sections.flatMap(section => section.columns.flatMap(column => column.widgets))
  return { options: [{ sections: doc.sections.length, widgets: widgets.length, copyRevision }] }
}

/** Only saved visual sections travel. The target keeps its own listing, rules and publication state. */
export async function copyBrowseDraft(req: NextRequest, input: Record<string, unknown>) {
  const { actor, target, from, source, doc, revision, sourceRevision, copyRevision } = await browseSource(req, input)
  const changed = () => new ThemeIndexError('طرح مبدأ تغییر کرده است. «بررسی دوباره» را بزنید.')
  if (input.copyRevision !== copyRevision) throw changed()
  const template = await createThemeTemplate({
    type: 'surface', surface: target.surface, name: target.name + ' · ' + source.name, doc,
  }, actor, async (tx, created) => {
    const current = await manager(req, tx)
    await listingAccess(current, from, target, tx)
    const row = await tx.setting.findUnique({ where: { key: builderKey(source.id) }, select: { value: true } })
    if (!row || builderRevision(row.value) !== sourceRevision || (await readThemeIndex(tx)).revision !== revision) throw changed()
    if (!await safeTransferLinks(doc, created.id, { tx })) {
      throw new ThemeIndexError('طرح دارای کد پیشرفته، بلوک ویژهٔ بخش دیگر یا ارجاع نامعتبر است.', 422)
    }
    await auditAdminStrict({ req, actor: current, action: 'site.homepage.draft', targetType: 'theme-template', targetId: created.id,
      metadata: { destination: target.id, sourceDestination: from.id, sourceTemplate: source.id, sourceRevision } }, tx)
  })
  return { ...await homepageSettings(req), createdId: template.id }
}

export async function homepageSettings(req: NextRequest) {
  const actor = await manager(req)
  const [{ list, revision }, modules, closed, storefront] = await Promise.all([readThemeIndex(), getModuleStates(), closedSectionPlugins(), storefrontEnabledFrom()])
  const available = (id: string) => modules[id] !== false && !closed.has(id)
  const allowed = DESIGN_DESTINATIONS.filter(d => destinationPermissions(d).every(p => currentAdminHasPermission(actor, p)))
  const destinations = await Promise.all(allowed.map(async d => ({
    id: d.id, enabled: (d.surface !== 'celebrity' || !closed.has('celebrities'))
      && (!(d.surface === 'studio-reviews' || isBusinessSurface(d.surface)) || available('reviews'))
      && (storefront || (d.ownerFrame !== 'single-product' && d.archiveTarget !== 'shop')) && (!d.modules.length || d.modules.some(available)),
    ...(d.surface || d.ownerFrame ? defaultState(list, d) : {}),
    ...((d.ownerFrame || d.surface) && { starters: await destinationStarters(d) }),
  })))
  const templates = list.filter(t => allowed.some(d => matchesDestinationType(t, d) && (!d.archiveTarget || isDestinationDefault(t, d))))
  return { revision, destinations, templates,
    selectedId: list.find(t => t.type === 'page' && !t.campaign && t.status === 'published' && t.placement.kind === 'home')?.id || null,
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
  const temporary = input.action === 'campaign'
  const cancel = input.action === 'cancel-campaign'
  if (input.action !== undefined && !temporary && !cancel) throw new ThemeIndexError('درخواست تغییر طرح معتبر نیست', 400)
  if ((temporary || cancel) && (!input.templateId || destination.surface || destination.ownerFrame || destination.frame)) {
    throw new ThemeIndexError('نمایش موقت فقط برای صفحه‌های اصلی است', 400)
  }
  await manager(req)
  await mutateThemeIndex(async (list, tx, revision) => {
    const actor = await manager(req, tx)
    if (!destinationPermissions(destination).every(p => currentAdminHasPermission(actor, p))) throw new ThemeIndexError('دسترسی به این بخش ندارید', 403)
    if (revision !== input.revision) throw new ThemeIndexError('قالب‌ها تغییر کرده‌اند؛ فهرست را تازه کنید')
    const conditional = !!(destination.surface || destination.ownerFrame)
    if (conditional && defaultState(list, destination).conflict) {
      throw new ThemeIndexError('چند پیش‌فرض یا شرط ترکیبی وجود دارد. ابتدا شرط‌ها را در مدیریت قالب‌ها بررسی کنید.')
    }
    const chosen = input.templateId === null ? null : list.find(t => t.id === input.templateId && matchesDestinationType(t, destination))
    if (input.templateId !== null && !chosen) throw new ThemeIndexError('صفحه پیدا نشد', 404)
    if (chosen && cancel) {
      if (!chosen.campaign || !atDestination(chosen, destination)) throw new ThemeIndexError('نمایش موقت پیدا نشد', 404)
      delete chosen.campaign
      chosen.placement = emptyPlacement()
      chosen.status = 'draft'
      chosen.updatedAt = new Date().toISOString()
      await auditAdminStrict({ req, actor, action: 'site.homepage.campaign.cancel', targetType: 'theme-template',
        targetId: chosen.id, metadata: { destination: destination.id, window: chosen.window } }, tx)
      return
    }
    if (chosen) {
      if (chosen.campaign) throw new ThemeIndexError('ابتدا نمایش موقت این طرح را لغو کنید')
      if (temporary && (chosen.placement.kind !== 'none' || !chosen.window?.startsAt || !chosen.window.endsAt
        || Date.parse(chosen.window.endsAt) <= Date.now())) throw new ThemeIndexError('طرح بدون جایگاه با شروع و پایان معتبر انتخاب کنید', 400)
      if (conditional && !isDestinationDefault(chosen, destination)) throw new ThemeIndexError('شرط‌های اختصاصی این طرح را در مدیریت قالب‌ها ویرایش کنید.')
      if (chosen.placement.kind !== 'none' && !atDestination(chosen, destination)) throw new ThemeIndexError('برای حفظ جایگاه قبلی، ابتدا از این قالب نسخهٔ کپی بسازید')
      if ((destination.ownerFrame === 'single-product' || destination.archiveTarget === 'shop') && !await storefrontEnabledFrom(tx)) throw new ThemeIndexError('فروشگاه غیرفعال است')
      const closed = await closedSectionPlugins(tx)
      const available = async (id: string) => !closed.has(id) && await isModuleEnabled(id, tx)
      if (destination.surface === 'celebrity' && closed.has('celebrities')) throw new ThemeIndexError('بخش چهره‌ها در دسترس نیست')
      if ((destination.surface === 'studio-reviews' || isBusinessSurface(destination.surface)) && !await available('reviews')) throw new ThemeIndexError('بخش دیدگاه‌ها در دسترس نیست')
      if (destination.modules.length && !(await Promise.all(destination.modules.map(available))).some(Boolean)) throw new ThemeIndexError('مقصد غیرفعال یا در حال نگهداری است')
      if (chosen.solution && !await available(chosen.solution)) throw new ThemeIndexError('بخش این طرح غیرفعال یا در حال نگهداری است')
      const row = await tx.setting.findUnique({ where: { key: builderKey(chosen.id) } })
      const doc = row && parseBuilderDoc(JSON.parse(row.value))
      if (!doc?.sections.length || ((conditional || temporary) && doc.mode !== 'builder')) throw new ThemeIndexError('طرح خالی یا نامعتبر را نمی‌توان منتشر کرد')
      if (destination.surface === 'dashboard' && !hasDashboardContent(doc)) {
        throw new ThemeIndexError('برای پیشخوان حداقل یک بخش زنده یا بلوک محتوای اصلی لازم است.')
      }
    }
    const previous = list.find(t => !t.campaign && t.status === 'published' && atDestination(t, destination))
    const now = new Date().toISOString()
    if (!temporary && previous && previous !== chosen) {
      if (conditional) previous.status = 'draft'
      else previous.placement = emptyPlacement()
      previous.updatedAt = now
    }
    if (chosen) {
      chosen.status = 'published'
      if (!conditional) chosen.placement = { ...destinationPlacement(destination),
        postCategoryId: chosen.placement.postCategoryId, productCategoryId: chosen.placement.productCategoryId }
      chosen.updatedAt = now
      if (temporary) {
        chosen.campaign = true
        if (placementConflict(list, chosen)) throw new ThemeIndexError('زمان نمایش با یک طرح موقت دیگر تداخل دارد')
        await auditAdminStrict({ req, actor, action: 'site.homepage.campaign', targetType: 'theme-template',
          targetId: chosen.id, metadata: { destination: destination.id, base: previous?.id ?? null, window: chosen.window } }, tx)
        return
      }
    }
    await auditAdminStrict({ req, actor, action: 'site.homepage.select', targetType: 'theme-template', targetId: chosen?.id || 'default', metadata: { destination: destination.id, before: previous?.id || null, after: chosen?.id || null } }, tx)
  })
  return homepageSettings(req)
}
