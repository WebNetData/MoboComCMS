import { RevisionError } from '@/modules/content/server/revisions'
import { moduleGuard } from '@/extensions/server/modules'
import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import {
  BUILDER_PAGE_ID, SCRIPT_PERMISSION, clearBuilderDraft, currentBuilderRevision, introducesScripts, permFor, sanitizeBuilderDoc, saveBuilderDraft,
} from '@/modules/site/server/builder'
import { BUILDER_DOC_LIMIT, parseBuilderDoc } from '@/modules/site/domain/builder'


function readPageId(value: unknown): string | null {
  const id = String(value || '').trim()
  return BUILDER_PAGE_ID.test(id) ? id : null
}

/** Unsaved editor state for the live-preview iframe (never rendered publicly). */
export async function PUT(req: NextRequest) {
  const off = await moduleGuard('page-builder'); if (off) return off
  const body = await req.json().catch(() => null)
  const pageId = readPageId(body?.pageId)
  if (!pageId) return err('Invalid page ID')
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return err('forbidden', 403)
  if (JSON.stringify(body?.doc ?? null).length > BUILDER_DOC_LIMIT) return err('Builder document too large', 413)
  let doc
  try { doc = sanitizeBuilderDoc(parseBuilderDoc(body?.doc, 'submission')) } catch (e) { return err(e instanceof Error ? e.message : 'Invalid document') }
  if (await introducesScripts(pageId, doc) && !await requirePerm(req, SCRIPT_PERMISSION)) {
    return err('Advanced code (JavaScript) requires the site settings permission', 403)
  }
  const base = body.baseRevision ?? await currentBuilderRevision(pageId)
  if (typeof base !== 'string' || !/^[a-f0-9]{64}$/.test(base)) return err('Invalid draft revision')
  let version
  try { version = await saveBuilderDraft(pageId, doc, admin.id, base, body.draftVersion ?? '') }
  catch (error) { if (error instanceof RevisionError) return err(error.message, error.status); throw error }
  if (!version) return err('پیش‌نویس در پنجرهٔ دیگری تغییر کرده است', 409)
  return ok({ saved: true, pageId, version })
}

export async function DELETE(req: NextRequest) {
  const off = await moduleGuard('page-builder'); if (off) return off
  const pageId = readPageId(req.nextUrl.searchParams.get('pageId'))
  if (!pageId) return err('Invalid page ID')
  const admin = await requirePerm(req, permFor(pageId))
  if (!admin) return err('forbidden', 403)
  const version = req.nextUrl.searchParams.get('draftVersion') ?? ''
  if (!await clearBuilderDraft(pageId, undefined, admin.id, undefined, version)) return err('پیش‌نویس در پنجرهٔ دیگری تغییر کرده است', 409)
  return ok({ cleared: true, pageId })
}
