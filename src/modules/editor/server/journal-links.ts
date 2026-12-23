import { ITEM_LABEL, ITEM_TYPES } from '@/modules/content/domain/items'
import { searchItemCards } from '@/modules/content/server/registry'
import { safeLinkHref } from '@/modules/editor/domain/rich-text'
import type { WritingLink } from '@/modules/editor/domain/writing-links'
import { searchPublishedPageLinks } from '@/modules/site/server/public-pages'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { toPublicPath } from '@/platform/routing/aliases'
import { relevance, searchableText, searchTokens } from '@/shared/text/persian'

export async function journalWritingLinks(query: string, postId: number): Promise<WritingLink[]> {
  const tokens = searchTokens(query)
  if (!tokens.length) return []
  await loadRouteAliases()
  const [items, pages] = await Promise.all([
    searchItemCards(query, ITEM_TYPES, 40),
    searchPublishedPageLinks(query, 8),
  ])
  const candidates = [
    ...items.filter(item => item.access === 'PUBLIC' && !(item.type === 'post' && item.id === postId))
      .map(item => ({ title: item.title, href: toPublicPath(item.url), section: ITEM_LABEL[item.type].one })),
    ...pages.map(page => ({ title: page.title, href: page.href, section: 'برگه' })),
  ]
  const seen = new Set<string>()
  return candidates.sort((left, right) =>
    relevance(tokens, right.title, searchableText(right.title, right.href))
    - relevance(tokens, left.title, searchableText(left.title, left.href)),
  ).filter(({ href, title }) => {
    if (!title.trim() || !href.startsWith('/') || href.startsWith('//') || !safeLinkHref(href) || seen.has(href)) return false
    seen.add(href)
    return true
  }).slice(0, 8)
}
