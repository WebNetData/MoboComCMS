import type { Prisma } from '@prisma/client'
import { recordMilestone } from '@/modules/automation/server/milestones'
import { normalizePersian } from '@/shared/text/persian'
import { catalogBodyText } from './catalog-search-text'

export function catalogLiveCopy(copy: { title: string; summary: string; body: string }, sourceHash: string, actorId: number) {
  return {
    liveHash: sourceHash,
    liveTitle: copy.title,
    liveSummary: copy.summary,
    liveBody: copy.body,
    liveSearchText: normalizePersian(catalogBodyText(copy.body)),
    publishedAt: new Date(),
    publishedBy: actorId,
  }
}

export function recordCatalogPublication(tx: Prisma.TransactionClient, key: { type: string; itemId: number; locale: string }, previousVersion: number) {
  const { type, itemId, locale } = key
  return recordMilestone(tx, {
    name: 'catalog.published',
    id: [type, itemId, locale, previousVersion].join(':'),
    facts: { type, locale },
  })
}
