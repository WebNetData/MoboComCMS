import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { isLivePost } from '@/modules/journal/domain/journal'
import { hasRule } from '@/modules/membership/server/rules'
import { isPaid } from '@/modules/paywall/server/paywall'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { sectionLock } from '@/modules/account/server/section-access'
import { db } from '@/platform/database/prisma'
import type { TranslationKind } from '../../domain/publication-locales'

export const sourceFields = {
  id: true, slug: true, title: true, content: true, status: true, contentDocument: true, editorFormat: true, updatedAt: true,
} as const
export const postFields = { ...sourceFields, excerpt: true, publishedAt: true, audienceGroups: true, access: true, cover: true } as const
export const publicPageFields = { id: true, slug: true, status: true } as const
export const publicPostFields = { ...publicPageFields, publishedAt: true, audienceGroups: true, access: true, cover: true } as const

type PageSource = Prisma.PageGetPayload<{ select: typeof sourceFields }>
type PostSource = Prisma.PostGetPayload<{ select: typeof postFields }>
export type TranslationSource = PageSource | PostSource
export type PublicPageSource = Prisma.PageGetPayload<{ select: typeof publicPageFields }>
export type PublicPostSource = Prisma.PostGetPayload<{ select: typeof publicPostFields }>

export function readTranslationSource(kind: TranslationKind, id: number, reader: Prisma.TransactionClient = db) {
  return kind === 'pages'
    ? reader.page.findUnique({ where: { id }, select: sourceFields })
    : reader.post.findUnique({ where: { id }, select: postFields })
}

export function sourceDigest(source: TranslationSource) {
  return createHash('sha256').update(JSON.stringify([source.title, source.contentDocument || source.content])).digest('hex')
}

export function reviewedSourceDigest(source: TranslationSource) {
  const digest = sourceDigest(source)
  // Older article hashes did not verify the excerpt. A new review covers both.
  return 'excerpt' in source
    ? createHash('sha256').update(JSON.stringify(['post-review-v2', digest, source.excerpt])).digest('hex')
    : digest
}

export function generationSourceDigest(source: TranslationSource) {
  return createHash('sha256').update(JSON.stringify([
    sourceDigest(source), source.slug, source.editorFormat, source.updatedAt, 'excerpt' in source ? source.excerpt : '',
  ])).digest('hex')
}

export function translationBaselineStamp(source: TranslationSource) {
  return createHash('sha256').update(JSON.stringify([
    sourceDigest(source), source.editorFormat, 'excerpt' in source ? source.excerpt : '',
  ])).digest('hex')
}

export async function translationOwnerEnabled(kind: TranslationKind, reader?: Prisma.TransactionClient) {
  return kind === 'pages' || await isModuleEnabled('journal', reader)
}

export async function journalTranslationsOpen() {
  if (!await translationOwnerEnabled('posts')) return false
  const [closed, access] = await Promise.all([closedSectionPlugins(), sectionLock('magazine', async () => null)])
  return !closed.has('journal') && access === 'open'
}

export async function translationSourceIsPublic(source: PublicPageSource | PublicPostSource, reader?: Prisma.TransactionClient) {
  if (!('access' in source)) return source.status === 'PUBLISHED'
  if (!isLivePost(source) || source.access !== 'PUBLIC') return false
  const chain = [{ ownerType: 'post', ownerId: source.id }] as const
  const [paid, restricted] = await Promise.all([isPaid([...chain], reader), hasRule(chain, reader)])
  return !paid && !restricted
}
