import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { DEMAND_SECTIONS, DemandError } from '@/modules/support/domain/demand'
import { demandManager } from '@/modules/support/server/demand'
import { requirePerm } from '@/modules/identity/server/access'
import {
  isSearchDemandLocale, isSearchDemandType, SEARCH_DEMAND_PREFIX, SEARCH_DEMAND_SECTIONS,
  safeSearchDemandQuery, type SearchDemandSignal,
} from '@/modules/analytics/domain/search-demand'
import { lastDays } from '@/shared/time/day'

async function searchRecommendations(first: string, last: string, sections: readonly string[], canViewPages: boolean) {
  const allowed = ['all', ...Object.entries(SEARCH_DEMAND_SECTIONS).filter(([, section]) => sections.includes(section)).map(([type]) => type)]
  if (canViewPages) allowed.push('page')
  const rows = await db.$queryRaw<{
    value: string; locale: string; type: string; empty: number; few: number; total: number;
  }[]>`
    WITH counts AS (
      SELECT value, split_part(dim, ':', 2) AS locale, split_part(dim, ':', 3) AS type,
        SUM(CASE WHEN split_part(dim, ':', 4) = 'empty' THEN count ELSE 0 END)::int AS empty,
        SUM(CASE WHEN split_part(dim, ':', 4) = 'few' THEN count ELSE 0 END)::int AS few,
        SUM(count)::int AS total
      FROM "AnalyticsDimension"
      WHERE dim LIKE ${SEARCH_DEMAND_PREFIX + '%'} AND day BETWEEN ${first} AND ${last}
        AND split_part(dim, ':', 3) IN (${Prisma.join(allowed)})
        AND split_part(dim, ':', 4) IN ('empty', 'few', 'enough')
      GROUP BY value, locale, type
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (
        PARTITION BY CASE WHEN type IN ('all', 'product') THEN type ELSE 'content' END
        ORDER BY empty + few DESC, empty DESC, value, locale, type
      ) AS place
      FROM counts
      WHERE empty + few >= 3 AND empty + few > total - (empty + few)
    )
    SELECT value, locale, type, empty, few, total FROM ranked
    WHERE place <= 20 ORDER BY place, value, locale, type
  `
  const review: SearchDemandSignal[] = [], production: SearchDemandSignal[] = [], supply: SearchDemandSignal[] = []
  for (const row of rows) {
    if (!isSearchDemandType(row.type) || !isSearchDemandLocale(row.locale) || safeSearchDemandQuery(row.value) !== row.value) continue
    const list = row.type === 'all' ? review : row.type === 'product' ? supply : production
    list.push({ ...row, type: row.type, locale: row.locale })
  }
  return {
    review, production, supply,
    canViewSupply: allowed.includes('product'),
    canViewProduction: allowed.some(type => type !== 'all' && type !== 'product'),
  }
}

/** Search occurrences and actual supporters measure different populations. */
export async function demandPriority(req: NextRequest, days: number, now = new Date()) {
  const [first, ...remainingDays] = lastDays(days, now)
  const last = remainingDays.at(-1) ?? first
  const [supportEnabled, pagesManager, ...scopeOwners] = await Promise.all([
    isModuleEnabled('support'),
    requirePerm(req, 'cms.pages'),
    ...DEMAND_SECTIONS.map(async section => {
      try { await demandManager(req, section.id); return section.id }
      catch (error) {
        if (error instanceof DemandError && (error.status === 403 || error.status === 404)) return null
        throw error
      }
    }),
  ])
  const sections = scopeOwners.filter(section => section !== null)
  const allowed = supportEnabled ? sections : []
  const [searches, requests, recommendations] = await Promise.all([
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
    searchRecommendations(first, last, sections, !!pagesManager),
  ])
  return { searches, requests, canViewRequests: allowed.length > 0, recommendations }
}
