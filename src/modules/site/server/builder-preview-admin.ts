import { isModuleEnabled } from '@/extensions/server/modules'
import { availableDetails } from './preview-samples'
import { selectDetail } from '../domain/preview-samples'
import { db } from '@/platform/database/prisma'
import { parsePermissions, hasPermission } from '@/modules/identity/rbac'
import { revisionSnapshot, RevisionError } from '@/modules/content/server/revisions'
import {
  BUILDER_PAGE_ID, builderHistoryType, builderVersionDoc, docUsesScripts,
  getBuilderDraft, readBuilderState, permFor,
} from '@/modules/site/server/builder'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { templateTypeOf, type ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import { getThemeTemplate } from '@/modules/site/server/theme-templates'

export type PreviewTarget =
  | { kind: 'home' }
  | { kind: 'blog' }
  | { kind: 'post'; slug: string }
  | { kind: 'product'; slug: string }
  | { kind: 'page'; slug: string }
  | { kind: 'template'; meta: ThemeTemplateMeta; sample: string | null; contentPageId?: number; memberId?: number; businessId?: number; entryId?: number }
  | { kind: 'missing'; pageId: string }

export function validPreviewPageId(pageId: string): boolean {
  return BUILDER_PAGE_ID.test(pageId)
}

/** Same rules as `requirePerm`, resolved from a session user id for server components. */
export async function canPreviewBuilder(pageId: string, userId: number): Promise<boolean> {
  if (!BUILDER_PAGE_ID.test(pageId) || !Number.isSafeInteger(userId) || userId <= 0) return false
  try {
    if (!await isModuleEnabled('page-builder')) return false
    const user = await db.user.findUnique({ where: { id: userId }, include: { roleRef: true } })
    if (!user || user.status !== 'ACTIVE' || user.role !== 'ADMIN') return false
    const permissions = user.roleId != null ? parsePermissions(user.roleRef?.permissions || '') : null
    if (permissions === null || permissions.length === 0) return user.roleId == null
    return hasPermission(permissions, permFor(pageId))
  } catch {
    return false
  }
}

/** Draft wins over the stored document so the iframe mirrors unsaved edits. */
export async function resolvePreviewSnapshot(pageId: string, editorId: number, savedOnly = false) {
  if (!savedOnly) {
    const draft = await getBuilderDraft(pageId, editorId)
    if (draft.present && !draft.legacy) {
      return { doc: draft.doc, revision: draft.baseRevision ?? '', version: draft.version ?? '' }
    }
  }
  return { ...await readBuilderState(pageId), version: '' }
}

export async function resolvePreviewDoc(pageId: string, editorId: number, savedOnly = false): Promise<BuilderDoc | null> {
  return (await resolvePreviewSnapshot(pageId, editorId, savedOnly)).doc
}

/** A comparison is tied to both snapshots. Never fall back to another editor's
 * draft, the latest shared revision or an identical saved frame on a mismatch. */
export async function resolveComparisonDoc(
  pageId: string, editorId: number, side: unknown, revision: unknown, version: unknown, historyVersion?: unknown,
) {
  if ((side !== 'saved' && side !== 'draft') || typeof revision !== 'string' || !revision
    || !validPreviewPageId(pageId) || !Number.isSafeInteger(editorId) || editorId <= 0) return null
  if (historyVersion !== undefined) {
    if (version !== undefined || typeof historyVersion !== 'string' || !/^[1-9]\d{0,9}$/.test(historyVersion)
      || Number(historyVersion) > 2147483647) return null
    try {
      const [saved, snapshot] = await Promise.all([
        readBuilderState(pageId), revisionSnapshot(builderHistoryType(pageId), 1, Number(historyVersion)),
      ])
      if (saved.revision !== revision) return null
      const historical = builderVersionDoc(snapshot)
      if (docUsesScripts(historical)) return null
      return { doc: side === 'saved' ? saved.doc : historical, side }
    } catch (error) {
      if (error instanceof RevisionError) return null
      throw error
    }
  }
  if (typeof version !== 'string' || !version) return null
  const [saved, draft] = await Promise.all([readBuilderState(pageId), getBuilderDraft(pageId, editorId)])
  if (!draft.present || draft.legacy || !draft.doc || draft.version !== version
    || saved.revision !== revision || draft.baseRevision !== revision) return null
  return { doc: side === 'saved' ? saved.doc : draft.doc, side }
}

export async function resolvePreviewTarget(pageId: string, choice?: unknown): Promise<PreviewTarget> {
  if (templateTypeOf(pageId)) {
    const meta = await getThemeTemplate(pageId)
    if (!meta) return { kind: 'missing', pageId }
    const example = selectDetail(await availableDetails(meta, { choice }), choice)
    return { kind: 'template', meta, sample: meta.surface === 'browse-software-release' && example ? String(example.id) : example?.slug ?? null,
      ...((meta.surface === 'community-post' || meta.surface === 'prompt-template') && example && { entryId: example.id }),
      ...(meta.surface === 'business-profile' && example && { businessId: example.id }),
      ...(meta.surface === 'member-profile' && example && { memberId: example.id }),
      ...(meta.surface === 'content-page' && example && { contentPageId: example.id }) }
  }
  if (pageId === 'home') return { kind: 'home' }
  if (pageId === 'blog') return { kind: 'blog' }
  const post = /^post-(\d+)$/.exec(pageId)
  if (post) {
    const row = await db.post.findUnique({ where: { id: Number(post[1]) }, select: { slug: true } })
    return row ? { kind: 'post', slug: row.slug } : { kind: 'missing', pageId }
  }
  const product = /^product-(\d+)$/.exec(pageId)
  if (product) {
    const row = await db.product.findUnique({ where: { id: Number(product[1]) }, select: { slug: true } })
    return row ? { kind: 'product', slug: row.slug } : { kind: 'missing', pageId }
  }
  if (/^\d+$/.test(pageId)) {
    const row = await db.page.findUnique({ where: { id: Number(pageId) }, select: { slug: true } })
    return row ? { kind: 'page', slug: row.slug } : { kind: 'missing', pageId }
  }
  return { kind: 'missing', pageId }
}
