import { cache } from 'react'
import { getViewer } from '@/modules/membership/server/membership'
import type { DisplayAudience } from '../domain/builder-visibility'

// Each server render gets its own sample. Never modify the session, VIP state or
// the viewer passed to native content, feeds or authorization checks.
const sample = cache((): { audience?: DisplayAudience } => ({}))

/** Called only by the authenticated preview route after its page-specific guard. */
export function setPreviewAudience(value: unknown) {
  const audience = value === 'guest' || value === 'logged-in' || value === 'member' ? value : undefined
  sample().audience = audience
  return audience
}

export async function builderAudience(): Promise<DisplayAudience> {
  // Include published chrome in a preview even when its editor controls are off.
  const choice = sample().audience
  if (choice) return choice
  const viewer = await getViewer()
  if (!viewer.userId) return 'guest'
  return viewer.member ? 'member' : 'logged-in'
}
