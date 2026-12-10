export function storeCampaignTag(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 81) return null
  const tag = value.toLowerCase()
  return /^[a-z0-9][a-z0-9_-]{0,31}:[a-z0-9][a-z0-9_-]{0,47}$/.test(tag) && !/\s/.test(tag) ? tag : null
}

const adCampaignSource = (placement: boolean) => placement ? 'mobocom-ads' : 'mobocom-ads-link'
export const adCampaignTag = (id: number, placement = true) => `${adCampaignSource(placement)}:c${id}`

export function taggedAdLink(value: string, origin: string, id: number, placement = false): string | null {
  if (!Number.isSafeInteger(id) || id < 1 || !value || value.length > 2000) return null
  try {
    const url = new URL(value, origin)
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || url.username || url.password ||
      /^\/(?:api|admin|dashboard)(?:\/|$)/i.test(decodeURIComponent(url.pathname))) return null
    url.searchParams.set('utm_source', adCampaignSource(placement))
    url.searchParams.set('utm_campaign', `c${id}`)
    return url.toString()
  } catch { return null }
}
