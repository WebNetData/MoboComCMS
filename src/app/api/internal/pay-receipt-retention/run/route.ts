import { timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { clientIp, rateLimitStrict } from '@/platform/http/rate-limit'
import { acquireLease } from '@/modules/settings/server'
import { prunePayReceiptImages } from '@/modules/billing/server/pay'

export const runtime = 'nodejs'
export const maxDuration = 120
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!(await rateLimitStrict('jobs:pay-receipt-retention:' + clientIp(req.headers), 30, 60_000)).ok)
    return err('too many requests', 429)
  const secret = process.env.INTERNAL_JOBS_SECRET
  if (!secret) return err('worker secret not configured', 503)
  const expected = Buffer.from(secret)
  const provided = Buffer.from((req.headers.get('authorization') || '').replace(/^Bearer /, ''))
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return err('unauthorized', 401)
  if (!await acquireLease('jobs.pay-receipt-retention', 3_595_000)) return ok({ skipped: true, deleted: 0 })
  return ok({ skipped: false, deleted: await prunePayReceiptImages(new Date(), 'EXTERNAL') })
}
