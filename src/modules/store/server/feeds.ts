import { db } from '@/platform/database/prisma'
import { readJsonSetting, writeJsonSetting, getSettings } from '@/modules/settings/server'
import { siteBase } from '@/modules/site/server/seo'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { toPublicPath } from '@/shared/routing/aliases'
import { richTextToPlain } from '@/shared/content/sanitize'
import { attributeFieldsForCategory, parseJson } from '@/modules/catalog/server/product-config'
import { getStoreSettings } from '@/modules/store/server/catalog'
import { publicProductOffer } from '@/modules/store/server/public-offer'
import { isFeedToken, normalizeFeeds, toToman, type FeedProduct, type FeedSettings } from '@/modules/store/domain/feeds'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'

// Product feeds for Torob, Emalls and a generic XML feed (see domain/feeds.ts).

const KEY = 'store.feeds.v1'
export const getFeedSettings = async () => normalizeFeeds(await readJsonSetting(KEY))
export class FeedSettingsError extends Error {}
export async function saveFeedSettings(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new FeedSettingsError('تنظیمات خوراک معتبر نیست')
  const raw = { ...(input as Record<string, unknown>) }
  if (raw.emallsToken !== undefined && typeof raw.emallsToken !== 'string') throw new FeedSettingsError('قالب رمز ایمالز معتبر نیست')
  const token = (raw.emallsToken ?? '').trim()
  if (token && token !== '-' && !isFeedToken(token)) throw new FeedSettingsError('رمز ایمالز باید ۸ تا ۶۴ حرف لاتین، عدد، خط تیره یا زیرخط باشد')
  raw.emallsToken = token === '-' ? '' : token || (await getFeedSettings()).emallsToken
  const next = normalizeFeeds(raw)
  await writeJsonSetting(KEY, next)
  return next
}

export const PER_PAGE = 100

type Filter = { ids?: number[]; slugs?: string[] }
const FEED_CONDITIONS = new Set(['NEW', 'OPEN_BOX', 'USED', 'REFURBISHED'])

async function where(settings: FeedSettings, filter: Filter = {}) {
  const excluded = settings.excludeCategories.length ? (await db.productCategory.findMany({ where: { slug: { in: settings.excludeCategories } }, select: { id: true } })).map((row) => row.id) : []
  return {
    ...publicProductWhere, access: 'PUBLIC', pricingMode: 'FIXED', openAmount: false, currency: { in: ['IRT', 'IRR', 'TMN'] },
    ...(settings.includeOutOfStock ? {} : { stock: { not: 0 } }),
    AND: [
      { OR: [{ variants: { none: {} } }, { variants: { some: { active: true, ...(settings.includeOutOfStock ? {} : { stock: { not: 0 } }) } } }] },
      { OR: [{ digitalMode: { not: 'FILES' } }, { files: { some: { active: true } } }] },
      ...(excluded.length ? [{ OR: [{ categoryId: null }, { categoryId: { notIn: excluded } }] }] : []),
    ],
    ...(filter.ids ? { id: { in: filter.ids } } : {}),
    ...(filter.slugs ? { slug: { in: filter.slugs } } : {}),
  }
}

const absolute = (base: string, url: string) => (!url ? '' : /^https?:\/\//i.test(url) ? url : `${base}${url.startsWith('/') ? '' : '/'}${url}`)

/** One page of feed products (newest changes first) and the total count. */
export async function feedProducts(settings: FeedSettings, page: number, filter: Filter = {}): Promise<{ products: FeedProduct[]; total: number }> {
  const [condition, base, aliases, store] = await Promise.all([where(settings, filter), siteBase(), loadRouteAliases().catch(() => ({})), getStoreSettings()])
  if (store.ordersPaused && !settings.includeOutOfStock) return { products: [], total: 0 }
  const [rows, total] = await Promise.all([
    db.product.findMany({
      where: condition, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * PER_PAGE, take: PER_PAGE,
      include: { variants: { orderBy: { id: 'asc' } }, category: { include: { parent: { include: { parent: true } } } }, brand: { select: { name: true } } },
    }),
    db.product.count({ where: condition }),
  ])
  const fieldCache = new Map<number, Awaited<ReturnType<typeof attributeFieldsForCategory>>>()
  const products: FeedProduct[] = []
  const now = new Date()
  for (const product of rows) {
    const best = publicProductOffer(product, store.ordersPaused, now)
    if (!best || best.preorder || (!best.available && !settings.includeOutOfStock)) continue
    const price = toToman(best.unitMinor, best.currency)
    if (price === null || price <= 0) continue
    const path = [product.category?.parent?.parent?.name, product.category?.parent?.name, product.category?.name].filter((name): name is string => !!name)
    let specs: Record<string, string> = {}
    if (product.categoryId) {
      if (!fieldCache.has(product.categoryId)) fieldCache.set(product.categoryId, await attributeFieldsForCategory(product.categoryId).catch(() => []))
      const values = parseJson<Record<string, unknown>>(product.specifications, {})
      for (const field of fieldCache.get(product.categoryId) || []) {
        const value = values[field.key]
        if (value !== undefined && value !== null && String(value).trim()) specs[field.label] = Array.isArray(value) ? value.join('، ') : String(value).slice(0, 200)
      }
    }
    if (Object.keys(specs).length > 40) specs = Object.fromEntries(Object.entries(specs).slice(0, 40))
    const images = [product.image, ...parseJson<string[]>(product.gallery, [])].filter(Boolean).map((image) => absolute(base, image))
    products.push({
      id: product.id,
      title: `${product.name}${settings.titleSuffix ? ` ${settings.titleSuffix}` : ''}`.slice(0, 250),
      subtitle: product.nameEn || '',
      url: absolute(base, toPublicPath(`/products/${encodeURIComponent(product.slug)}`, aliases)),
      image: images[0] || '', images,
      price, oldPrice: best.listMinor > best.unitMinor ? toToman(best.listMinor, best.currency) || 0 : 0,
      available: best.available, category: product.category?.name || '', categoryPath: path, brand: product.brand?.name || '',
      condition: FEED_CONDITIONS.has(product.condition) ? product.condition as FeedProduct['condition'] : 'NEW',
      description: product.shortDescription || richTextToPlain(product.description, 1000),
      guarantee: product.warranty || '', specs, createdAt: product.createdAt, updatedAt: product.updatedAt,
      sku: product.variants.find(variant => variant.id === best.variantId)?.sku || product.sku,
    })
  }
  return { products, total }
}

export async function shopInfo() {
  const [settings, base] = await Promise.all([getSettings().catch(() => ({} as Record<string, string>)), siteBase()])
  return { title: settings.brandName || settings.siteName || 'فروشگاه', url: base }
}

/** Admin overview: feed addresses and a sample of what the sites will see. */
export async function feedOverview() {
  const settings = await getFeedSettings()
  const [base, page, skippedCurrency] = await Promise.all([
    siteBase(), feedProducts(settings, 1),
    db.product.count({ where: { ...publicProductWhere, access: 'PUBLIC', currency: { notIn: ['IRT', 'IRR', 'TMN'] } } }),
  ])
  const preview = page.products.map(({ id, title, price, oldPrice, available, category, url, image }) => ({ id, title, price, oldPrice, available, category, url, image }))
  return {
    settings: { ...settings, emallsToken: settings.emallsToken ? '••••' : '', hasEmallsToken: !!settings.emallsToken },
    urls: { torob: `${base}/api/feeds/torob`, emalls: `${base}/api/feeds/emalls${settings.emallsToken ? '?token=…' : ''}`, xml: `${base}/api/feeds/products.xml` },
    eligible: page.total, skippedCurrency,
    sample: preview.slice(0, 12),
    preview: { rows: preview, inspected: Math.min(page.total, PER_PAGE), candidates: page.total },
  }
}
