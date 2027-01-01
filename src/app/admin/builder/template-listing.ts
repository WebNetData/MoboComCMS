import type { BuilderDoc } from '@/modules/site/domain/builder'

// Template selectors on the same page share one in-flight request.
export type TemplateListing = {
  bundled?: { id: string; fa: string; en: string; doc?: BuilderDoc }[]
  mine?: { id: string; name: string; nameEn?: string; kind?: string; doc?: BuilderDoc }[]
}
export type PageTemplateListing = { pageId: string; data: TemplateListing | null } | null
const listings = new Map<string, Promise<TemplateListing | null>>()
export function templateListing(pageId: string) {
  const existing = listings.get(pageId)
  if (existing) return existing
  const request = fetch(`/api/admin/builder/templates?pageId=${encodeURIComponent(pageId)}`, { cache: 'no-store' })
    .then((response): Promise<TemplateListing> | null => response.ok ? response.json() : null)
    .finally(() => { if (listings.get(pageId) === request) listings.delete(pageId) })
  listings.set(pageId, request)
  return request
}

const subscribers = new Set<() => void>()
export function refreshTemplateListings() {
  listings.clear()
  subscribers.forEach(refresh => refresh())
}

export function watchTemplateListing(pageId: string, receive: (listing: NonNullable<PageTemplateListing>) => void) {
  let generation = 0
  const refresh = () => {
    const current = ++generation
    void templateListing(pageId).catch(() => null).then(data => {
      if (current === generation) receive({ pageId, data })
    })
  }
  subscribers.add(refresh)
  refresh()
  return () => { generation++; subscribers.delete(refresh) }
}
