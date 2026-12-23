import { isModuleEnabled } from '@/extensions/server/modules'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { userOpensSection } from '@/modules/account/server/section-access'
import { continueWatching, watchHistoryCount } from './progress'

export async function libraryCinemaProgress(userId: number) {
  if (!await isModuleEnabled('cinema')) return null

  const [sectionOpen, underMaintenance] = await Promise.all([
    userOpensSection('cinema', userId),
    sectionClosedFor('cinema', userId),
  ])
  if (!sectionOpen || underMaintenance) return null

  const [historyCount, items] = await Promise.all([
    watchHistoryCount(userId),
    continueWatching(userId, 4),
  ])
  return { historyCount, items }
}
