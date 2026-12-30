import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'

/** Public rules and previews use an open, enabled catalog for each qualifying work. */
export async function studioSources(reviews: boolean, reader?: Prisma.TransactionClient) {
  const [closed, games, software, archive] = await Promise.all([
    closedSectionPlugins(reader), isModuleEnabled('games', reader), isModuleEnabled('software', reader),
    !reviews || isModuleEnabled('reviews', reader),
  ])
  return { games: archive && games && !closed.has('games'), software: archive && software && !closed.has('software') }
}
