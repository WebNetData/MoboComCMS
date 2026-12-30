import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'

/** The joint directory has a maintenance switch but no plugin of its own. */
export async function profileSources(reader?: Prisma.TransactionClient) {
  const [closed, cinema, music] = await Promise.all([
    closedSectionPlugins(reader), isModuleEnabled('cinema', reader), isModuleEnabled('music', reader),
  ])
  return {
    cinema: cinema && !closed.has('celebrities') && !closed.has('cinema'),
    music: music && !closed.has('celebrities') && !closed.has('music'),
  }
}
