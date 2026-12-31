import { cache } from 'react'
import { getViewer } from '@/modules/membership/server/membership'
import type { DisplayAudience } from '../domain/builder-visibility'

// Each server render gets its own sample. Never modify the session, VIP state or
// the viewer passed to native content, feeds or authorization checks.
const sample = cache((): { audience?: DisplayAudience; at?: number } => ({}))

/** Only the authorized preview can move the presentation clock. An array,
 * offset, normalized invalid calendar date or partial timestamp is ignored. */
export function setPreviewTime(value: unknown) {
  const time = typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value ? value : ''
  sample().at = time ? Date.parse(time) : undefined
  return time
}

export function builderDisplayTime() {
  return sample().at ?? Date.now()
}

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
