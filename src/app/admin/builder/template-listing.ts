import type { BuilderDoc } from '@/modules/site/domain/builder'

// Template selectors on the same page share one in-flight request.
export type TemplateListing = {
  bundled?: { id: string; fa: string; en: string; doc?: BuilderDoc }[]
  mine?: { id: string; name: string; nameEn?: string; kind?: string; doc?: BuilderDoc }[]
}
export type PageTemplateListing = { pageId: string; data: TemplateListing | null } | null
const listings = new Map<string, Promise<TemplateListing | null>>()
export function templateListing(pageId: string) {
  const request = listings.get(pageId) || fetch(`/api/admin/builder/templates?pageId=${encodeURIComponent(pageId)}`, { cache: 'no-store' })
    .then((response): Promise<TemplateListing> | null => response.ok ? response.json() : null)
    .finally(() => listings.delete(pageId))
  listings.set(pageId, request)
  return request
}
