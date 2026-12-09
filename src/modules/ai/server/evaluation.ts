import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { estimateCost, type ModelPrice } from '../domain/usage'

const cohorts = ['support', 'operations', 'production', 'prompts']
const transports = ['api', 'personal', 'cache']
const MAX_MODELS = 25
const keyOf = (row: { purpose: string; provider: string; model: string; transport: string }) =>
  JSON.stringify([row.purpose, row.provider, row.model, row.transport])

/** Observed post-response checks, based only on the canonical invocation log. */
export async function collectAiEvaluation(tx: Prisma.TransactionClient, since: Date, prices: ModelPrice[], purpose?: string) {
  if (purpose && !cohorts.includes(purpose)) return null
  const where = { kind: 'text', status: 'SUCCEEDED', startedAt: { gte: since },
    purpose: purpose || { in: cohorts }, transport: { in: transports } }
  const groups = await tx.aiInvocation.groupBy({ by: ['purpose', 'provider', 'model', 'transport'], where,
    _count: { id: true }, orderBy: [{ _count: { id: 'desc' } }, { purpose: 'asc' }, { provider: 'asc' }, { model: 'asc' }, { transport: 'asc' }],
    take: MAX_MODELS + 1 })
  const selected = groups.slice(0, MAX_MODELS)
  if (!selected.length) return { truncated: false, models: [] }
  const groupedWhere = { ...where, OR: selected.map(({ purpose, provider, model, transport }) => ({ purpose, provider, model, transport })) }
  const [results, usage] = await Promise.all([
    tx.aiInvocation.groupBy({ by: ['purpose', 'provider', 'model', 'transport', 'outcome', 'humanFeedback'], where: groupedWhere, _count: { id: true } }),
    tx.aiInvocation.groupBy({ by: ['purpose', 'provider', 'model', 'transport'], where: { ...groupedWhere,
      transport: 'api', inputTokens: { not: null }, outputTokens: { not: null } }, _count: { id: true },
    _sum: { inputTokens: true, outputTokens: true, cachedInputTokens: true, cacheWriteTokens: true } }),
  ])
  const outcomes = new Map<string, Map<string, number>>()
  const feedback = new Map<string, { useful: number; needsChanges: number }>()
  for (const result of results) {
    const key = keyOf(result)
    if (!outcomes.has(key)) outcomes.set(key, new Map())
    const counts = outcomes.get(key)!
    counts.set(result.outcome, (counts.get(result.outcome) ?? 0) + result._count.id)
    if (result.humanFeedback) {
      const ratings = feedback.get(key) ?? { useful: 0, needsChanges: 0 }
      if (result.humanFeedback === 'useful') ratings.useful += result._count.id
      if (result.humanFeedback === 'needs_changes') ratings.needsChanges += result._count.id
      feedback.set(key, ratings)
    }
  }
  const metered = new Map(usage.map(row => [keyOf(row), row]))
  const models = selected.map(({ _count, ...model }) => {
    const key = keyOf(model)
    const counts = outcomes.get(key)
    const accepted = counts?.get(model.purpose === 'support' ? 'grounded' : 'format_valid') ?? 0
    const clarify = model.purpose === 'support' ? counts?.get('clarify') ?? 0 : 0
    const rejected = counts?.get('format_invalid') ?? 0
    const excluded = (counts?.get('source_changed') ?? 0) + (counts?.get('superseded') ?? 0)
    const evaluated = accepted + clarify + rejected
    const completed = _count.id
    const measured = metered.get(key)
    const price = prices.find(item => item.provider === model.provider && item.model === model.model)
    const cost = model.transport === 'cache' ? { usd: 0, covered: completed, approximate: false } : measured && price
      ? (() => {
        const inputTokens = measured._sum.inputTokens ?? 0
        const outputTokens = measured._sum.outputTokens ?? 0
        const estimate = estimateCost([{ ...model, inputTokens, outputTokens, totalTokens: inputTokens + outputTokens,
          cachedInputTokens: measured._sum.cachedInputTokens ?? 0, cacheWriteTokens: measured._sum.cacheWriteTokens ?? 0 }], [price])
        return { usd: estimate.total, covered: measured._count.id, approximate: estimate.approximate }
      })() : { usd: null, covered: 0, approximate: false }
    return { ...model, completed, evaluated, accepted, clarify, rejected, excluded, unobserved: completed - evaluated - excluded, cost,
      ...(model.purpose === 'operations' ? { feedback: feedback.get(key) ?? { useful: 0, needsChanges: 0 } } : {}) }
  })
  return { truncated: groups.length > MAX_MODELS, models }
}

export function aiEvaluation(since: Date, prices: ModelPrice[], purpose?: string) {
  return db.$transaction(tx => collectAiEvaluation(tx, since, prices, purpose), { isolationLevel: 'RepeatableRead' })
}

export type AiEvaluation = NonNullable<Awaited<ReturnType<typeof aiEvaluation>>>
