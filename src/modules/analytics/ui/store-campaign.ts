import { storeCampaignTag } from '../domain/store-campaign'

const KEY = 'mobocom.store.campaign'
const LIFETIME_MS = 30 * 60_000
const optedOut = () => navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true

export function rememberStoreCampaign(params: URLSearchParams) {
  if (optedOut()) return
  const tag = storeCampaignTag(`${params.get('utm_source') ?? ''}:${params.get('utm_campaign') ?? ''}`)
  if (!tag) return
  try { sessionStorage.setItem(KEY, JSON.stringify({ tag, until: Date.now() + LIFETIME_MS })) } catch { /* unavailable storage */ }
}

export function currentStoreCampaign(): string | undefined {
  try {
    if (optedOut()) return
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (typeof stored?.until === 'number' && stored.until > Date.now()) return storeCampaignTag(stored.tag) ?? undefined
    sessionStorage.removeItem(KEY)
  } catch { /* attribution is optional */ }
}
