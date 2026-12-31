import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { moduleGuard } from '@/extensions/server/modules'
import { currentAdminHasPermission, requirePerm } from '@/modules/identity/server/access'
import { BUILDER_PAGE_ID, permFor } from '@/modules/site/server/builder'
import {
  BuilderReviewError, readBuilderReviews, readReviewEdit, reviewOwnerPermissions, writeBuilderReview,
} from '@/modules/site/server/builder-reviews'
import { ThemeIndexError } from '@/modules/site/server/theme-index'
import { notifyReview } from '@/modules/site/server/builder-review-notices'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { mutationOrigin } from '@/platform/http/origin-policy'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { logEvent } from '@/platform/observability/logger'

const headers = { 'Cache-Control': 'private, no-store' }
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers })
const failure = (status: number, error: string) => respond({ error }, status)
const noAccess = () => new BuilderReviewError('دسترسی مجاز نیست.', 403)

function privateResponse(response: Response) {
  response.headers.set('Cache-Control', headers['Cache-Control'])
  return response
}

async function editor(req: NextRequest, pageId: string, tx?: Prisma.TransactionClient) {
  const actor = await requirePerm(req, permFor(pageId), tx)
  if (!actor) throw noAccess()
  const required = await reviewOwnerPermissions(pageId, tx)
  if (required.some(permission => !currentAdminHasPermission(actor, permission))) throw noAccess()
  return { actor, permissions: [permFor(pageId), ...required] }
}

function pageIdOf(value: unknown) {
  if (typeof value !== 'string' || !BUILDER_PAGE_ID.test(value)) throw new BuilderReviewError('شناسهٔ طرح معتبر نیست.', 400)
  return value
}

function errorResponse(error: unknown) {
  if (error instanceof BuilderReviewError || error instanceof JsonBodyError || error instanceof ThemeIndexError) return failure(error.status, error.message)
  const code = (error as { code?: string } | null)?.code
  if (code === 'P2034') return failure(409, 'یادداشت‌ها تغییر کرده‌اند. فهرست را تازه کنید و دوباره تلاش کنید.')
  if (code === 'P2028') return failure(503, 'ذخیره تأیید نشد. فهرست را تازه کنید.')
  logEvent('error', 'studio.review.failed', { code: code || 'unknown' })
  return failure(500, 'یادداشت‌های طرح در دسترس نیست.')
}

export async function GET(req: NextRequest) {
  try {
    const off = await moduleGuard('page-builder')
    if (off) return privateResponse(off)
    const pageId = pageIdOf(req.nextUrl.searchParams.get('pageId'))
    return await db.$transaction(async tx => {
      const { actor } = await editor(req, pageId, tx)
      return respond(await readBuilderReviews(pageId, actor.id, tx))
    }, { isolationLevel: 'RepeatableRead' })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(req: NextRequest) {
  try {
    const off = await moduleGuard('page-builder')
    if (off) return privateResponse(off)
    const site = process.env.NEXTAUTH_URL || req.url
    if (!URL.canParse(site) || mutationOrigin({
      origin: req.headers.get('origin'), secFetchSite: req.headers.get('sec-fetch-site'),
      referer: req.headers.get('referer'), hasCookies: !!req.headers.get('cookie'),
      hosts: [req.nextUrl.host, new URL(site).host],
    }) !== 'allow') return failure(403, 'درخواست باید از همین سایت ارسال شود.')
    const body = await readJsonObject(req, 8192)
    const pageId = pageIdOf(body.pageId)
    const edit = readReviewEdit(body)
    return await db.$transaction(async tx => {
      const disabled = await moduleGuard('page-builder', tx)
      if (disabled) return privateResponse(disabled)
      const { actor, permissions } = await editor(req, pageId, tx)
      const { result, changed, preferences } = await writeBuilderReview(pageId, edit, actor.id, tx)
      if (changed?.noteId && edit.action !== 'alerts')
        await notifyReview(pageId, edit.action, changed, result, permissions, preferences, tx)
      if (changed) await auditAdminStrict({
        req, actor, action: 'studio.review.' + edit.action, targetType: 'Setting', targetId: pageId, metadata: changed,
      }, tx)
      return respond(result)
    }, { isolationLevel: 'Serializable', timeout: 10_000 })
  } catch (error) {
    return errorResponse(error)
  }
}
