import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requireAdmin, requirePerm, currentAdminHasPermission } from '@/modules/identity/server/access'
import { randomBytes } from 'node:crypto'
import { mutationOrigin } from '@/platform/http/origin-policy'
import { moduleGuard } from '@/extensions/server/modules'
import { readStyle, styleName, readLinkedStyles, styleOverrides, STYLE_LIMIT, type LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { LINKED_STYLE_ID } from '@/modules/site/domain/builder-style'
import { listRevisions, recordRevision, revisionSnapshot, RevisionError } from '@/modules/content/server/revisions'
import { auditAdminStrict } from '@/platform/audit/server'
import { updateJsonSetting } from '@/modules/settings/server'
import { KIT_KEY, validateKit } from '@/modules/site/domain/builder-kit'
import { kitAppearance } from '@/modules/site/domain/builder-kit-transfer'
import { exportStyleFile, parseStyleFile, styleFileProblem, styleListVersion, STYLE_FILE_MAX_BYTES, type StyleFile } from '@/modules/site/domain/builder-style-file'
import { getBuilderKit } from '@/modules/site/server/builder-kit'
import { BUILDER_PAGE_ID } from '@/modules/site/domain/builder'
import { styleUsage } from '@/modules/site/server/builder-style-usage'
import { styleReviewVersion } from '@/modules/site/domain/builder-style-history'
import { patchQuery, queryHistory } from './kit-queries'

const historyType = (id: string) => 'builder-style:' + id
const publicStyle = ({ ownValues: _ownValues, ...style }: LinkedStyle) => style
const publicKit = (kit: ReturnType<typeof validateKit>) => ({ ...kit, styles: kit.styles?.map(publicStyle) })
const snapshot = (style: LinkedStyle) => ({
  name: style.name, version: style.version, archived: !!style.archived, parentId: style.parentId,
  appearance: JSON.stringify(style.ownValues ?? style.values),
})

async function previousStyle(id: string, revision: number) {
  if (!Number.isSafeInteger(revision) || revision < 1 || revision > 2147483647) return
  try {
    const saved = await revisionSnapshot(historyType(id), 1, revision)
    if (typeof saved.appearance !== 'string') return
    return readStyle({ id, name: saved.name, version: saved.version, values: JSON.parse(saved.appearance), parentId: saved.parentId, archived: saved.archived })
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof RevisionError) return
    throw error
  }
}

// Anyone who builds pages reads the kit (the editor shows its colours); changing it changes every built page,
// so it takes the site settings permission.
export async function GET(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const admin = await requireAdmin(req)
  if (!['cms.pages', 'cms.posts', 'cms.products', 'settings.manage'].some(p => currentAdminHasPermission(admin, p))) return err('forbidden', 403)
  const canManage = currentAdminHasPermission(admin, 'settings.manage')
  const id = req.nextUrl.searchParams.get('styleHistory')
  const queryId = req.nextUrl.searchParams.get('queryHistory')
  const fileId = req.nextUrl.searchParams.get('styleFile')
  const usageId = req.nextUrl.searchParams.get('styleUsage')
  if ((id !== null || queryId !== null || fileId !== null || usageId !== null) && !canManage) return err('forbidden', 403)
  const kit = await getBuilderKit(true)
  if (usageId !== null) {
    const params = req.nextUrl.searchParams
    const after = params.get('after')
    if (params.getAll('styleUsage').length !== 1 || params.getAll('after').length > 1
      || [...params.keys()].some(key => key !== 'after' && key !== 'styleUsage')
      || (after !== null && !BUILDER_PAGE_ID.test(after))) return err('Invalid usage request')
    const usage = await styleUsage(admin, kit.styles ?? [], usageId, after)
    if (!usage) return err('Style not found', 404)
    const response = ok({ usage })
    response.headers.set('cache-control', 'private, no-store')
    return response
  }
  if (fileId !== null) {
    if (id !== null || queryId !== null || req.nextUrl.searchParams.getAll('styleFile').length !== 1) return err('Choose one style')
    const file = exportStyleFile(kit.styles ?? [], fileId)
    if (!file) return err('Unavailable style chain', 404)
    const response = ok({ file })
    response.headers.set('cache-control', 'private, no-store')
    return response
  }
  if (queryId !== null) {
    if (id !== null) return err('Choose one history')
    const query = kit.queries?.find(item => item.id === queryId)
    return query ? queryHistory(query, req.nextUrl.searchParams.get('revision')) : err('Unknown query', 404)
  }
  if (id === null) return ok({ kit: publicKit(kit), canManage })
  if (!kit.styles?.some(style => style.id === id)) return err('Unknown style', 404)
  const revision = req.nextUrl.searchParams.get('revision')
  if (revision !== null) {
    const style = await previousStyle(id, Number(revision))
    return style ? ok({ style: publicStyle(style) }) : err('Unknown revision', 404)
  }
  const history = await listRevisions(historyType(id), 1)
  return ok({ history: history.map(({ version, at, source }) => ({ version, at, source })) })
}

async function writeGuard(req: NextRequest) {
  const origin = mutationOrigin({ origin: req.headers.get('origin'), secFetchSite: req.headers.get('sec-fetch-site'), referer: req.headers.get('referer'), hasCookies: !!req.headers.get('cookie'), hosts: [req.nextUrl.host, new URL(process.env.NEXTAUTH_URL || req.url).host] })
  if (origin !== 'allow') return err('درخواست باید از همین سایت ارسال شود', 403)
  return moduleGuard('page-builder')
}

class AppearanceConflict extends Error {}
class AppearanceDenied extends Error {}

export async function PUT(req: NextRequest) {
  const denied = await writeGuard(req)
  if (denied) return denied
  const admin = await requirePerm(req, 'settings.manage')
  if (!admin) return err('forbidden', 403)
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || JSON.stringify(body).length > 8000) return err('Invalid kit')
  if (!body.kit || typeof body.kit !== 'object' || Array.isArray(body.kit)) return err('Invalid kit')
  const expected = body.expectedAppearance
  if (typeof expected !== 'string' || !expected) return err('Reload the kit before saving', 409)
  const kit = kitAppearance(body.kit)
  if (Object.hasOwn(body.kit, 'intervals') && !kit.intervals) return err('Invalid viewport intervals')
  if (Object.hasOwn(body.kit, 'styleBreakpoints') && !kit.styleBreakpoints) return err('Invalid style breakpoints')
  try {
    const stored = await updateJsonSetting(KIT_KEY, async (value, tx) => {
      if (!await requirePerm(req, 'settings.manage', tx)) throw new AppearanceDenied()
      // Retry against the current palette, without treating style or query edits
      // as conflicts. Older tabs must reload before writing the new appearance.
      if (expected !== JSON.stringify(kitAppearance(value))) throw new AppearanceConflict()
      Object.assign(value, kit)
      if (!kit.styleBreakpoints) delete value.styleBreakpoints
      if (!kit.intervals) delete value.intervals
      await auditAdminStrict({ req, actor: admin, action: 'page.builder.kit.update', targetType: 'Setting', targetId: KIT_KEY,
        metadata: { colors: kit.colors.filter(color => color.hex).length, buttons: kit.buttons, radius: kit.radius,
          styleBreakpoints: kit.styleBreakpoints ?? null, intervalCount: kit.intervals?.length ?? 0 } }, tx)
      return validateKit(value)
    })
    return ok({ kit: publicKit(stored) })
  } catch (error) {
    if (error instanceof AppearanceDenied) return err('forbidden', 403)
    if (error instanceof AppearanceConflict) return err('Review the latest kit before saving', 409)
    throw error
  }
}

class StyleConflict extends Error {}

async function importStyle(req: NextRequest, admin: NonNullable<Awaited<ReturnType<typeof requirePerm>>>, file: StyleFile, expected: unknown) {
  try {
    const result = await updateJsonSetting(KIT_KEY, async (value, tx) => {
      if (!await requirePerm(req, 'settings.manage', tx)) throw new AppearanceDenied()
      const styles = readLinkedStyles(value.styles)
      if ((value.styles !== undefined && (!Array.isArray(value.styles) || value.styles.length !== styles.length))
        || expected !== styleListVersion(styles) || styleFileProblem(file, styles)) throw new StyleConflict()
      const additions: LinkedStyle[] = []
      for (const { name, values } of file.chain) {
        const parentId = additions.at(-1)?.id
        additions.push({ id: 'ls_' + randomBytes(12).toString('hex'), name, version: 1,
          ownValues: values, values, ...(parentId && { parentId }) })
      }
      const imported = readLinkedStyles(additions)
      if (imported.length !== additions.length || imported.some(item => styles.some(existing => existing.id === item.id))) throw new StyleConflict()
      // Preserve the original rows exactly. No existing link is rebound.
      value.styles = [...(Array.isArray(value.styles) ? value.styles : []), ...imported]
      for (const style of imported) {
        await recordRevision({ entityType: historyType(style.id), entityId: 1, before: null, after: snapshot(style),
          actor: admin, source: 'edit', client: tx, strict: true })
      }
      await auditAdminStrict({ req, actor: admin, action: 'page.builder.kit.style.import', targetType: 'Setting', targetId: KIT_KEY,
        metadata: { ids: imported.map(style => style.id) } }, tx)
      return { kit: validateKit(value), style: imported[imported.length - 1] }
    })
    return ok({ kit: publicKit(result.kit), style: publicStyle(result.style) })
  } catch (error) {
    if (error instanceof AppearanceDenied) return err('forbidden', 403)
    if (error instanceof StyleConflict) return err('Review the updated style library', 409)
    throw error
  }
}

/** A single style is edited at a time. Archived IDs stay resolvable by previously linked documents. */
export async function PATCH(req: NextRequest) {
  const denied = await writeGuard(req)
  if (denied) return denied
  const admin = await requirePerm(req, 'settings.manage')
  if (!admin) return err('forbidden', 403)
  const raw = await req.text()
  if (raw.length > STYLE_FILE_MAX_BYTES + 4096) return err('Invalid style', 413)
  let body
  try { body = JSON.parse(raw) } catch { return err('Invalid style') }
  if (body?.action === 'import-style') {
    if (Buffer.byteLength(raw) > STYLE_FILE_MAX_BYTES + 4096) return err('Invalid style file', 413)
    if (Object.keys(body).length !== 3 || typeof body.expectedStyles !== 'string' || !body.file) return err('Invalid style file')
    let file
    try { file = parseStyleFile(JSON.stringify(body.file)) } catch { return err('Invalid style file') }
    return file ? importStyle(req, admin, file, body.expectedStyles) : err('Invalid style file')
  }
  if (raw.length > 4096) return err('Invalid style', 413)
  if (body?.kind === 'query') return patchQuery(req, admin, body)
  if (!body || !['create', 'update', 'rename', 'archive', 'restore', 'revert'].includes(body.action)) return err('Invalid style')
  const creating = body.action === 'create'
  const id = creating ? 'ls_' + randomBytes(12).toString('hex') : body.id
  const label = styleName(body.name)
  if (body.action === 'rename' && !label) return err('Invalid style name')
  const input = readStyle({ id, name: body.name, values: body.values, parentId: body.parentId, version: 1 })
  if ((creating || body.action === 'update') && !input) return err('Invalid style')
  const reverting = body.action === 'revert'
  if (reverting && (typeof id !== 'string' || !id.startsWith('ls_') || !LINKED_STYLE_ID.test(id))) return err('Invalid style')
  const previous = reverting ? await previousStyle(id, body.revision) : undefined
  if (reverting && !previous) return err('Unknown revision', 404)
  try {
    const result = await updateJsonSetting(KIT_KEY, async (value, tx) => {
      if (!await requirePerm(req, 'settings.manage', tx)) throw new StyleConflict()
      const styles = readLinkedStyles(value.styles)
      if (value.styles !== undefined && (!Array.isArray(value.styles) || value.styles.length !== styles.length)) throw new StyleConflict()
      const current = styles.find(style => style.id === id)
      const before = current ? snapshot(current) : null
      if (creating) {
        if (current || styles.length >= STYLE_LIMIT || !input) throw new StyleConflict()
        const parent = input.parentId ? styles.find(style => style.id === input.parentId) : undefined
        if (input.parentId && !parent) throw new StyleConflict()
        input.ownValues = styleOverrides(input.values, parent)
        styles.push(input)
      } else {
        if (!current || current.version !== body.version || !!current.archived !== (body.action === 'restore')) throw new StyleConflict()
        // Restoring an appearance never rewinds the name, archive flag or concurrency token.
        if (previous) {
          // Older clients supplied only the style version. The comparison UI
          // also binds the reviewed ancestor versions and site appearance.
          if (body.expectedReview !== undefined && body.expectedReview !== styleReviewVersion(validateKit(value), id)) throw new StyleConflict()
          current.ownValues = previous.ownValues ?? previous.values
        } else if (body.action === 'update' && input) {
          const parent = input.parentId ? styles.find(style => style.id === input.parentId) : undefined
          if (input.parentId && !parent) throw new StyleConflict()
          current.parentId = input.parentId
          current.ownValues = styleOverrides(input.values, parent)
        } else if (body.action === 'rename') current.name = label
        else if (body.action === 'archive') current.archived = true
        else delete current.archived
        current.version++
      }
      const normalizedStyles = readLinkedStyles(styles)
      if (normalizedStyles.length !== styles.length) throw new StyleConflict()
      value.styles = normalizedStyles
      const style = normalizedStyles.find(item => item.id === id) ?? input!
      await recordRevision({ entityType: historyType(style.id), entityId: 1, before, after: snapshot(style),
        actor: admin, source: reverting ? 'restore' : 'edit', client: tx, strict: true })
      await auditAdminStrict({ req, actor: admin, action: 'page.builder.kit.style.' + body.action, targetType: 'Setting', targetId: KIT_KEY,
        metadata: { id: style.id, version: style.version, ...(reverting && { revision: body.revision }) } }, tx)
      return { kit: validateKit(value), style }
    })
    return ok({ kit: publicKit(result.kit), style: publicStyle(result.style) })
  } catch (error) {
    if (error instanceof StyleConflict) return err('فهرست استایل‌ها تغییر کرده یا ظرفیت آن تکمیل شده است.', 409)
    throw error
  }
}
