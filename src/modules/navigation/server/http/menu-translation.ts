import type { NextRequest } from 'next/server'
import { getRawToken, requirePerm } from '@/modules/identity/server/access'
import { enqueueManualJob, manualJobKey } from '@/modules/operations/server/queue-authority'
import { db } from '@/platform/database/prisma'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject } from '@/platform/http/read-json'
import { err, ok } from '@/platform/http/response'
import { MENU_TRANSLATION_JOB, isMenuTranslationScope, menuTranslationTarget } from '../../domain/menu-translation'
import { menuTranslationEnabled, savedMenuTranslationCoverage, savedMenuTranslationSource, savedMenuCoveragePage } from '../menu-translation'
import { menuTranslationKey, readMenuPolicy, saveMenuPolicy } from '../menu-translation-policy'

const noCache = (response: Response) => {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
const sameOrigin = (req: NextRequest) => {
  const origin = req.headers.get('origin')
  return !!origin && originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)
}

export async function GET(req: NextRequest) {
  const actor = await requirePerm(req, 'settings.manage')
  if (!actor) return noCache(err('دسترسی مجاز نیست', 403))
  if (req.nextUrl.searchParams.get('view') === 'coverage-all') {
    const scope = req.nextUrl.searchParams.get('scope')
    if (!isMenuTranslationScope(scope)) return noCache(err('منو معتبر نیست', 400))
    if (!(await rateLimitStrict(`menu-translation-coverage:${actor.id}`, 60, 60_000)).ok) {
      return noCache(err('کمی بعد دوباره درخواست کنید', 429))
    }
    const coverage = await savedMenuCoveragePage(scope)
    return noCache(coverage ? ok(coverage) : err('هیچ زبان فعالی برای بررسی وجود ندارد', 404))
  }
  const target = menuTranslationTarget(req.nextUrl.searchParams.get('scope'), req.nextUrl.searchParams.get('locale'))
  if (!target) return noCache(err('منو یا زبان معتبر نیست', 400))
  if (req.nextUrl.searchParams.get('view') === 'coverage') {
    if (!(await rateLimitStrict(`menu-translation-coverage:${actor.id}`, 60, 60_000)).ok) {
      return noCache(err('کمی بعد دوباره درخواست کنید', 429))
    }
    const coverage = await savedMenuTranslationCoverage(target)
    return noCache(coverage ? ok(coverage) : err('زبان مقصد فعال نیست', 404))
  }
  if (!await menuTranslationEnabled(target)) return noCache(err('زبان مقصد یا ترجمهٔ خودکار فعال نیست', 404))
  const [policy, job] = await Promise.all([
    readMenuPolicy(target),
    db.backgroundJob.findUnique({
      where: { dedupeKey: manualJobKey(MENU_TRANSLATION_JOB, actor.id, menuTranslationKey(target)) },
      select: { status: true, result: true },
    }),
  ])
  const automatic = !policy ? 'off' : policy.actorId === actor.id ? 'mine' : 'another'
  const reply = (result: Record<string, unknown>) => noCache(ok({ ...result, automatic }))
  if (!job) return reply({ state: 'idle' })
  if (job.status === 'QUEUED' || job.status === 'RUNNING') return reply({ state: job.status.toLowerCase() })
  if (job.status === 'DONE') {
    try {
      const result = JSON.parse(job.result)
      if (result.state === 'changed') return reply({ state: 'changed' })
      if (result.state === 'ready' && typeof result.basis === 'string' && Array.isArray(result.translations)) {
        return reply({ state: 'ready', basis: result.basis, translations: result.translations })
      }
    } catch { /* Damaged output must not be applied. */ }
  }
  return reply({ state: 'failed' })
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return noCache(err('دسترسی مجاز نیست', 403))
  const actor = await requirePerm(req, 'settings.manage')
  if (!actor) return noCache(err('دسترسی مجاز نیست', 403))
  const input = await readJsonObject(req, 512).catch(() => null)
  const target = input && menuTranslationTarget(input.scope, input.locale)
  if (!target) return noCache(err('منو یا زبان معتبر نیست', 400))
  if (!await menuTranslationEnabled(target)) return noCache(err('زبان مقصد یا ترجمهٔ خودکار فعال نیست', 404))
  const limit = await rateLimitStrict(`menu-draft:${actor.id}`, 4, 5 * 60_000)
  if (!limit.ok) return noCache(err('کمی بعد دوباره درخواست کنید', 429))
  const { basis, candidates } = await savedMenuTranslationSource(target)
  if (!candidates.length) return noCache(ok({ state: 'idle' }))
  try {
    const token = await getRawToken(req)
    const job = await enqueueManualJob(MENU_TRANSLATION_JOB, { req, actor, authAt: token?.authAt, authMethod: token?.authMethod }, {
      key: menuTranslationKey(target), payload: { ...target, basis },
    })
    return noCache(ok({ state: job.status === 'RUNNING' ? 'running' : 'queued' }, 202))
  } catch {
    return noCache(err('ثبت درخواست ترجمه ممکن نشد', 503))
  }
}

export async function PATCH(req: NextRequest) {
  if (!sameOrigin(req)) return noCache(err('دسترسی مجاز نیست', 403))
  const actor = await requirePerm(req, 'settings.manage')
  if (!actor) return noCache(err('دسترسی مجاز نیست', 403))
  const input = await readJsonObject(req, 512).catch(() => null)
  const target = input && menuTranslationTarget(input.scope, input.locale)
  if (!target || typeof input?.automatic !== 'boolean') return noCache(err('منو، زبان یا وضعیت معتبر نیست', 400))
  if (input.automatic && !await menuTranslationEnabled(target)) return noCache(err('زبان مقصد یا ترجمهٔ خودکار فعال نیست', 404))
  try {
    if (!await saveMenuPolicy(req, actor, target, input.automatic)) return noCache(err('برای فعال‌سازی دوباره وارد حساب شوید', 403))
    return noCache(ok({ automatic: input.automatic ? 'mine' : 'off' }))
  } catch {
    return noCache(err('تنظیم ترجمهٔ خودکار ذخیره نشد', 503))
  }
}
