import { retiredTemplates, tabResolver, type TabResolver } from '@/modules/site/domain/builder-embeds'
import type { NextRequest } from 'next/server'
import { moduleGuard } from '@/extensions/server/modules'
import { err } from '@/platform/http/response'
import { mutationOrigin } from '@/platform/http/origin-policy'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { MAX_DESIGN_BYTES } from '@/modules/site/domain/builder-design-file'
import { exportDesign, inspectDesign } from './design-file'
import { designImages, validImageReference } from './design-images'
import { canvasImageUrl } from '@/modules/site/domain/builder-canvas-image'
import { libraryActor, selectedLibraryImages } from '@/modules/media/server/library'
import { LibraryError } from '@/modules/media/domain/library'
import { requirePerm } from '@/modules/identity/server/access'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { linkedTemplates } from '@/modules/site/domain/builder-content'
import { isLoopTemplate, loopCardIds } from '@/modules/site/domain/builder-loop'
import { BUNDLED_TEMPLATES } from '@/modules/site/domain/builder-templates'
import { portableWidget, readReference, readSelection, transferFragment } from '@/modules/site/domain/builder-transfer'
import {
  activePagePermissions, BUILDER_PAGE_ID, builderRevision, docUsesScripts, getBuilderDraft,
  listUserTemplates, permFor, readBuilderState, sanitizeBuilderDoc,
} from '@/modules/site/server/builder'

const respond = (value: unknown) => Response.json(value, { headers: { 'cache-control': 'private, no-store' } })

async function editor(req: NextRequest, pageId: string) {
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return null
  for (const permission of await activePagePermissions(pageId)) {
    if (!await requirePerm(req, permission)) return null
  }
  return admin
}

// Resolve the same embedded designs as BuilderRenderer. Never transfer their contents inline.
async function safeLinks(doc: BuilderDoc, target: string) {
  const pending = [doc]
  const seen = new Set<string>()
  let templates: Map<string, BuilderDoc> | undefined
  let resolveTab: TabResolver | undefined
  for (const design of pending) {
    if (design.mode !== 'builder' || docUsesScripts(design)) return false
    for (const section of design.sections) for (const column of section.columns) for (const widget of column.widgets) {
      if (!portableWidget(widget, target)) return false
      const cards = loopCardIds(widget)
      const links = cards.length ? cards : linkedTemplates(widget)
      for (const id of links) {
        if (!templates) {
          const saved = await listUserTemplates()
          templates = new Map([...BUNDLED_TEMPLATES, ...saved].map(item => [item.id, item.doc]))
          resolveTab = tabResolver(templates, retiredTemplates(saved))
        }
        if ((widget.type === 'tabs' || widget.type === 'nav') && !resolveTab?.(id, 0, widget.type === 'nav')) return false
        // A template already seen as a normal embed may still be unsafe inside a link.
        const child = templates.get(id)
        if (!child || (cards.length && !isLoopTemplate(child, widget.type === 'media'))) return false
        if (seen.has(id)) continue
        seen.add(id)
        pending.push(child)
      }
    }
  }
  return true
}

/** Clipboard references stay account-bound. Explicit file exports are independent
 * snapshots. All operations are read-only and require current editor permissions. */
export async function POST(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const origin = mutationOrigin({
    origin: req.headers.get('origin'), secFetchSite: req.headers.get('sec-fetch-site'),
    referer: req.headers.get('referer'), hasCookies: !!req.headers.get('cookie'),
    hosts: [req.nextUrl.host, new URL(process.env.NEXTAUTH_URL || req.url).host],
  })
  if (origin !== 'allow') return err('forbidden', 403)
  // The JSON payload contains a second JSON string with escaped quotes and backslashes.
  let body: Record<string, unknown>
  try {
    body = await readJsonObject(req, 2 * MAX_DESIGN_BYTES + 1024)
  } catch (error) {
    return err('invalid', error instanceof JsonBodyError ? error.status : 400)
  }
  const copy = body?.action === 'copy' || body?.action === 'export'
  const reference = readReference(body?.reference)
  const pageId = body?.pageId
  if (typeof pageId !== 'string' || !BUILDER_PAGE_ID.test(pageId)) return err('invalid', 400)
  if (body.action === 'canvas-image') {
    if (!await editor(req, pageId)) return err('forbidden', 403)
    const { assetId, revision } = body
    if (typeof assetId !== 'string' || !validImageReference(assetId, revision) || Object.keys(body).length !== 4) return err('invalid', 422)
    try {
      const images = await selectedLibraryImages(await libraryActor(req), [assetId])
      const image = images.get(assetId)
      if (!image || image.revision !== revision) return err('changed-images', 409)
      const url = canvasImageUrl(image.url)
      return url ? respond({ url }) : err('incompatible-images', 422)
    } catch (error) {
      if (error instanceof LibraryError) return err('forbidden', 403)
      throw error
    }
  }
  if (body.action === 'import') {
    if (!await editor(req, pageId)) return err('forbidden', 403)
    const design = await inspectDesign(body.file, body.styleMappings, body.queryMappings)
    if (design && 'unavailableQueries' in design) return err('unavailable-queries', 422)
    if (design && 'changedQueries' in design) return err('changed-queries', 409)
    if (design && 'changedStyles' in design) return err('changed-styles', 409)
    if (design && 'incompatible' in design) return err('incompatible-components', 422, { packages: design.incompatible })
    if (!design) return err('invalid', 422)
    try {
      const result = await designImages(design, body.imageMappings, async ids =>
        selectedLibraryImages(await libraryActor(req), ids), body.imageSchema)
      if (!result) return err('invalid', 422)
      if ('changedImageFields' in result) return err('changed-image-fields', 409)
      if ('changedImages' in result) return err('changed-images', 409)
      if ('incompatibleImages' in result) return err('incompatible-images', 422)
      return respond(result)
    } catch (error) {
      if (error instanceof LibraryError) return err('forbidden', 403)
      throw error
    }
  }
  if (!copy && body.action !== 'paste') return err('invalid', 400)
  const sourceId = copy ? pageId : reference?.sourceId
  const selection = copy ? readSelection(body.selection) : reference?.selection
  if (!sourceId || !selection) return err('invalid', 400)
  const admin = await editor(req, pageId)
  if (!admin || (sourceId !== pageId && (await editor(req, sourceId))?.id !== admin.id)) return err('forbidden', 403)
  const [stored, draft] = await Promise.all([readBuilderState(sourceId), getBuilderDraft(sourceId, admin.id)])
  const currentDraft = !draft.legacy && draft.baseRevision === stored.revision && draft.version ? draft : null
  const candidates = [
    { doc: stored.doc, version: stored.revision },
    ...(currentDraft ? [{ doc: currentDraft.doc, version: currentDraft.version }] : []),
  ]
  for (const source of candidates) {
    if (!source.doc || (copy && source.version !== body.version)) continue
    const part = transferFragment(source.doc, selection)
    if (!part) continue
    const fragment = sanitizeBuilderDoc(part)
    if (body.action === 'export') {
      const file = await exportDesign(fragment, selection.kind)
      return file ? respond(file) : err('protected', 422)
    }
    const tag = builderRevision(JSON.stringify([admin.id, sourceId, selection, fragment]))
    if (!copy && tag !== reference?.tag) continue
    if (!await safeLinks(fragment, pageId)) return err('protected', 422)
    if (copy) return respond({ reference: { sourceId, selection, tag } })
    return respond({ fragment })
  }
  return err('changed', 409)
}
