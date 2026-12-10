export function storeCampaignTag(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 81) return null
  const tag = value.toLowerCase()
  return /^[a-z0-9][a-z0-9_-]{0,31}:[a-z0-9][a-z0-9_-]{0,47}$/.test(tag) && !/\s/.test(tag) ? tag : null
}
