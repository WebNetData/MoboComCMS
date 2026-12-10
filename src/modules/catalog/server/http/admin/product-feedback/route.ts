import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdmin } from '@/platform/audit/server'
import { completeOwnerCase, reopenOwnerCase } from '@/modules/moderation/server/cases'
import { Prisma } from '@prisma/client'
import { latinDigits } from '@/shared/text/digits'

export async function GET(req: NextRequest) {
  if (!await requirePerm(req, 'cms.products')) return err('forbidden', 403)
  const params = req.nextUrl.searchParams
  const kind = params.get('kind') || 'review'
  const status = params.get('status') || 'PENDING'
  if (!['review', 'question'].includes(kind) || !['PENDING', 'APPROVED', 'REJECTED', 'ALL'].includes(status)) return err('invalid filter')
  const requested = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)
  const q = params.get('q')?.trim().slice(0, 100) || ''
  const slug = params.get('product')?.trim().slice(0, 160)
  const rating = Number(params.get('rating'))
  const answer = params.get('answer')
  const direction = params.get('sort') === 'oldest' ? 'asc' : 'desc'
  const base = {
    status: status === 'ALL' ? undefined : status,
    product: slug ? { is: { slug: { equals: slug, mode: Prisma.QueryMode.insensitive } } } : undefined,
  }
  const digits = latinDigits(q).replace(/^#/, '')
  const id = Number(digits)
  const isId = /^\d+$/.test(digits) && id > 0 && id <= 2_147_483_647
  const text = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: Prisma.QueryMode.insensitive }
  const reviewWhere: Prisma.ProductReviewWhereInput = {
    ...base, rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : undefined,
    OR: q ? [{ body: text }, { title: text }, ...(isId ? [{ id }] : [])] : undefined,
  }
  const questionWhere: Prisma.ProductQuestionWhereInput = {
    ...base, answer: answer === 'yes' ? { not: '' } : answer === 'no' ? '' : undefined,
    OR: q ? [{ body: text }, { answer: text }, ...(isId ? [{ id }] : [])] : undefined,
  }
  const include = { product: { select: { name: true, slug: true } }, user: { select: { name: true, email: true } } }
  return ok(await db.$transaction(async tx => {
    const total = kind === 'review' ? await tx.productReview.count({ where: reviewWhere }) : await tx.productQuestion.count({ where: questionWhere })
    const pages = Math.max(1, Math.ceil(total / 30))
    const page = Math.min(pages, requested)
    const list = {
      orderBy: [{ createdAt: direction }, { id: direction }], skip: (page - 1) * 30, take: 30, include,
    } satisfies Pick<Prisma.ProductReviewFindManyArgs, 'orderBy' | 'skip' | 'take' | 'include'>
    const items = kind === 'review' ? await tx.productReview.findMany({ ...list, where: reviewWhere })
      : await tx.productQuestion.findMany({ ...list, where: questionWhere })
    return { items, total, page, pages }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }))
}

export async function PATCH(req: NextRequest) {
  const admin = await requirePerm(req, 'cms.products')
  if (!admin) return err('forbidden', 403)
  const body = await req.json().catch(() => null)
  const id = Number(body?.id)
  const kind = body?.kind
  const status = body?.status
  if (!Number.isSafeInteger(id) || id <= 0 || !['review', 'question'].includes(kind) || !['PENDING', 'APPROVED', 'REJECTED'].includes(status)) return err('invalid input')
  if (kind === 'review') {
    const row = await db.productReview.findUnique({ where: { id } })
    if (!row) return err('not found', 404)
    const changed = await db.$transaction(async tx => {
      const claimed = await tx.productReview.updateMany({ where: { id, status: row.status }, data: { status } })
      if (claimed.count && status !== 'PENDING') await completeOwnerCase(tx, 'product-reviews', id, admin.id, status === 'APPROVED' ? 'approve' : 'reject')
      if (claimed.count && status === 'PENDING' && row.status !== 'PENDING') await reopenOwnerCase(tx, 'product-reviews', id)
      return claimed.count
    })
    if (!changed) return err('نظر هم‌زمان تغییر کرده است', 409)
    // Customer club: one bonus per approved review (idempotent by review id).
    if (status === 'APPROVED') await import('@/modules/store/server/marketing').then((m) => m.awardReviewBonus(row.userId, row.id)).catch(() => undefined)
  } else {
    const row = await db.productQuestion.findUnique({ where: { id } })
    if (!row) return err('not found', 404)
    const answer = String(body?.answer || '').trim()
    if (answer.length > 3000 || /[<>]/.test(answer)) return err('Invalid answer')
    const changed = await db.$transaction(async tx => {
      const claimed = await tx.productQuestion.updateMany({ where: { id, status: row.status, answer: row.answer }, data: { status, answer } })
      if (claimed.count && status !== 'PENDING') await completeOwnerCase(tx, 'product-questions', id, admin.id, status === 'APPROVED' ? 'approve' : 'reject')
      if (claimed.count && status === 'PENDING' && row.status !== 'PENDING') await reopenOwnerCase(tx, 'product-questions', id)
      return claimed.count
    })
    if (!changed) return err('پرسش هم‌زمان تغییر کرده است', 409)
  }
  await auditAdmin({ req, actor: admin, action: 'product_feedback.moderate', targetType: kind === 'review' ? 'ProductReview' : 'ProductQuestion', targetId: id, metadata: { status } })
  return ok({ id, status })
}
