import sanitizeHtml from 'sanitize-html'
import { db } from '@/platform/database/prisma'
import { toInternalPath } from '@/platform/routing/aliases'
import { siteBase } from '@/modules/site/server/seo'
import { auditContent } from '@/modules/seo/domain/seo'
import { plainText } from '@/shared/text/plain'
import { isModuleEnabled } from '@/extensions/server/modules'
import { isPublicProduct } from '@/modules/catalog/domain/product-publication'
import { loadRoutingState, publicAliasDecision, publicRouteAliases } from '@/modules/site/server/routes'
import { matchPermalink, permalinkPath } from '@/shared/routing/permalinks'

const LABELS = {
  'description-missing': 'توضیح متای اختصاصی در متن ثبت نشده', 'description-short': 'توضیح متای کوتاه', 'description-long': 'توضیح متای بلند', 'title-long': 'عنوان بلند', 'title-duplicate': 'عنوان تکراری در این صف',
  'link-missing': 'لینک داخلیِ ناموجود', 'link-private': 'مقصد داخلی در زمان انتشار عمومی نیست', 'link-manual': 'لینک نیازمند بررسی دستی',
  'link-redirect': 'پیوند به نشانی قدیمی', 'link-redirect-chain': 'پیوند با چند تغییر مسیر',
  'image-alt': 'تصویر با متن جایگزین خالی', 'image-archived': 'رسانهٔ بایگانی‌شده', 'body-bounded': 'بخشی از پیوندها یا رسانه‌ها نیازمند مرور دستی است',
} as const
type Key = keyof typeof LABELS
type Finding = { key: Key; label: string; targets?: string[]; redirects?: string[][] }
type Publication = { id: number; path: string; kind: 'post' | 'page' | 'product'; title: string; cover: string; excerpt: string; content: string; publishedAt: Date }
const MAX_BYTES = 192_000
const MAX_LINKS = 24

function inspectBody(post: Pick<Publication, 'content' | 'cover'>) {
  const links = new Set<string>(), images = new Set<string>(post.cover ? [post.cover] : [])
  let blankAlt = false
  sanitizeHtml(post.content.slice(0, MAX_BYTES), {
    allowedTags: ['a', 'img'],
    transformTags: {
      a(tagName, attribs) {
        if (attribs.href && !attribs.href.startsWith('#')) links.add(attribs.href)
        return { tagName, attribs }
      },
      img(tagName, attribs) {
        if (attribs.src) images.add(attribs.src)
        if (!attribs.alt?.trim() && attribs.role !== 'presentation' && attribs['aria-hidden'] !== 'true') blankAlt = true
        return { tagName, attribs }
      },
    },
  })
  return { links: [...links].slice(0, MAX_LINKS), images: [...images].slice(0, MAX_LINKS), blankAlt,
    bounded: post.content.length > MAX_BYTES || links.size > MAX_LINKS || images.size > MAX_LINKS }
}

export function publicationBodyLinks(content: string) {
  return inspectBody({ content, cover: '' }).links
}

function localUrl(value: string, origin: string, sourcePath?: string) {
  const href = value.trim()
  if (!href || /^[?#]/.test(href) || (!sourcePath && !href.startsWith('/') && !/^https?:\/\//i.test(href))) return null
  try {
    const url = new URL(href, sourcePath ? new URL(sourcePath, origin) : origin)
    return url.origin === origin ? decodeURIComponent(url.pathname) : null
  } catch { return null }
}

function internalTarget(value: string, origin: string, sourcePath?: string) {
  const path = localUrl(value, origin, sourcePath)
  if (!path) return null
  const match = /^\/(blog|p|products)\/([^/]+)\/?$/.exec(toInternalPath(path))
  return match ? { key: `${match[1]}/${match[2]}`, type: match[1], slug: match[2] } : null
}

type Routing = Awaited<ReturnType<typeof loadRoutingState>>

function auditTarget(value: string, origin: string, sourcePath: string, routing: Routing, allowTrailingSlash = false) {
  const href = value.trim()
  if (!href || /^[?#]/.test(href)) return null
  let url: URL
  try { url = new URL(href, new URL(sourcePath, origin)) } catch { return null }
  if (url.origin !== origin || url.username || url.password) return null
  const aliases = publicRouteAliases(routing.aliases)
  let path = allowTrailingSlash && url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname
  const redirects = [path]
  for (let hop = 0; hop < 6; hop++) {
    const match = matchPermalink(path, routing.permalinks, aliases)
    if (match && (match.kind === 'page' || match.kind === 'post' || match.kind === 'product')) {
      const canonical = permalinkPath(match.kind, match.slug, {}, routing.permalinks, aliases)
      const type = match.kind === 'page' ? 'p' : match.kind === 'post' ? 'blog' : 'products'
      if (canonical !== path) redirects.push(canonical)
      return { key: type + '/' + match.slug, type, slug: match.slug, redirects }
    }
    const alias = publicAliasDecision(path, routing)
    if (alias?.kind !== 'redirect' || redirects.includes(alias.path)) return null
    path = alias.path
    redirects.push(path)
  }
  return null
}

type InboundSource = Pick<Publication, 'path' | 'content'> & {
  kind: Publication['kind'] | 'catalog'
  originalPath?: string
  renderedLinks?: string[]
  bounded?: boolean
}

function inspectInboundTargets(sources: InboundSource[], navigation: string[],
  classify: (href: string, sourcePath?: string) => string | undefined, selfPath: (source: InboundSource) => string | undefined) {
  const linkedTargets = new Set<string>()
  const addLink = (href: string, sourceSlug?: string, sourcePath?: string) => {
    const target = classify(href, sourcePath)
    if (target && target !== sourceSlug) linkedTargets.add(target)
  }
  for (const href of navigation) addLink(href)
  let boundedBodies = 0
  for (const source of sources) {
    const path = selfPath(source)
    const self = path ? classify(path) : undefined
    const body = source.renderedLinks ? { links: source.renderedLinks, bounded: source.bounded }
      : inspectBody({ content: source.content, cover: '' })
    for (const href of body.links) addLink(href, self, source.path)
    if (body.bounded) boundedBodies++
  }
  return { linkedTargets, boundedBodies }
}

export function inspectInboundPageLinks(sources: InboundSource[], navigation: string[], origin: string, routing?: Routing) {
  const classify = (href: string, sourcePath?: string) => {
    if (!sourcePath && !localUrl(href, origin)) return undefined
    const target = routing ? auditTarget(href, origin, sourcePath ?? '/', routing, true) : internalTarget(href, origin, sourcePath)
    return target?.type === 'p' ? target.slug : undefined
  }
  const { linkedTargets, boundedBodies } = inspectInboundTargets(sources, navigation, classify,
    source => source.kind === 'page' ? source.originalPath ?? source.path : undefined)
  return { linkedSlugs: linkedTargets, boundedBodies }
}

/** Match the actual edition address, including its registered historical slugs. */
export function inspectInboundEditionLinks(sources: InboundSource[], origin: string, paths: ReadonlyMap<string, string>) {
  const classify = (href: string, sourcePath?: string) => {
    if (!href.trim() || /^[?#]/.test(href.trim())) return undefined
    try {
      const url = new URL(href, new URL(sourcePath ?? '/', origin))
      if (url.origin !== origin || url.username || url.password) return undefined
      const path = url.pathname.replace(/\/$/, '').split('/').map(segment => encodeURIComponent(decodeURIComponent(segment))).join('/')
      return paths.get(path)
    } catch { return undefined }
  }
  return inspectInboundTargets(sources, [], classify, source => source.path)
}

const mediaKey = (url: string, origin: string) => /^\/api\/media\/covers\/([^/]+)$/.exec(localUrl(url, origin) ?? '')?.[1] ?? ''

/** Local evidence for the existing schedule. External links are marked for a human review. */
export async function publicationChecklist(posts: Publication[], options: { linkTargets?: boolean; routing?: Routing } = {}) {
  const issues = new Map<number, Set<Key>>()
  const linkTargets = new Map<number, Map<Key, Set<string>>>()
  if (!posts.length) return new Map<number, Finding[]>()
  const origin = new URL(await siteBase()).origin
  const inspected = posts.map(post => ({ post, ...inspectBody(post) }))
  const audited = (href: string, sourcePath: string) => options.routing
    ? auditTarget(href, origin, sourcePath, options.routing)
    : null
  const targets = new Map(inspected.flatMap(row => row.links.flatMap(link => {
    const target = audited(link, row.post.path) ?? internalTarget(link, origin, row.post.path)
    return target ? [[target.key, target] as const] : []
  })))
  const slugs = (type: string) => [...targets.values()].filter(target => target.type === type).map(target => target.slug)
  const imageKeys = [...new Set(inspected.flatMap(row => row.images.map(url => mediaKey(url, origin))).filter(Boolean))]
  const [articles, pages, products, archives, journalOn, storeOn] = await Promise.all([
    db.post.findMany({ where: { slug: { in: slugs('blog') } }, select: { slug: true, status: true, publishedAt: true, access: true, audienceGroups: true } }),
    db.page.findMany({ where: { slug: { in: slugs('p') } }, select: { slug: true, status: true } }),
    db.product.findMany({ where: { slug: { in: slugs('products') } }, select: { slug: true, active: true, approval: true, audienceGroups: true, access: true } }),
    db.mediaAsset.findMany({ where: { storage: 'covers', key: { in: imageKeys }, archivedAt: { not: null } }, select: { key: true } }),
    isModuleEnabled('journal'),
    isModuleEnabled('store'),
  ])
  const archived = new Set(archives.map(row => row.key))
  const articleBySlug = new Map(articles.map(row => [row.slug, row]))
  const pageBySlug = new Map(pages.map(row => [row.slug, row]))
  const productBySlug = new Map(products.map(row => [row.slug, row]))
  const linkRedirects = new Map<number, Map<Key, Map<string, string[]>>>()

  for (const { post, links, images, blankAlt, bounded } of inspected) {
    const row = new Set<Key>()
    const targets = new Map<Key, Set<string>>()
    const routes = new Map<Key, Map<string, string[]>>()
    const flagLink = (key: Key, path: string) => {
      row.add(key)
      if (!options.linkTargets || path.length > 512) return
      const paths = targets.get(key) ?? new Set<string>()
      paths.add(path)
      targets.set(key, paths)
    }
    const self = internalTarget(post.path, origin)?.key
    if (blankAlt) row.add('image-alt')
    if (bounded) row.add('body-bounded')
    if (images.some(url => archived.has(mediaKey(url, origin)))) row.add('image-archived')
    for (const link of links) {
      const route = audited(link, post.path)
      const target = route ?? internalTarget(link, origin, post.path)
      if (!target) { row.add('link-manual'); continue }
      const article = target.type === 'blog' ? articleBySlug.get(target.slug) : undefined
      const page = target.type === 'p' ? pageBySlug.get(target.slug) : undefined
      const product = target.type === 'products' ? productBySlug.get(target.slug) : undefined
      const targetPath = '/' + target.type + '/' + encodeURIComponent(target.slug)
      if (!article && !page && !product) flagLink('link-missing', targetPath)
      else if (self !== target.key && (article && (!journalOn || article.status !== 'PUBLISHED' || article.publishedAt > post.publishedAt || article.audienceGroups || article.access !== 'PUBLIC') ||
        page && page.status !== 'PUBLISHED' || product && (!storeOn || !isPublicProduct(product) || product.access !== 'PUBLIC'))) flagLink('link-private', targetPath)
      else if (route && route.redirects.length > 1 && route.redirects.every(path => path.length <= 512)) {
        const key: Key = route.redirects.length > 2 ? 'link-redirect-chain' : 'link-redirect'
        flagLink(key, route.redirects[0])
        const byOriginal = routes.get(key) ?? new Map<string, string[]>()
        byOriginal.set(route.redirects[0], route.redirects)
        routes.set(key, byOriginal)
      }
    }
    issues.set(post.id, row)
    if (targets.size) linkTargets.set(post.id, targets)
    if (routes.size) linkRedirects.set(post.id, routes)
  }
  const postsByPath = new Map(posts.map(post => [post.path, post.id]))
  for (const finding of auditContent(posts.map(post => ({ kind: post.kind, title: post.title, path: post.path,
    description: plainText(post.excerpt), image: post.cover, words: 0 })))) {
    const id = postsByPath.get(finding.path)
    if (id !== undefined && Object.hasOwn(LABELS, finding.code)) issues.get(id)?.add(finding.code as Key)
  }
  return new Map([...issues].map(([id, found]) => [id, [...found].map((key): Finding => {
    const targets = linkTargets.get(id)?.get(key)
    const redirects = linkRedirects.get(id)?.get(key)
    return { key, label: LABELS[key], ...(targets && { targets: [...targets] }), ...(redirects && { redirects: [...redirects.values()] }) }
  })]))
}
