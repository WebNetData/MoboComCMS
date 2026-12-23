import { tehranDay } from '@/shared/time/day'

export const missionSlots = {
  'daily-visit': { activity: 'visit', period: 'daily', maxTarget: 1 },
  'weekly-visit': { activity: 'visit', period: 'weekly', maxTarget: 7 },
  'daily-review': { activity: 'review', period: 'daily', maxTarget: 5 },
  'weekly-review': { activity: 'review', period: 'weekly', maxTarget: 20 },
  'daily-journal-comment': { activity: 'journal-comment', period: 'daily', maxTarget: 5 },
  'weekly-journal-comment': { activity: 'journal-comment', period: 'weekly', maxTarget: 20 },
} as const

export type ClubMissionId = keyof typeof missionSlots
export const missionIds = Object.keys(missionSlots) as ClubMissionId[]
export const isMissionId = (value: unknown): value is ClubMissionId => typeof value === 'string' && Object.hasOwn(missionSlots, value)
export const missionPointLimit = 1000

export type MissionInput = { id: ClubMissionId; enabled: boolean; title: string; target: number; points: number }
export type MissionRule = MissionInput & { enabledSince: string }
export type MissionSettings = { version: number; rules: MissionRule[] }
export type ClubMission = Omit<MissionInput, 'enabled'> & {
  version: number
  periodStart: string
  nextPeriodStart: string
  progress: number
  eligible: boolean
  claimed: boolean
}

export function missionPeriod(id: ClubMissionId, now: Date) {
  const day = new Date(tehranDay(now) + 'T00:00:00.000Z')
  const weekly = missionSlots[id].period === 'weekly'
  if (weekly) day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 1) % 7)
  const start = day.toISOString().slice(0, 10)
  const dayMs = 86_400_000
  return {
    start,
    next: new Date(+day + (weekly ? 7 : 1) * dayMs).toISOString().slice(0, 10),
    earliestUtc: new Date(+day - dayMs),
  }
}

export function missionInputs(value: unknown): MissionInput[] | null {
  if (!Array.isArray(value) || value.length > missionIds.length) return null
  const seen = new Set<ClubMissionId>()
  const rules: MissionInput[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null
    const { id, enabled, title, target, points } = item as Record<string, unknown>
    if (!isMissionId(id) || seen.has(id) || typeof enabled !== 'boolean' ||
        typeof title !== 'string' || !title.trim() || title.length > 80 || /[<>\u0000-\u001f]/.test(title) ||
        typeof target !== 'number' || !Number.isInteger(target) || target < 1 || target > missionSlots[id].maxTarget ||
        typeof points !== 'number' || !Number.isInteger(points) || points < 1 || points > missionPointLimit) return null
    seen.add(id)
    rules.push({ id, title: title.trim(), enabled, points, target })
  }
  return rules
}
