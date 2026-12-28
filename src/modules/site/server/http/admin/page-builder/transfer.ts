import { retiredTemplates, tabResolver, type TabResolver } from '@/modules/site/domain/builder-embeds'
import type { NextRequest } from 'next/server'
import { moduleGuard } from '@/extensions/server/modules'
import { err } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { linkedTemplates } from '@/modules/site/domain/builder-content'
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
      for (const id of linkedTemplates(widget)) {
        if (!templates) {
          const saved = await listUserTemplates()
          templates = new Map([...BUNDLED_TEMPLATES, ...saved].map(item => [item.id, item.doc]))
          resolveTab = tabResolver(templates, retiredTemplates(saved))
        }
        if (widget.type === 'tabs' && !resolveTab?.(id, 0)) return false
        if (seen.has(id)) continue
        seen.add(id)
        const child = templates.get(id)
        if (!child) return false
        pending.push(child)
      }
    }
  }
  return true
}

/** Read-only operation. A browser keeps a reference, never a copy of unpublished content.
 * Its tag is a change detector. Every lookup rechecks permissions for both pages. */
export async function POST(req: NextRequest) {
  const off = await moduleGuard('page-builder')
  if (off) return off
  const body = await req.json().catch(() => null)
  const copy = body?.action === 'copy'
  const reference = readReference(body?.reference)
  const pageId = body?.pageId
  if (typeof pageId !== 'string' || !BUILDER_PAGE_ID.test(pageId) || (!copy && body?.action !== 'paste')) return err('invalid', 400)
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
    const tag = builderRevision(JSON.stringify([admin.id, sourceId, selection, fragment]))
    if (!copy && tag !== reference?.tag) continue
    if (!await safeLinks(fragment, pageId)) return err('protected', 422)
    if (copy) return respond({ reference: { sourceId, selection, tag } })
    return respond({ fragment })
  }
  return err('changed', 409)
}
