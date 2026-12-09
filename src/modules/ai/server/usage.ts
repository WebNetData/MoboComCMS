import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { kv } from '@/platform/cache/kv'
import { auditAdminStrict } from '@/platform/audit/server'
import { readJsonSetting, writeJsonSetting } from '@/modules/settings/server'
import { AI_PURPOSES, type AiPurpose } from '../domain/routing'
import { cacheIdentity, estimateCost, normalizeUsagePolicy, siteDayStart, type UsagePolicy, type UsageRow } from '../domain/usage'
import { AiError } from './error'

const KEY = 'ai.usage.v1'
const LOOKUP_MS = 1500

/**
 * A lookup that may not hold up an AI request: settled within a short time and the caller's own deadline, otherwise
 * `null` (no ceiling, no cache for this request). A slow database never delays or refuses an answer.
 */
export function bounded<T>(work: Promise<T>, signal?: AbortSignal, ms = LOOKUP_MS): Promise<T | null> {
  if (signal?.aborted) { work.catch(() => undefined); return Promise.resolve(null) }
  return new Promise(resolve => {
    const timer = setTimeout(() => done(null), ms)
    const onAbort = () => done(null)
    const done = (value: T | null) => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); resolve(value) }
    signal?.addEventListener('abort', onAbort, { once: true })
    work.then(done, () => done(null))
  })
}
const MAX_CACHED_CHARS = 100_000
const label = (purpose: AiPurpose) => AI_PURPOSES.find(p => p.id === purpose)?.label || purpose

export async function usagePolicy(): Promise<UsagePolicy> {
  return normalizeUsagePolicy(await readJsonSetting(KEY).catch(() => undefined))
}

export async function saveUsagePolicy(input: unknown, context: { req: NextRequest; actor: { id: number; email: string } }): Promise<UsagePolicy> {
  const next = normalizeUsagePolicy(input)
  await writeJsonSetting(KEY, next)
  await auditAdminStrict({ req: context.req, actor: context.actor, action: 'ai.usage.update', targetType: 'setting', targetId: KEY, metadata: { limited: Object.entries(next.purposes).filter(([, v]) => v.dailyRequests || v.dailyTokens).map(([k]) => k), cached: Object.entries(next.purposes).filter(([, v]) => v.cacheHours).map(([k]) => k), promptCache: Object.entries(next.purposes).filter(([, v]) => v.promptCache).map(([k]) => k), prices: next.prices.length } })
  return next
}

/** Today's paid-transport use of a purpose (the site's day). A request the ceiling refused is not use. */
export async function usageToday(purpose: AiPurpose, now = new Date(), reader: Prisma.TransactionClient = db) {
  const where = { purpose, transport: 'api', startedAt: { gte: siteDayStart(now, process.env.SITE_TIMEZONE || 'Asia/Tehran') }, NOT: { errorKind: 'limit' } }
  const sum = await reader.aiInvocation.aggregate({ where, _count: { _all: true }, _sum: { totalTokens: true, budgetTokens: true } })
  return { requests: sum._count._all, tokens: sum._sum.totalTokens ?? 0, reservedTokens: sum._sum.budgetTokens ?? 0 }
}

/** Record admission under a per-purpose lock before handing a request to the provider. */
export async function reserveAiBudget(purpose: AiPurpose | undefined, meta: { provider: string; model: string; kind?: 'image' }, tokenEstimate: number | null, signal?: AbortSignal) {
  if (!purpose) return
  const data = { purpose, provider: meta.provider.slice(0, 60), model: meta.model.slice(0, 200), kind: meta.kind ?? 'text', transport: 'api' }
  const result = await db.$transaction(async tx => {
    signal?.throwIfAborted()
    if (!process.env.DATABASE_URL?.startsWith('file:')) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('mobocom-ai-budget'), hashtext(${purpose}))`
    const row = await tx.setting.findUnique({ where: { key: KEY }, select: { value: true } })
    const raw: unknown = row ? JSON.parse(row.value) : {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid AI usage policy')
    const limit = normalizeUsagePolicy(raw).purposes[purpose]
    if (!limit?.dailyRequests && !limit?.dailyTokens) return tx.aiInvocation.create({ data, select: { id: true } })
    const now = new Date()
    const today = await usageToday(purpose, now, tx)
    const remaining = limit.dailyTokens - today.tokens - today.reservedTokens
    // A compatible image provider can omit usage and has no common output token limit.
    const budgetTokens = limit.dailyTokens ? tokenEstimate ?? Math.max(0, remaining) : 0
    const refused = limit.dailyRequests && today.requests >= limit.dailyRequests ? 'requests'
      : limit.dailyTokens && (remaining <= 0 || budgetTokens > remaining) ? 'tokens' : null
    signal?.throwIfAborted()
    if (refused) {
      await tx.aiInvocation.create({ data: { ...data, status: 'FAILED', startedAt: now, finishedAt: now, durationMs: 0, errorKind: 'limit', errorStatus: 429 } })
      return { refused }
    }
    return tx.aiInvocation.create({ data: { ...data, startedAt: now, budgetTokens }, select: { id: true } })
  }, { maxWait: LOOKUP_MS, timeout: LOOKUP_MS, isolationLevel: process.env.DATABASE_URL?.startsWith('file:') ? undefined : 'ReadCommitted' }).catch(() => {
    signal?.throwIfAborted()
    throw new AiError('بودجهٔ مصرف هوش مصنوعی قابل بررسی نیست؛ کمی بعد دوباره تلاش کنید', 503)
  })
  if (result && 'refused' in result) throw new AiError(`بودجهٔ روزانهٔ ${result.refused === 'requests' ? 'درخواست' : 'توکن'} برای «${label(purpose)}» کافی نیست`, 429)
  return result?.id
}

type Answer = { text: string; model: string; provider: string }
const cacheKey = (identity: string) => `ai:answer:${createHash('sha256').update(identity).digest('hex')}`

/** The same request answered within the purpose's cache time: no provider call, no cost (a hit is noted for monitoring). */
export async function cachedAnswer(purpose: AiPurpose | undefined, request: Parameters<typeof cacheIdentity>[0], policy: UsagePolicy | null, signal?: AbortSignal): Promise<{ key: string; hours: number; answer: (Answer & { observationId?: string }) | null }> {
  const hours = purpose && policy ? policy.purposes[purpose]?.cacheHours || 0 : 0
  if (!purpose || !hours) return { key: '', hours: 0, answer: null }
  const key = cacheKey(cacheIdentity(request))
  let answer: Answer | null = null
  try {
    const raw = await bounded((async () => (await kv()).get(key))(), signal)
    const value = raw ? JSON.parse(raw) as Answer : null
    answer = value && typeof value.text === 'string' && value.text.trim() ? value : null
  } catch { answer = null }
  if (answer) {
    const observed = await db.aiInvocation.create({
      data: { purpose, provider: answer.provider.slice(0, 60), model: answer.model.slice(0, 200), transport: 'cache', status: 'SUCCEEDED', finishedAt: new Date(), durationMs: 0, attempts: 0 },
      select: { id: true },
    }).catch(() => undefined)
    if (observed && purpose === 'operations') return { key, hours, answer: { ...answer, observationId: observed.id } }
  }
  return { key, hours, answer }
}

export async function rememberAnswer(key: string, hours: number, answer: Answer) {
  if (!key || !hours || !answer.text.trim() || answer.text.length > MAX_CACHED_CHARS) return
  // Keeping a copy is a saving, never a condition: a cache that cannot be written leaves the answer as it is.
  try { await (await kv()).set(key, JSON.stringify({ text: answer.text, model: answer.model, provider: answer.provider }), hours * 3_600_000) } catch { /* answered anyway */ }
}

/** Measured usage of the period at the owner's prices, by purpose; requests answered from the cache and refused ones. */
export async function usageCost(since: Date, purpose?: string) {
  const where = { startedAt: { gte: since }, transport: 'api', status: 'SUCCEEDED', ...(purpose ? { purpose } : {}) }
  const [groups, policy, cached, refused] = await Promise.all([
    db.aiInvocation.groupBy({ by: ['purpose', 'provider', 'model'], where, _sum: { inputTokens: true, outputTokens: true, totalTokens: true, cachedInputTokens: true, cacheWriteTokens: true } }),
    usagePolicy(),
    db.aiInvocation.count({ where: { startedAt: { gte: since }, transport: 'cache', ...(purpose ? { purpose } : {}) } }),
    db.aiInvocation.count({ where: { startedAt: { gte: since }, errorKind: 'limit', ...(purpose ? { purpose } : {}) } }),
  ])
  const rows: UsageRow[] = groups.map(g => ({ purpose: g.purpose, provider: g.provider, model: g.model, inputTokens: g._sum.inputTokens || 0, outputTokens: g._sum.outputTokens || 0, totalTokens: g._sum.totalTokens || 0, cachedInputTokens: g._sum.cachedInputTokens || 0, cacheWriteTokens: g._sum.cacheWriteTokens || 0 }))
  return { ...estimateCost(rows, policy.prices), cachedAnswers: cached, refusedByCeiling: refused, models: rows.map(r => ({ provider: r.provider, model: r.model })).filter((r, i, all) => all.findIndex(x => x.provider === r.provider && x.model === r.model) === i).slice(0, 50) }
}
