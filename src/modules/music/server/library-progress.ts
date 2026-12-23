import { isModuleEnabled } from '@/extensions/server/modules'
import { continueListening, listeningHistoryCount, listeningSectionOpen } from './listening-history'

export async function libraryMusicProgress(userId: number) {
  if (!await isModuleEnabled('music') || !await listeningSectionOpen(userId)) return null
  const [historyCount, items] = await Promise.all([listeningHistoryCount(userId), continueListening(userId, 4)])
  return { historyCount, items }
}
