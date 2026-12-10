import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { DEMAND_SECTIONS, DemandError } from '@/modules/support/domain/demand'
import { demandManager } from '@/modules/support/server/demand'
import { lastDays } from '@/shared/time/day'

/** Search occurrences and actual supporters measure different populations. */
export async function demandPriority(req: NextRequest, days: number, now = new Date()) {
  const [first, ...remainingDays] = lastDays(days, now)
  const last = remainingDays.at(-1) ?? first
  const allowed = await isModuleEnabled('support') ? (await Promise.all(DEMAND_SECTIONS.map(async section => {
    try { await demandManager(req, section.id); return section.id }
    catch (error) {
      if (error instanceof DemandError && (error.status === 403 || error.status === 404)) return null
      throw error
    }
  }))).filter(section => section !== null) : []
  const [searches, requests] = await Promise.all([
    db.$queryRaw<{ value: string; count: number }[]>`
      SELECT value, SUM(count)::int AS count FROM "AnalyticsDimension"
      WHERE dim = 'search-empty' AND day BETWEEN ${first} AND ${last}
        AND value NOT LIKE '%@%' AND value NOT LIKE '%://%' AND value !~ '[0-9۰-۹٠-٩]{6,}'
      GROUP BY value HAVING SUM(count) >= 3 ORDER BY count DESC, value LIMIT 20
    `,
    allowed.length ? db.$queryRaw<{ id: number; section: string; title: string; count: number }[]>`
      SELECT d.id, d.section, d.title, COUNT(s."userId")::int AS count
      FROM "ContentDemand" d JOIN "ContentDemandSupporter" s ON s."demandId" = d.id
      WHERE d.section IN (${Prisma.join(allowed)}) AND d.status IN ('OPEN', 'REVIEWING')
      GROUP BY d.id ORDER BY count DESC, d.id DESC LIMIT 20
    ` : Promise.resolve([]),
  ])
  return { searches, requests, canViewRequests: allowed.length > 0 }
}
