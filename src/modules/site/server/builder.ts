import { templatePermissions } from '../domain/page-destinations'
import { readThemeIndex } from './theme-index'
import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { RevisionError, recordRevision, type RestoreCommit } from '@/modules/content/server/revisions'
import type { Snapshot } from '@/modules/content/domain/revisions'
import { BUILDER_ITEMS_LIMIT, BUILDER_PAGE_ID, parseBuilderDoc, tabBlocks, type BuilderDoc, type JsonItem } from '@/modules/site/domain/builder'
import { withTabBlocks } from '../domain/builder-tab-blocks'
import { retiredTemplates, tabReferences, tabResolver } from '../domain/builder-embeds'
import { BUNDLED_TEMPLATES, POST_TEMPLATES } from '@/modules/site/domain/builder-templates'
import type { Permission } from '@/modules/identity/rbac'
import { cleanRichText, cleanWidgetHtml, sanitizeWidgetCss } from '@/shared/content/sanitize'

/** Page ids: numeric CMS page ids, `home`, `blog`, `post-<id>`, `product-<id>`. */
export { BUILDER_PAGE_ID }

export const USER_TEMPLATES_KEY = 'page.builder.templates.v1'
const MAX_USER_TEMPLATES = 20
const MAX_TEMPLATE_DOC = 200_000

export type TemplateKind = 'page' | 'post'
export type UserTemplate = { id: string; name: string; nameEn: string; createdAt: string; kind: TemplateKind; doc: BuilderDoc }

export function builderKey(pageId: string) {
  return `page.builder.${pageId}`
}

export function draftKey(pageId: string, editorId?: number) {
  return `page.builder.draft.${pageId}${editorId === undefined ? '' : `.${editorId}`}`
}

/** Admin-authored JavaScript (advanced code) runs for every visitor — it needs a stronger permission. */
export const SCRIPT_PERMISSION: Permission = 'settings.manage'

export function docUsesScripts(doc: BuilderDoc): boolean {
  if (doc.code.advanced && (doc.code.html || doc.code.js || doc.code.css)) return true
  return doc.sections.some((section) => section.columns.some((column) => column.widgets.some((widget) => widget.type === 'html' && widget.props.advanced === '1')))
}

function scriptFingerprint(doc: BuilderDoc | null): string {
  if (!doc) return '[]'
  const parts: string[] = []
  if (doc.code.advanced) parts.push(`page:${doc.code.html}\u0000${doc.code.css}\u0000${doc.code.js}`)
  for (const section of doc.sections) for (const column of section.columns) for (const widget of column.widgets) {
    if (widget.type === 'html' && widget.props.advanced === '1') parts.push(`${widget.props.html}\u0000${widget.props.css}\u0000${widget.props.js}`)
  }
  return JSON.stringify(parts.sort())
}

/**
 * True when the document adds or edits advanced (script-running) code compared to
 * the published version. Editors without the script permission may still save
 * pages that merely keep code a site admin already published.
 */
export async function introducesScripts(pageId: string, doc: BuilderDoc): Promise<boolean> {
  if (!docUsesScripts(doc)) return false
  return scriptFingerprint(doc) !== scriptFingerprint(await getBuilderDoc(pageId))
}

export async function activePagePermissions(pageId: string, tx?: Prisma.TransactionClient) {
  if (!/^tpl-(page|surface|archive)-/.test(pageId)) return []
  const { list } = await readThemeIndex(tx)
  const active = list.find(t => t.id === pageId && t.status === 'published')
  return active ? templatePermissions(active) : []
}

export function permFor(pageId: string): Permission {
  const template = /^tpl-(header|footer|page|post|product|archive|search|notfound|surface)-/.exec(pageId)
  if (template) {
    if (template[1] === 'surface') return 'settings.manage'
    if (template[1] === 'post') return 'cms.posts'
    if (template[1] === 'product') return 'cms.products'
    if (template[1] === 'page') return 'cms.pages'
    return 'settings.manage'
  }
  if (pageId === 'home') return 'settings.manage'
  if (pageId === 'blog') return 'cms.posts'
  if (pageId.startsWith('post-')) return 'cms.posts'
  if (pageId.startsWith('product-')) return 'cms.products'
  return 'cms.pages'
}

function parseMeaningful(raw: string): BuilderDoc | null {
  try {
    const doc = parseBuilderDoc(JSON.parse(raw))
    return doc.sections.length || doc.mode === 'code' || doc.code.html || doc.code.css || doc.code.js ? doc : null
  } catch {
    return null
  }
}

export async function readBuilderState(pageId: string) {
  const row = BUILDER_PAGE_ID.test(pageId) ? await db.setting.findUnique({ where: { key: builderKey(pageId) } }) : null
  return { doc: row ? parseMeaningful(row.value) : null, revision: builderRevision(row?.value) }
}
export async function getBuilderDoc(pageId: string): Promise<BuilderDoc | null> {
  return (await readBuilderState(pageId)).doc
}

/** Old drafts had no author. Keep them recoverable until each editor has chosen a version. */
type Draft = { present: boolean; doc: BuilderDoc | null; baseRevision?: string; legacy?: boolean; version?: string }
export async function getBuilderDraft(pageId: string, editorId?: number): Promise<Draft> {
  const absent = { present: false, doc: null }
  if (!BUILDER_PAGE_ID.test(pageId)) return absent
  const key = draftKey(pageId, editorId)
  const legacy = draftKey(pageId)
  const rows = await db.setting.findMany({ where: { key: { in: [key, legacy] } }, select: { key: true, value: true } })
  const row = rows.find(item => item.key === key) ?? rows[0]
  if (!row || row.value === 'null') return absent
  try {
    const raw = JSON.parse(row.value)
    return { present: true, doc: parseBuilderDoc(raw), baseRevision: raw.baseRevision, legacy: row.key === legacy, version: row.key === legacy ? '' : builderRevision(row.value) }
  } catch { return absent }
}

export async function saveBuilderDraft(pageId: string, doc: BuilderDoc, editorId?: number, baseRevision?: string, expected?: string): Promise<string | null> {
  await assertTabTemplates(doc)
  const key = draftKey(pageId, editorId)
  const value = JSON.stringify({ ...doc, baseRevision })
  if (expected !== undefined) {
    const row = await db.setting.findUnique({ where: { key }, select: { value: true } })
    if (expected !== (row && row.value !== 'null' ? builderRevision(row.value) : '')) return null
    const result = row
      ? await db.setting.updateMany({ where: { key, value: row.value }, data: { value } })
      : await db.setting.createMany({ data: [{ key, value }], skipDuplicates: true })
    if (!result.count) return null
  } else await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  return builderRevision(value)
}

export async function clearBuilderDraft(pageId: string, expected?: BuilderDoc, editorId?: number, client: Prisma.TransactionClient = db, version?: string): Promise<boolean> {
  const key = draftKey(pageId, editorId)
  const current = await client.setting.findUnique({ where: { key }, select: { value: true } })
  if (version !== undefined && version !== (current && current.value !== 'null' ? builderRevision(current.value) : '')) return false
  if (expected && version === undefined && current && current.value !== 'null') {
    const stored = JSON.parse(current.value)
    delete stored.baseRevision
    if (JSON.stringify(stored) !== JSON.stringify(expected)) return false
  }
  const legacy = editorId !== undefined && await client.setting.findUnique({ where: { key: draftKey(pageId) }, select: { key: true } })
  if (legacy) {
    // A personal dismissal must neither erase a shared legacy design nor resurrect it on the next visit.
    const dismissed = current
      ? await client.setting.updateMany({ where: { key, value: current.value }, data: { value: 'null' } })
      : await client.setting.createMany({ data: [{ key, value: 'null' }], skipDuplicates: true })
    return !!dismissed.count
  }
  return !current || !!(await client.setting.deleteMany({ where: { key, value: current.value } })).count
}

export function allBuilderDrafts(pageId: string) {
  return [{ key: draftKey(pageId) }, { key: { startsWith: draftKey(pageId) + '.' } }]
}

export const builderRevision = (value: string | null | undefined) => createHash('sha256').update(value || '').digest('hex')
export async function currentBuilderRevision(pageId: string) {
  return builderRevision((await db.setting.findUnique({ where: { key: builderKey(pageId) } }))?.value)
}

// ------------------------------------------------------------------ history

type Actor = { id: number; email: string } | null
/** The history of one builder document: shared revision rows keyed by this type and the single id 1. */
export const builderHistoryType = (pageId: string) => `builder:${pageId}`
export const pageIdOfHistoryType = (type: string) => { const match = /^builder:([a-zA-Z0-9-]{1,40})$/.exec(type); return match ? match[1] : null }

/** A version: the whole document (kept untruncated) and a few facts a reader compares at a glance. */
export function builderSnapshot(doc: BuilderDoc | null): Snapshot | null {
  if (!doc) return null
  const widgets = doc.sections.reduce((sum, section) => sum + section.columns.reduce((count, column) => count + column.widgets.length, 0), 0)
  return { configurationDocument: JSON.stringify(doc), mode: doc.mode, sections: doc.sections.length, widgets, advancedCode: docUsesScripts(doc) }
}

/** Bare component IDs in saved designs cannot establish which package authored them. */
export async function referencedBuilderComponentIds(reader: Pick<Prisma.TransactionClient, 'setting' | 'contentRevision'>, ids: ReadonlySet<string>) {
  const found = new Set<string>()
  if (!ids.size) return found
  const contains = [...ids].map(id => ({ contains: id }))
  const [settings, revisions] = await Promise.all([
    reader.setting.findMany({
      where: { key: { startsWith: builderKey('') }, OR: contains.map(value => ({ value })) },
      select: { key: true, value: true },
    }),
    reader.contentRevision.findMany({
      where: { entityType: { startsWith: builderHistoryType('') }, OR: contains.map(snapshot => ({ snapshot })) },
      select: { snapshot: true },
    }),
  ])
  const collect = (source: unknown) => {
    const doc = parseBuilderDoc(source)
    for (const section of doc.sections) for (const column of section.columns) for (const widget of column.widgets) {
      if (widget.type === 'component' && ids.has(widget.props.componentId)) found.add(widget.props.componentId)
    }
  }
  for (const { key, value } of settings) {
    if (key === USER_TEMPLATES_KEY) {
      const templates: unknown = JSON.parse(value)
      if (!Array.isArray(templates)) throw new Error('Invalid stored builder templates')
      for (const entry of templates) if (entry?.doc) collect(entry.doc)
      continue
    }
    const prefix = key.startsWith(draftKey('')) ? draftKey('') : builderKey('')
    const id = key.slice(prefix.length)
    if (BUILDER_PAGE_ID.test(id) || (prefix === draftKey('') && /^[a-zA-Z0-9-]{1,40}\.\d+$/.test(id))) collect(JSON.parse(value))
  }
  for (const { snapshot } of revisions) {
    const stored: Snapshot = JSON.parse(snapshot)
    if (typeof stored.configurationDocument === 'string') collect(JSON.parse(stored.configurationDocument))
  }
  return found
}

/** Saves the live document and keeps it as the next version in the same transaction (a save that changes nothing adds none). */
export async function saveBuilderDoc(pageId: string, doc: BuilderDoc, actor: Actor = null, client?: Prisma.TransactionClient, expectedRevision?: string, commit?: (tx: Prisma.TransactionClient) => Promise<void>): Promise<string> {
  const key = builderKey(pageId)
  const value = JSON.stringify(doc)
  const work = async (tx: Prisma.TransactionClient) => {
    await assertTabTemplates(doc, tx)
    const previous = await tx.setting.findUnique({ where: { key }, select: { value: true } })
    if (expectedRevision !== undefined && expectedRevision !== builderRevision(previous?.value)) throw new RevisionError('این طرح هم‌زمان تغییر کرده است؛ کار شما حفظ شده، نسخهٔ تازه را بررسی کنید', 409)
    if (previous) {
      const claimed = await tx.setting.updateMany({ where: { key, value: previous.value }, data: { value } })
      if (!claimed.count) throw new RevisionError('طرح هم‌زمان تغییر کرد', 409)
    } else {
      try { await tx.setting.create({ data: { key, value } }) } catch (error) { if ((error as { code?: string }).code === 'P2002') throw new RevisionError('طرح هم‌زمان ایجاد شد', 409); throw error }
    }
    await recordRevision({ entityType: builderHistoryType(pageId), entityId: 1, before: previous ? builderSnapshot(parseMeaningful(previous.value)) : null, after: builderSnapshot(doc)!, actor, client: tx, strict: true })
    await commit?.(tx)
    return builderRevision(value)
  }
  if (client) return work(client)
  // Keep the permission check, draft cleanup and strict audit inside the
  // same bounded transaction, including during a slow editor save.
  return db.$transaction(work, { timeout: 10_000 })
}

export function builderVersionDoc(snapshot: Snapshot): BuilderDoc {
  try {
    const raw = JSON.parse(String(snapshot.configurationDocument))
    if (!Array.isArray(raw?.sections)) throw new Error('Invalid builder snapshot')
    return sanitizeBuilderDoc(parseBuilderDoc(raw))
  } catch {
    throw new RevisionError('این نسخه قابل خواندن نیست', 422)
  }
}

/**
 * Who may read and put back a builder document's versions: whoever may edit it. Putting back a version that
 * adds advanced (script-running) code also needs the script permission, as saving it would.
 */
export function builderHistoryOwner(pageId: string, expectedRevision?: string) {
  return {
    perms: [permFor(pageId)] as readonly string[],
    module: 'page-builder',
    current: async (id: number) => (id === 1 ? builderSnapshot(await getBuilderDoc(pageId)) ?? {} : null),
    extraPerms: async (snapshot: Snapshot, tx?: Prisma.TransactionClient, before?: Record<string, unknown>): Promise<string[]> => {
      const doc = builderVersionDoc(snapshot)
      const previous = before?.configurationDocument ? parseMeaningful(String(before.configurationDocument)) : null
      const scripts = tx ? docUsesScripts(doc) && scriptFingerprint(doc) !== scriptFingerprint(previous) : await introducesScripts(pageId, doc)
      return [...await activePagePermissions(pageId, tx), ...(scripts ? [SCRIPT_PERMISSION] : [])]
    },
    restore: async (id: number, snapshot: Snapshot, commit: RestoreCommit) => {
      if (id !== 1) throw new RevisionError('این طرح پیدا نشد', 404)
      const doc = builderVersionDoc(snapshot)
      const key = builderKey(pageId)
      return db.$transaction(async (tx) => {
        await assertTabTemplates(doc, tx)
        const previous = await tx.setting.findUnique({ where: { key }, select: { value: true } })
        if (expectedRevision !== undefined && expectedRevision !== builderRevision(previous?.value))
          throw new RevisionError('طرح ذخیره‌شده تغییر کرده است. نسخهٔ تازه را دوباره مقایسه کنید.', 409)
        const before = builderSnapshot(previous ? parseMeaningful(previous.value) : null) ?? {}
        await tx.setting.upsert({ where: { key }, create: { key, value: JSON.stringify(doc) }, update: { value: JSON.stringify(doc) } })
        // Legacy drafts lack a base revision. Personal drafts retain their base for explicit recovery.
        await tx.setting.deleteMany({ where: { key: draftKey(pageId) } })
        const after = builderSnapshot(doc)!
        await commit(tx, before, after)
        return { before, after }
      }, { isolationLevel: 'Serializable' })
    },
  }
}

function cleanPanelBlocks(items: string) {
  const rows: JsonItem[] = JSON.parse(items)
  const cleaned = JSON.stringify(rows.map(row => {
    const blocks = tabBlocks(row)
    for (const { widget } of blocks) {
      if (widget.type !== 'text') continue
      widget.props.html = cleanRichText(widget.props.html)
      widget.props.htmlEn = cleanRichText(widget.props.htmlEn)
    }
    return withTabBlocks(row, blocks)
  }))
  if (cleaned.length > BUILDER_ITEMS_LIMIT) throw new Error('Items list too large')
  return cleaned
}

/** Render-time safety net: rich text / custom code are cleaned before persistence. */
export function sanitizeBuilderDoc(doc: BuilderDoc): BuilderDoc {
  return {
    ...doc,
    sections: doc.sections.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        widgets: column.widgets.map((widget) => {
          const props = { ...widget.props }
          if (widget.type === 'tabs' && props.items?.includes('tabBlock0p0')) props.items = cleanPanelBlocks(props.items)
          if (widget.type === 'text') {
            props.html = cleanRichText(props.html)
            props.htmlEn = cleanRichText(props.htmlEn)
          }
          if (widget.type === 'html') {
            if (widget.props.advanced === '1') {
              props.html = String(props.html || '').slice(0, 60000)
              props.css = String(props.css || '').slice(0, 40000)
              props.js = String(props.js || '').slice(0, 30000)
            } else {
              props.html = cleanWidgetHtml(props.html)
              props.css = sanitizeWidgetCss(props.css)
              props.js = ''
            }
          }
          if (widget.type === 'template' || widget.type === 'panel' || widget.type === 'content-switch') {
            if (widget.type === 'content-switch') props.otherId = props.otherId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
            props.templateId = props.templateId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
          }
          return { ...widget, props }
        }),
      })),
    })),
  }
}

async function assertTabTemplates(doc: BuilderDoc, tx?: Prisma.TransactionClient) {
  const ids = tabReferences(doc)
  const panels = tabReferences(doc, 'nav')
  if (!ids.length && !panels.length) return
  const saved = await readTemplatesRow(tx)
  const templates = new Map([...BUNDLED_TEMPLATES, ...saved].map(entry => [entry.id, entry.doc]))
  const retired = retiredTemplates(saved)
  const resolveTab = tabResolver(templates, retired)
  const resolvePanel = panels.length ? tabResolver(templates, retired, doc) : resolveTab
  if (panels.some(id => templates.has(id) && !resolvePanel(id, 0, true))) {
    throw new RevisionError('قالب منو باید محتوایی، بدون منوی تودرتو و در محدودهٔ مجاز حجم طرح باشد.', 422)
  }
  // A deleted target can keep its authored fallback. Never allow a known unsafe target.
  if (ids.some(id => templates.has(id) && !resolveTab(id, 0))) {
    throw new RevisionError('قالب انتخاب‌شده برای نمایش داخل تب مناسب نیست. یک قالب محتوایی دیگر انتخاب کنید.', 422)
  }
}

async function readTemplatesRow(tx?: Prisma.TransactionClient): Promise<UserTemplate[]> {
  const row = await (tx ?? db).setting.findUnique({ where: { key: USER_TEMPLATES_KEY } })
  return row ? decodeTemplates(row.value) : []
}

function decodeTemplates(value: string): UserTemplate[] {
  try {
    const parsed = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((entry): UserTemplate[] => {
      if (!entry || typeof entry !== 'object') return []
      try {
        const doc = sanitizeBuilderDoc(parseBuilderDoc(entry.doc))
        const id = String(entry.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
        const name = String(entry.name || '').slice(0, 80)
        if (!id || !name) return []
        return [{
          id,
          name,
          nameEn: String(entry.nameEn || '').slice(0, 80),
          createdAt: String(entry.createdAt || ''),
          kind: entry.kind === 'post' ? 'post' : 'page',
          doc,
        }]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

export async function listUserTemplates(tx?: Prisma.TransactionClient): Promise<UserTemplate[]> {
  return readTemplatesRow(tx)
}

// Preserve unrelated entries, including legacy metadata.
// Competing editors must never overwrite a newer snapshot of the library.
async function templateSnapshot() {
  const key = USER_TEMPLATES_KEY
  const row = await db.setting.findUnique({ where: { key } })
  let raw: unknown
  try { raw = row ? JSON.parse(row.value) : [] } catch { throw new Error('Invalid template library') }
  const list = row ? decodeTemplates(row.value) : []
  if (!Array.isArray(raw) || raw.length !== list.length) throw new Error('Invalid template library')
  const write = async (entries: unknown[]) => {
    const value = JSON.stringify(entries)
    const result = row
      ? await db.setting.updateMany({ where: { key, value: row.value }, data: { value } })
      : await db.setting.createMany({ data: [{ key, value }], skipDuplicates: true })
    if (result.count !== 1) throw new Error('Template library changed. Please retry.')
  }
  return { raw, list, write }
}

export async function addUserTemplate(input: { name: string; nameEn?: string; doc: BuilderDoc; kind?: TemplateKind }): Promise<{ saved: boolean; count: number }> {
  const doc = sanitizeBuilderDoc(input.doc)
  await assertTabTemplates(doc)
  if (JSON.stringify(doc).length > MAX_TEMPLATE_DOC) throw new Error('Template too large')
  const { raw, list, write } = await templateSnapshot()
  if (list.length >= MAX_USER_TEMPLATES) throw new Error('Template limit reached')
  const template: UserTemplate = {
    id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(input.name || '').trim().slice(0, 80) || 'قالب بدون نام',
    nameEn: String(input.nameEn || '').trim().slice(0, 80),
    createdAt: new Date().toISOString(),
    kind: input.kind === 'post' ? 'post' : 'page',
    doc,
  }
  await write([...raw, template])
  return { saved: true, count: list.length + 1 }
}

export async function removeUserTemplate(id: string): Promise<{ removed: boolean }> {
  const clean = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
  const { raw, list, write } = await templateSnapshot()
  const next = raw.filter((_, index) => list[index].id !== clean)
  if (next.length === list.length) return { removed: false }
  await write(next)
  return { removed: true }
}

const TEMPLATE_ID = /^[a-zA-Z0-9_-]{1,64}$/

/** Per-post / per-product layout assignment (WordPress-style template choice). `''` = automatic. */
export async function getEntityTemplateId(entity: 'post' | 'product', id: number): Promise<string> {
  if (!Number.isSafeInteger(id) || id <= 0) return ''
  const row = await db.setting.findUnique({ where: { key: `${entity}.template.${id}` } }).catch(() => null)
  if (!row) return ''
  return TEMPLATE_ID.test(row.value) ? row.value : ''
}

export async function setEntityTemplateId(entity: 'post' | 'product', id: number, templateId: string): Promise<void> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid id')
  const clean = String(templateId || '')
  if (clean && !TEMPLATE_ID.test(clean)) throw new Error('Invalid template')
  const key = `${entity}.template.${id}`
  if (!clean) {
    await db.setting.delete({ where: { key } }).catch(() => undefined)
    return
  }
  await db.setting.upsert({ where: { key }, create: { key, value: clean }, update: { value: clean } })
}

export async function getPostTemplateId(postId: number): Promise<string> {
  return getEntityTemplateId('post', postId)
}

export async function setPostTemplateId(postId: number, templateId: string): Promise<void> {
  if (!Number.isSafeInteger(postId) || postId <= 0) throw new Error('Invalid post')
  const clean = String(templateId || '')
  if (clean && !TEMPLATE_ID.test(clean)) throw new Error('Invalid template')
  const key = `post.template.${postId}`
  if (!clean) {
    await db.setting.delete({ where: { key } }).catch(() => undefined)
    return
  }
  await db.setting.upsert({ where: { key }, create: { key, value: clean }, update: { value: clean } })
}

export type PostTemplateOption = { id: string; fa: string; en: string; builtin: boolean }

export async function listPostTemplateOptions(): Promise<{ builtin: PostTemplateOption[]; mine: PostTemplateOption[] }> {
  const user = await readTemplatesRow()
  return {
    builtin: POST_TEMPLATES.map((template) => ({ id: template.id, fa: template.fa, en: template.en, builtin: true })),
    mine: user.filter((entry) => entry.kind === 'post').map((entry) => ({ id: entry.id, fa: entry.name, en: entry.nameEn || entry.name, builtin: false })),
  }
}

export async function resolvePostTemplateDoc(templateId: string): Promise<BuilderDoc | null> {
  if (!TEMPLATE_ID.test(templateId)) return null
  const builtin = POST_TEMPLATES.find((template) => template.id === templateId)
  if (builtin) return builtin.doc
  const list = await readTemplatesRow()
  return list.find((entry) => entry.id === templateId && entry.kind === 'post')?.doc || null
}
