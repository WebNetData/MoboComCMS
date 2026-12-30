import { cache } from 'react'
import { isModuleEnabled } from '@/extensions/server/modules'
import { getViewer } from '@/modules/membership/server/membership'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { userOpensSection } from '@/modules/account/server/section-access'
import { studioSources } from '@/modules/studios/server/visibility'

/** The shared URL has no single catalog guard. A preview always uses guest visibility. */
export const studioCatalogs = cache(async (preview: boolean) => {
  if (preview) return studioSources(false)
  const { userId } = await getViewer()
  const available = async (id: 'games' | 'software') => {
    const [enabled, closed, accessible] = await Promise.all([
      isModuleEnabled(id), sectionClosedFor(id, userId), userOpensSection(id, userId),
    ])
    return enabled && !closed && accessible
  }
  const [games, software] = await Promise.all([available('games'), available('software')])
  return { games, software }
})
