import type { Prisma } from '@prisma/client'
import { eligibleProductOrderIds } from '@/modules/catalog/server/purchase-eligibility'
import { readJsonSetting, updateJsonSetting } from '@/modules/settings/server'
import { db } from '@/platform/database/prisma'
import { tehranDay } from '@/shared/time/day'
import {
  isMissionId, missionInputs, missionPeriod, missionSlots,
  type ClubMission, type ClubMissionId, type MissionRule, type MissionSettings,
} from '@/modules/store/domain/club-missions'
import { MarketingError } from '@/modules/store/domain/marketing'
import { getLoyaltySettings } from './core'
import { recordPoints } from './loyalty-ledger'

const settingsKey = 'store.loyalty.missions.v1'
const settingsChanged = () => new MarketingError('تنظیمات یا دورهٔ مأموریت تغییر کرده است. دوباره بارگذاری کنید.', 409, 'MISSION_CHANGED')

function parseSettings(value?: Record<string, unknown>): MissionSettings {
  if (!value || typeof value.version !== 'number' || !Number.isSafeInteger(value.version) || value.version < 1) {
    return { version: 0, rules: [] }
  }
  const inputs = missionInputs(value.rules)
  if (!inputs) return { version: value.version, rules: [] }
  const dates = new Map((value.rules as MissionRule[]).map(rule => [rule.id, rule.enabledSince]))
  const rules = inputs.map(rule => {
    const enabledSince = dates.get(rule.id)
    if (rule.enabled && typeof enabledSince === 'string' && Number.isFinite(Date.parse(enabledSince))) {
      return { ...rule, enabledSince }
    }
    return { ...rule, enabled: false, enabledSince: '' }
  })
  return { version: value.version, rules }
}

export async function getMissionSettings(reader?: Pick<Prisma.TransactionClient, 'setting'>) {
  return parseSettings(await readJsonSetting(settingsKey, reader))
}

export async function saveMissionSettings(version: unknown, input: unknown,
  beforeCommit: (tx: Prisma.TransactionClient, previous: MissionSettings, next: MissionSettings) => Promise<void>) {
  const definitions = missionInputs(input)
  if (!definitions || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) {
    throw new MarketingError('تعریف مأموریت معتبر نیست')
  }
  return updateJsonSetting(settingsKey, async (value, tx) => {
    const current = parseSettings(value)
    if (current.version !== version) throw settingsChanged()
    const now = new Date().toISOString()
    const rules = definitions.map(rule => {
      const previous = current.rules.find(row => row.id === rule.id)
      const sameReward = previous?.enabled && previous.target === rule.target && previous.points === rule.points
      const enabledSince = rule.enabled ? (sameReward ? previous.enabledSince : now) : ''
      return { ...rule, enabledSince }
    })
    const next = { version: version + 1, rules }
    Object.assign(value, next)
    await beforeCommit(tx, current, next)
    return next
  })
}

function claimKey(userId: number, id: ClubMissionId, periodStart: string) {
  return `mission:${userId}:${id}:${periodStart}`
}

export async function countEligibleClubPurchases(reader: Prisma.TransactionClient, userId: number, cap: number) {
  let cursor = 0
  let count = 0
  while (count < cap) {
    const totals = await reader.loyaltyEntry.groupBy({
      by: ['orderId'],
      where: { userId, kind: { in: ['EARN_ORDER', 'REVERSE_ORDER'] }, orderId: { gt: cursor } },
      having: { points: { _sum: { gt: 0 } } },
      orderBy: { orderId: 'asc' },
      take: 100,
    })
    const ids = totals.flatMap(row => row.orderId === null ? [] : [row.orderId])
    if (!ids.length) break
    count += await reader.order.count({
      where: { id: { in: ids }, userId, status: { in: ['PAID', 'COMPLETED'] } },
    })
    if (ids.length < 100) break
    cursor = ids[ids.length - 1]
  }
  return Math.min(count, cap)
}

export async function hasEligibleClubPurchase(reader: Prisma.TransactionClient, userId: number) {
  return (await countEligibleClubPurchases(reader, userId, 1)) === 1
}
async function progressFor(reader: Prisma.TransactionClient, userId: number, rule: MissionRule, now: Date) {
  const period = missionPeriod(rule.id, now)
  const since = new Date(Math.max(+period.earliestUtc, Date.parse(rule.enabledSince)))
  const createdAt = { gte: since, lte: now }
  const { activity } = missionSlots[rule.id]
  if (activity === 'journal-comment') {
    const { countMissionArticles } = await import('@/modules/journal/server/member-comments')
    return countMissionArticles(reader, userId, { since, now, start: period.start, next: period.next, target: rule.target })
  }
  if (activity === 'visit') {
    const prefix = `visit:${userId}:`
    return reader.loyaltyEntry.count({
      where: {
        userId, kind: 'BONUS', points: { gt: 0 }, createdAt,
        idempotencyKey: { startsWith: prefix, gte: prefix + period.start, lt: prefix + period.next },
      },
    })
  }
  const reviews = await reader.productReview.findMany({
    where: {
      userId, status: 'APPROVED', createdAt,
      product: { active: true, approval: 'APPROVED', access: 'PUBLIC', audienceGroups: '' },
    },
    select: { createdAt: true, productId: true },
  })
  let count = 0
  for (const row of reviews) {
    const day = tehranDay(row.createdAt)
    if (day < period.start || day >= period.next) continue
    if ((await eligibleProductOrderIds(userId, row.productId, false, undefined, reader)).length) count++
    if (count >= rule.target) break
  }
  return count
}

export async function clubMissions(userId: number, now = new Date()): Promise<ClubMission[]> {
  const settings = await getMissionSettings()
  const active = settings.rules.filter(rule => rule.enabled)
  if (!active.length) return []
  const eligible = await hasEligibleClubPurchase(db, userId)
  return Promise.all(active.map(async rule => {
    const { start, next } = missionPeriod(rule.id, now)
    const [claim, progress] = await Promise.all([
      db.loyaltyEntry.findUnique({ where: { idempotencyKey: claimKey(userId, rule.id, start) }, select: { points: true } }),
      eligible ? progressFor(db, userId, rule, now) : 0,
    ])
    return {
      id: rule.id, title: rule.title, points: claim?.points ?? rule.points, target: rule.target,
      version: settings.version, periodStart: start, nextPeriodStart: next,
      progress: claim ? rule.target : Math.min(progress, rule.target), eligible, claimed: !!claim,
    }
  }))
}

export async function claimClubMission(userId: number, input: { id?: unknown; version?: unknown; periodStart?: unknown },
  checkAuthority: (tx: Prisma.TransactionClient) => Promise<boolean>) {
  const { id, version, periodStart } = input
  if (!isMissionId(id)) throw new MarketingError('مأموریت معتبر نیست')
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async tx => {
        const now = new Date()
        const [allowed, club, settings] = await Promise.all([
          checkAuthority(tx), getLoyaltySettings(tx), getMissionSettings(tx),
        ])
        if (!allowed || !club.enabled) throw new MarketingError('دسترسی به مأموریت فعال نیست', 403)
        const period = missionPeriod(id, now)
        const rule = settings.rules.find(row => row.id === id && row.enabled)
        if (!rule || version !== settings.version || periodStart !== period.start) throw settingsChanged()
        const key = claimKey(userId, id, period.start)
        if (await tx.loyaltyEntry.findUnique({ where: { idempotencyKey: key }, select: { id: true } })) {
          return { claimed: false, points: 0 }
        }
        if (!await hasEligibleClubPurchase(tx, userId) || await progressFor(tx, userId, rule, now) < rule.target) {
          throw new MarketingError('شرایط این مأموریت هنوز کامل نشده است', 409, 'MISSION_INCOMPLETE')
        }
        const entry = await recordPoints(tx, userId, rule.points, 'BONUS', key, 'مأموریت باشگاه · ' + rule.title)
        return { claimed: true, points: entry.points }
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      const code = (error as { code?: string } | null)?.code
      if (attempt >= 4 || (code !== 'P2034' && code !== 'P2002')) throw error
    }
  }
}
