import { ITEM_TYPES } from '@/modules/content/domain/items'
import {
  isTranslationKind, isTranslationLocale, publicationAlternates, type TranslationLocale,
} from '@/modules/content/domain/publication-locales'
import { catalogType } from '@/modules/content/server/translations/catalog'
import { catalogSitemapRows, nextCatalogSitemapId } from '@/modules/content/server/translations/catalog-sitemap'
import {
  documentSitemapRows, nextDocumentSitemapId, publishedIndexes,
} from '@/modules/content/server/translations/public'
import { toPublicPath } from '@/platform/routing/aliases'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { siteBase } from '@/modules/site/server/seo'
import { formSitemapRows, nextFormSitemapId } from '@/modules/forms/server/localization-sitemap'

const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
const declaration = '<?xml version="1.0" encoding="UTF-8"?>'
const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'no-store' }
const span = 250
const maxId = 2147483647
const groups = ['pages', 'posts', 'forms', ...ITEM_TYPES.filter(catalogType)] as const
type Group = typeof groups[number]
type Entry = { path: string; defaultPath: string; links: Record<string, string>; updatedAt?: Date }

export function editionSitemapPath(locale: TranslationLocale) {
  return '/' + locale + '/sitemap.xml'
}

function xml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function sitemapDocument(name: 'sitemapindex' | 'urlset', items: string[]) {
  const xhtml = name === 'urlset' ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''
  return new Response(`${declaration}\n<${name} xmlns="${namespace}"${xhtml}>\n${items.join('\n')}\n</${name}>\n`, { headers })
}

function serializeEntry(entry: Entry, base: string) {
  const loc = (path: string) => xml(new URL(path, base).href)
  const alternatives = Object.entries(publicationAlternates(toPublicPath(entry.defaultPath), entry.links) ?? {})
    .map(([language, path]) => `<xhtml:link rel="alternate" hreflang="${xml(language)}" href="${loc(path)}"/>`)
  const date = entry.updatedAt ? `<lastmod>${entry.updatedAt.toISOString()}</lastmod>` : ''
  return `<url><loc>${loc(entry.path)}</loc>${date}${alternatives.join('')}</url>`
}

function shardEntries(locale: TranslationLocale, group: Group, after: number) {
  const through = Math.min(after + span, maxId)
  if (group === 'forms') return formSitemapRows(locale, after, through)
  return isTranslationKind(group)
    ? documentSitemapRows(locale, group, after, through)
    : catalogSitemapRows(locale, group, after, through)
}

async function groupParts(base: string, locale: TranslationLocale, group: Group) {
  const parts: string[] = []
  let through = 0
  while (through < maxId) {
    const next = group === 'forms' ? await nextFormSitemapId(locale, through) : isTranslationKind(group)
      ? await nextDocumentSitemapId(locale, group, through)
      : await nextCatalogSitemapId(locale, group, through)
    if (next === null) break
    const after = Math.floor((next - 1) / span) * span
    parts.push(partUrl(base, locale, group, after))
    through = after + span
  }
  return parts
}

function partUrl(base: string, locale: TranslationLocale, group: Group | 'index', after?: number) {
  const url = new URL(editionSitemapPath(locale), base)
  url.searchParams.set('part', group)
  if (after !== undefined) url.searchParams.set('after', String(after))
  return url.href
}

async function indexPages(locale: TranslationLocale): Promise<Entry[]> {
  const [homes, magazine] = await Promise.all([publishedIndexes(), publishedIndexes(true)])
  return [
    ...(homes[locale] ? [{ path: homes[locale], defaultPath: '/', links: homes }] : []),
    ...(magazine[locale] ? [{ path: magazine[locale], defaultPath: toPublicPath('/blog'), links: magazine }] : []),
  ]
}

function missing() {
  return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } })
}

export async function localizedSitemap(request: Request, locale: string) {
  if (!isTranslationLocale(locale)) return missing()
  const query = new URL(request.url).searchParams
  const keys = [...query.keys()]
  if (new Set(keys).size !== keys.length || keys.some(key => key !== 'part' && key !== 'after')) return missing()
  const part = query.get('part')
  const rawAfter = query.get('after')
  const group = groups.find(kind => kind === part)
  const after = rawAfter !== null && /^(0|[1-9]\d{0,9})$/.test(rawAfter) ? Number(rawAfter) : -1
  if (group ? after < 0 || after >= maxId || after % span !== 0 : rawAfter !== null || (part !== null && part !== 'index')) {
    return missing()
  }

  try {
    const [base] = await Promise.all([siteBase(), loadRouteAliases()])
    const address = new URL(base)
    if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password) {
      throw new Error('Invalid public sitemap origin')
    }
    if (part === 'index' || group) {
      const entries = group ? await shardEntries(locale, group, after) : await indexPages(locale)
      return entries.length ? sitemapDocument('urlset', entries.map(entry => serializeEntry(entry, base))) : missing()
    }

    const parts: string[] = []
    if ((await indexPages(locale)).length) parts.push(partUrl(base, locale, 'index'))
    for (const kind of groups) parts.push(...await groupParts(base, locale, kind))
    return parts.length ? sitemapDocument('sitemapindex', parts.map(url => `<sitemap><loc>${xml(url)}</loc></sitemap>`)) : missing()
  } catch {
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '60' } })
  }
}
