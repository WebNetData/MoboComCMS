import sanitizeHtml from 'sanitize-html'
import { db } from '@/platform/database/prisma'
import { toInternalPath } from '@/platform/routing/aliases'
import { siteBase } from '@/modules/site/server/seo'
import { auditContent } from '@/modules/seo/domain/seo'
import { plainText } from '@/shared/text/plain'
import { isModuleEnabled } from '@/extensions/server/modules'
import { isPublicProduct } from '@/modules/catalog/domain/product-publication'

const LABELS = {
  'description-missing': 'توضیح متای اختصاصی در متن ثبت نشده', 'description-short': 'توضیح متای کوتاه', 'description-long': 'توضیح متای بلند', 'title-long': 'عنوان بلند', 'title-duplicate': 'عنوان تکراری در این صف',
  'link-missing': 'لینک داخلیِ ناموجود', 'link-private': 'مقصد داخلی در زمان انتشار عمومی نیست', 'link-manual': 'لینک نیازمند بررسی دستی',
  'image-alt': 'تصویر با متن جایگزین خالی', 'image-archived': 'رسانهٔ بایگانی‌شده', 'body-bounded': 'بخشی از پیوندها یا رسانه‌ها نیازمند مرور دستی است',
} as const
type Key = keyof typeof LABELS
type Publication = { id: number; path: string; kind: 'post' | 'page'; title: string; cover: string; excerpt: string; content: string; publishedAt: Date }
const MAX_BYTES = 192_000
const MAX_LINKS = 24

function inspectBody(post: Publication) {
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

function localUrl(value: string, origin: string) {
  if (!value.startsWith('/') && !/^https?:\/\//i.test(value)) return null
  try {
    const url = new URL(value, origin)
    return url.origin === origin ? decodeURIComponent(url.pathname) : null
  } catch { return null }
}

function internalTarget(value: string, origin: string) {
  const path = localUrl(value, origin)
  if (!path) return null
  const match = /^\/(blog|p|products)\/([^/]+)\/?$/.exec(toInternalPath(path))
  return match ? { key: `${match[1]}/${match[2]}`, type: match[1], slug: match[2] } : null
}

const mediaKey = (url: string, origin: string) => /^\/api\/media\/covers\/([^/]+)$/.exec(localUrl(url, origin) ?? '')?.[1] ?? ''

/** Local evidence for the existing schedule. External links are marked for a human review. */
export async function publicationChecklist(posts: Publication[]) {
  const issues = new Map<number, Set<Key>>()
  if (!posts.length) return new Map<number, { key: Key; label: string }[]>()
  const origin = new URL(await siteBase()).origin
  const inspected = posts.map(post => ({ post, ...inspectBody(post) }))
  const targets = new Map(inspected.flatMap(row => row.links.flatMap(link => {
    const target = internalTarget(link, origin)
    return target ? [[target.key, target] as const] : []
  })))
  const slugs = (type: string) => [...targets.values()].filter(target => target.type === type).map(target => target.slug)
  const imageKeys = [...new Set(inspected.flatMap(row => row.images.map(url => mediaKey(url, origin))).filter(Boolean))]
  const [articles, pages, products, archives, journalOn, storeOn] = await Promise.all([
    db.post.findMany({ where: { slug: { in: slugs('blog') } }, select: { slug: true, status: true, publishedAt: true, access: true, audienceGroups: true } }),
    db.page.findMany({ where: { slug: { in: slugs('p') } }, select: { slug: true, status: true } }),
    db.product.findMany({ where: { slug: { in: slugs('products') } }, select: { slug: true, active: true, approval: true, audienceGroups: true } }),
    db.mediaAsset.findMany({ where: { storage: 'covers', key: { in: imageKeys }, archivedAt: { not: null } }, select: { key: true } }),
    isModuleEnabled('journal'),
    isModuleEnabled('store'),
  ])
  const archived = new Set(archives.map(row => row.key))
  const articleBySlug = new Map(articles.map(row => [row.slug, row]))
  const pageBySlug = new Map(pages.map(row => [row.slug, row]))
  const productBySlug = new Map(products.map(row => [row.slug, row]))

  for (const { post, links, images, blankAlt, bounded } of inspected) {
    const row = new Set<Key>()
    const self = internalTarget(post.path, origin)?.key
    if (blankAlt) row.add('image-alt')
    if (bounded) row.add('body-bounded')
    if (images.some(url => archived.has(mediaKey(url, origin)))) row.add('image-archived')
    for (const link of links) {
      const target = internalTarget(link, origin)
      if (!target) { row.add('link-manual'); continue }
      const article = target.type === 'blog' ? articleBySlug.get(target.slug) : undefined
      const page = target.type === 'p' ? pageBySlug.get(target.slug) : undefined
      const product = target.type === 'products' ? productBySlug.get(target.slug) : undefined
      if (!article && !page && !product) row.add('link-missing')
      else if (self !== target.key && (article && (!journalOn || article.status !== 'PUBLISHED' || article.publishedAt > post.publishedAt || article.audienceGroups || article.access !== 'PUBLIC') ||
        page && page.status !== 'PUBLISHED' || product && (!storeOn || !isPublicProduct(product)))) row.add('link-private')
    }
    issues.set(post.id, row)
  }
  const postsByPath = new Map(posts.map(post => [post.path, post.id]))
  for (const finding of auditContent(posts.map(post => ({ kind: post.kind, title: post.title, path: post.path,
    description: plainText(post.excerpt), image: post.cover, words: 0 })))) {
    const id = postsByPath.get(finding.path)
    if (id !== undefined && Object.hasOwn(LABELS, finding.code)) issues.get(id)?.add(finding.code as Key)
  }
  return new Map([...issues].map(([id, found]) => [id, [...found].map(key => ({ key, label: LABELS[key] }))]))
}
