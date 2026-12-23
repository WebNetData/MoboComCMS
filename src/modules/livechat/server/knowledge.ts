import { searchSite } from '@/modules/search/server/search'
import { itemCards } from '@/modules/content/server/registry'
import { isItemType, itemKey, type ItemType } from '@/modules/content/domain/items'
import { publishedPageText } from '@/modules/site/server/public-pages'
import { supportPageSlugs } from '../domain/knowledge-config'
import { policyPassages, supportPath, type KnowledgeSettings, type SupportSource, type SupportSourceType } from '../domain/knowledge'

export async function supportSources(query: string, policy: string, settings: KnowledgeSettings): Promise<SupportSource[]> {
  const sources: SupportSource[] = [{ id: 1, title: 'راهنمای بخش‌های موبوکام', href: '', text: 'سفارش‌ها /dashboard/orders، تیکت /dashboard/tickets، خدمات /dashboard/services، کیف پول /dashboard/wallet. برای قیمت و موجودی به صفحهٔ جاری محصول مراجعه کنید؛ این راهنما سند قیمت یا موجودی نیست.' }]
  for (const passage of policyPassages(policy, query)) sources.push({ id: sources.length + 1, title: 'راهنمای پشتیبانی سایت', href: '', text: passage })
  if (!settings.enabled) return sources
  const slugs = supportPageSlugs(settings.pagePaths)
  const pages = await publishedPageText(slugs)
  let used = 0
  for (const slug of slugs) {
    const page = pages.find(row => row.slug === slug)
    if (!page || !supportPath(page.href)) continue
    const passages = policyPassages(`${page.title}\n${page.text}`, query)
    if (!passages.length) continue
    sources.push({ id: sources.length + 1, title: page.title.slice(0, 120), href: page.href, text: passages.join('\n').slice(0, 1100), page: { id: page.id, slug }, updatedAt: page.updatedAt.toISOString() })
    if (++used >= settings.maxSources) return sources
  }
  if (!settings.types.length) return sources
  const found = await searchSite({ q: query.slice(0, 100), log: false, suggestion: true })
  const refs = found.hits.flatMap(hit => isItemType(hit.type) && hit.access === 'PUBLIC' && settings.types.includes(hit.type as SupportSourceType)
    ? [{ type: hit.type, id: hit.id }] : []).slice(0, 12)
  // Reload current cards: a stale indexed snippet is never sent to the assistant.
  const cards = await itemCards(refs)
  for (const ref of refs) {
    const card = cards.get(itemKey(ref))
    if (!card || card.access !== 'PUBLIC' || !supportPath(card.url) || !settings.types.includes(card.type as SupportSourceType)) continue
    sources.push({ id: sources.length + 1, title: card.title.slice(0, 120), href: card.url, text: `${card.title}\n${card.subtitle}\n${card.summary}`.slice(0, 1100), ref: { type: ref.type as SupportSourceType, id: ref.id }, updatedAt: card.updatedAt.toISOString() })
    if (++used >= settings.maxSources) break
  }
  return sources
}

export async function sourcesStillPublic(sources: SupportSource[]) {
  const linkedPages = sources.filter(source => source.page)
  if (linkedPages.length) {
    const pages = await publishedPageText(linkedPages.map(source => source.page!.slug))
    if (!linkedPages.every(source => pages.some(page => page.id === source.page!.id && page.href === source.href && page.updatedAt.toISOString() === source.updatedAt))) return false
  }
  const referenced = sources.filter(s => s.ref)
  if (!referenced.length) return true
  const cards = await itemCards(referenced.map(s => ({ type: s.ref!.type as ItemType, id: s.ref!.id })))
  return referenced.every(source => { const card = cards.get(itemKey(source.ref!)); return card?.access === 'PUBLIC' && card.url === source.href && `${card.title}\n${card.subtitle}\n${card.summary}`.slice(0, 1100) === source.text })
}
