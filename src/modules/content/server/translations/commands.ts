import type { ContentTranslation, Prisma } from '@prisma/client'
import { recordRevision } from '@/modules/content/server/revisions'
import { validateDocumentRelations, prepareDocument } from '@/modules/editor/server/document-validation'
import { documentPermission } from '@/modules/editor/server/documents'
import { syncedPatternIds } from '@/modules/editor/domain/module-blocks'
import { type AuthedUser, requirePerm } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import type { NextRequest } from 'next/server'
import { translationSlug, type TranslationKind, type TranslationLocale } from '../../domain/publication-locales'
import { generationSourceDigest, readTranslationSource, sourceDigest, translationOwnerEnabled, translationSourceIsPublic } from './source'

export const translationHistory = 'content-translations'
export const translationPermission = (kind: TranslationKind) => documentPermission(kind)
export type TranslationTarget = { kind: TranslationKind; id: number; locale: TranslationLocale }

export class TranslationError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message) }
}

const ownerWhere = ({ kind, id, locale }: TranslationTarget): Prisma.ContentTranslationWhereInput =>
  kind === 'pages' ? { pageId: id, locale } : { postId: id, locale }

export const readTranslation = (target: TranslationTarget, reader: Prisma.TransactionClient = db) =>
  reader.contentTranslation.findFirst({ where: ownerWhere(target) })

export function translationInfo(row: ContentTranslation, source: NonNullable<Awaited<ReturnType<typeof readTranslationSource>>>) {
  const sourceVersion = sourceDigest(source)
  return {
    id: row.id, slug: row.slug, title: row.title, summary: row.summary,
    updatedAt: row.updatedAt.toISOString(), liveSlug: row.liveSlug, hasDocument: !!row.document,
    publishedAt: row.publishedAt, sourceVersion,
    sourceChanged: !!row.reviewedSource && row.reviewedSource !== sourceVersion,
    pendingChanges: row.title !== row.liveTitle || row.slug !== row.liveSlug
      || row.summary !== row.liveSummary || row.document !== row.liveDocument,
  }
}

type Command =
  | { action: 'create'; slug: unknown; title: unknown; summary: unknown }
  | { action: 'details'; expected: unknown; slug: unknown; title: unknown; summary: unknown }
  | { action: 'document'; expected: unknown; document: unknown }
  | { action: 'publish'; expected: unknown; sourceVersion: unknown }
  | { action: 'withdraw'; expected: unknown }
  | { action: 'machine'; expected: unknown; sourceVersion: unknown; slug: unknown; title: unknown; summary: unknown; document: unknown }

function details(command: Extract<Command, { action: 'create' | 'details' | 'machine' }>) {
  const slug = translationSlug(command.slug)
  const title = typeof command.title === 'string' ? command.title.trim() : ''
  const summary = typeof command.summary === 'string' ? command.summary.trim() : ''
  if (!slug || !title || title.length > 200 || summary.length > 320) {
    throw new TranslationError('عنوان، نشانی زبان و توضیح را بررسی کنید.', 422)
  }
  return { slug, title, summary }
}

export function changed() {
  return new TranslationError('این ترجمه تغییر کرده است. آخرین نسخه را بارگیری کنید.', 409, 'CHANGED')
}

async function writeRevision(tx: Prisma.TransactionClient, req: NextRequest, actor: AuthedUser, before: ContentTranslation | null, after: ContentTranslation, command: Command) {
  await recordRevision({ entityType: translationHistory, entityId: after.id, before, after, actor, client: tx, strict: true })
  await auditAdminStrict({
    req, actor, action: `content.translation.${command.action}`, targetType: translationHistory, targetId: after.id,
  }, tx)
}

export async function writeTranslation(req: NextRequest, target: TranslationTarget, command: Command) {
  try {
    return await db.$transaction(async tx => {
      const actor = await requirePerm(req, translationPermission(target.kind), tx)
      if (!actor) throw new TranslationError('دسترسی مجاز نیست.', 403)
      if (!await translationOwnerEnabled(target.kind, tx)) throw new TranslationError('بخش محتوا غیرفعال است.', 404)
      const source = await readTranslationSource(target.kind, target.id, tx)
      if (!source || source.status === 'TRASHED') throw new TranslationError('محتوای مرجع پیدا نشد.', 404)
      const current = await readTranslation(target, tx)
      const editorActor = { ...actor, roleId: actor.roleId ?? null }
      if (command.action === 'machine' && (command.sourceVersion !== generationSourceDigest(source)
        || command.expected !== (current?.updatedAt.toISOString() ?? null))) throw changed()
      if (command.action === 'machine' && !await translationSourceIsPublic(source)) {
        throw new TranslationError('برای ترجمهٔ خودکار، محتوای مرجع باید عمومی و منتشرشده باشد.', 409)
      }
      const prepared = command.action === 'machine' ? await prepareDocument(command.document, editorActor, tx) : null
      if (prepared) {
        if (syncedPatternIds(prepared.checked.document.blocks).length) throw new TranslationError('بلوک الگوی همگام برای ترجمه باید مستقل شود.', 422)
        await validateDocumentRelations(tx, target.kind, { contentDocument: current?.document || '' }, prepared.checked.document, editorActor, prepared.registry)
      }
      const machineDocument = prepared ? JSON.stringify(prepared.checked.document) : undefined
      if (command.action === 'create' || (command.action === 'machine' && !current)) {
        if (current) throw changed()
        const row = await tx.contentTranslation.create({ data: {
          ...details(command), document: machineDocument, kind: target.kind, locale: target.locale,
          ...(target.kind === 'pages' ? { pageId: target.id } : { postId: target.id }),
        } })
        await writeRevision(tx, req, actor, null, row, command)
        return translationInfo(row, source)
      }
      if (!current) throw new TranslationError('ترجمه پیدا نشد.', 404)
      if (command.expected !== current.updatedAt.toISOString()) throw changed()
      const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1))
      let patch: Prisma.ContentTranslationUpdateManyMutationInput = { updatedAt }
      if (command.action === 'details') patch = { ...patch, ...details(command) }
      if (command.action === 'machine') patch = { ...patch, ...details(command), document: machineDocument }
      if (command.action === 'document' || command.action === 'publish') {
        const value = command.action === 'document' ? command.document : JSON.parse(current.document || '{"version":1,"blocks":[]}')
        const { checked, registry, html } = await prepareDocument(value, editorActor, tx)
        if (syncedPatternIds(checked.document.blocks).length) {
          throw new TranslationError('برای ترجمه، الگو را به شکل یک کپی مستقل درج کنید.', 422)
        }
        await validateDocumentRelations(tx, target.kind, { contentDocument: current.document }, checked.document, editorActor, registry)
        const document = JSON.stringify(checked.document)
        if (command.action === 'document') patch.document = document
        else {
          const reviewedSource = sourceDigest(source)
          if (command.sourceVersion !== reviewedSource) throw changed()
          if (!await translationSourceIsPublic(source)) throw new TranslationError('محتوای مرجع باید عمومی و منتشرشده باشد.', 409)
          if (!translationSlug(current.slug) || !current.title || !current.summary || !checked.document.blocks.length || !html.trim()) {
            throw new TranslationError('برای انتشار، عنوان، نشانی، توضیح و متن ترجمه را تکمیل کنید.', 422)
          }
          const pathKey = { kind: target.kind, locale: target.locale, slug: current.slug }
          const existing = await tx.contentTranslationPath.findUnique({ where: { kind_locale_slug: pathKey } })
          if (existing && existing.translationId !== current.id) throw new TranslationError('این نشانی برای ترجمهٔ دیگری ثبت شده است.', 409)
          if (!existing) await tx.contentTranslationPath.create({ data: { ...pathKey, translationId: current.id } })
          patch = { ...patch, reviewedSource, liveSlug: current.slug, liveTitle: current.title, liveSummary: current.summary,
            liveDocument: document, publishedAt: current.publishedAt ?? updatedAt, publicationUpdated: updatedAt }
        }
      }
      if (command.action === 'withdraw') patch.publishedAt = null
      const result = await tx.contentTranslation.updateMany({ where: { id: current.id, updatedAt: current.updatedAt }, data: patch })
      if (result.count !== 1) throw changed()
      const after = await tx.contentTranslation.findUniqueOrThrow({ where: { id: current.id } })
      await writeRevision(tx, req, actor, current, after, command)
      return translationInfo(after, source)
    }, { isolationLevel: 'Serializable', timeout: 30_000 })
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (code === 'P2034') throw changed()
    if (code === 'P2002') throw new TranslationError('ترجمه یا نشانی هم‌زمان ثبت شد.', 409, 'CHANGED')
    throw error
  }
}
