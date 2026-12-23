import { isModuleEnabled } from '@/extensions/server/modules'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { userOpensSection } from '@/modules/account/server/section-access'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { hasRule } from '@/modules/membership/server/rules'
import { isPaid } from '@/modules/paywall/server/paywall'
import { db } from '@/platform/database/prisma'
import { contentPath } from '@/shared/routing/aliases'

async function canBrowseMarks(userId: number) {
  return await isModuleEnabled('journal') && await userOpensSection('magazine', userId) && !await sectionClosedFor('magazine', userId)
}

async function openPostMark(postId: number) {
  const owner = [{ ownerType: 'post' as const, ownerId: postId }]
  const [paid, restricted] = await Promise.all([isPaid(owner), hasRule(owner)])
  return !paid && !restricted
}

export async function visibleReadingRevision(userId: number, postId: number, edition: string) {
  if (!await canBrowseMarks(userId)) return null
  const post = await db.post.findFirst({
    where: { id: postId, access: 'PUBLIC', ...livePostWhere(), ...(edition === 'en' ? { contentEn: { not: '' } } : {}) },
    select: { updatedAt: true },
  })
  return post && await openPostMark(postId) ? post.updatedAt : null
}

export async function readingMarkShelf(userId: number, locale: 'fa' | 'en') {
  if (!await canBrowseMarks(userId)) return []
  const rows = await db.journalReadingMark.findMany({
    where: {
      userId,
      post: { access: 'PUBLIC', ...livePostWhere() },
      OR: locale === 'fa' ? [{ edition: 'fa' }] : [
        { edition: 'en', post: { contentEn: { not: '' } } }, { edition: 'fa', post: { contentEn: '' } },
      ],
    },
    orderBy: [{ updatedAt: 'desc' }, { postId: 'desc' }],
    take: 12,
    select: { percent: true, postUpdatedAt: true, post: { select: { id: true, slug: true, title: true, titleEn: true, cover: true, updatedAt: true } } },
  })
  const visible = await Promise.all(rows.map(async row =>
    row.postUpdatedAt.getTime() === row.post.updatedAt.getTime() && await openPostMark(row.post.id) ? row : null))
  return visible.flatMap(row => row ? [{
    id: row.post.id, title: locale === 'en' ? row.post.titleEn || row.post.title : row.post.title,
    cover: row.post.cover, percent: row.percent, href: contentPath('post', row.post.slug) + '#journal-reading-mark',
  }] : []).slice(0, 4)
}
