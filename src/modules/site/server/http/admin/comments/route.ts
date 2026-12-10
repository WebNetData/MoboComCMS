import { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { auditAdmin } from '@/platform/audit/server'
import { queueCommentNotification } from '@/modules/journal/server/comment-notification-intents'
import { completeOwnerCase, reopenOwnerCase } from '@/modules/moderation/server/cases'
import { latinDigits } from '@/shared/text/digits'

export async function GET(req: NextRequest) {
  const guard = await adminGuard(req, 'journal', ['cms.posts'])
  if ('response' in guard) return guard.response
  const params = req.nextUrl.searchParams
  const status = params.get('status') || 'PENDING'
  if (!['PENDING', 'APPROVED', 'REJECTED', 'ALL'].includes(status)) return err('invalid status')
  // Placeholders of comments their authors deleted hold no text and are not moderated.
  const where: Prisma.PostCommentWhereInput = status === 'ALL' ? { status: { not: 'DELETED' } } : { status }
  const literal = (value: string) => ({ contains: value.replace(/[\\%_]/g, '\\$&'), mode: Prisma.QueryMode.insensitive })
  const q = (params.get('q') || '').trim().slice(0, 100)
  if (q) {
    const digits = latinDigits(q).replace(/^#/, '')
    const id = Number(digits)
    where.OR = [{ body: literal(q) }]
    if (/^\d+$/.test(digits) && id > 0 && id <= 2_147_483_647) where.OR.push({ id })
  }
  const article = (params.get('article') || '').trim().slice(0, 100)
  if (article) where.post = { OR: [{ title: literal(article) }, { titleEn: literal(article) }, { slug: literal(article) }] }
  if (params.get('thread') === 'root') where.parentId = null
  if (params.get('thread') === 'reply') where.parentId = { not: null }
  const direction = params.get('sort') === 'oldest' ? 'asc' : 'desc'
  const result = await db.$transaction(async (tx) => {
    const size = 30
    const total = await tx.postComment.count({ where })
    const pages = Math.max(1, Math.ceil(total / size))
    const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page'))) || 1))
    const comments = await tx.postComment.findMany({
      where, orderBy: [{ createdAt: direction }, { id: direction }], skip: (page - 1) * size, take: size,
      select: { id: true, body: true, status: true, createdAt: true, parentId: true, post: { select: { slug: true, title: true, titleEn: true } }, user: { select: { name: true, email: true } } },
    })
    return { comments, total, page, pages }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  return ok(result)
}

export async function PATCH(req: NextRequest) {
  const guard = await adminGuard(req, 'journal', ['cms.posts'])
  if ('response' in guard) return guard.response
  const { admin } = guard
  const body = await req.json().catch(() => null)
  const id = Number(body?.id)
  const status = body?.status
  if (!Number.isSafeInteger(id) || id <= 0 || !['APPROVED', 'REJECTED', 'PENDING'].includes(status)) return err('invalid input')
  const existing = await db.postComment.findUnique({ where: { id }, select: { id: true, parentId: true, postId: true, status: true } })
  if (!existing) return err('not found', 404)
  if (existing.status === 'DELETED') return err('This comment was deleted by its author / این دیدگاه را نویسنده‌اش حذف کرده است', 409)
  if (status === 'APPROVED' && existing.parentId) {
    const parent = await db.postComment.findFirst({ where: { id: existing.parentId, postId: existing.postId, status: 'APPROVED' }, select: { id: true } })
    if (!parent) return err('approve the parent first', 409)
  }
  const changed = await db.$transaction(async tx => {
    const claimed = await tx.postComment.updateMany({ where: { id, status: existing.status }, data: { status } })
    if (claimed.count && status !== 'PENDING') await completeOwnerCase(tx, 'article-comments', id, admin.id, status === 'APPROVED' ? 'approve' : 'reject')
    if (claimed.count && status === 'PENDING' && existing.status !== 'PENDING') await reopenOwnerCase(tx, 'article-comments', id)
    if (claimed.count && status === 'APPROVED' && existing.status !== 'APPROVED') await queueCommentNotification(tx, id, 'moderator')
    return claimed.count
  })
  if (!changed) return err('دیدگاه هم‌زمان تغییر کرده است', 409)
  await auditAdmin({ req, actor: admin, action: 'post_comment.moderate', targetType: 'PostComment', targetId: id, metadata: { status, postId: existing.postId } })
  return ok({ id, status })
}
