import { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { classifyUserAgent } from '@/modules/analytics/domain/analytics'
import { storeCampaignTag } from '@/modules/analytics/domain/store-campaign'
import { storeFunnelDimension, type StoreCheckoutDevice, type StoreFunnelStage } from '@/modules/analytics/domain/store-funnel'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { tehranDay } from '@/shared/time/day'

/** Reuse the collector's module, device and robot policy for checkout attribution. */
export async function storeCheckoutDevice(headers: Headers): Promise<StoreCheckoutDevice | null> {
  const agent = classifyUserAgent(headers.get('user-agent') || '')
  if (agent.bot) return null
  const [analyticsOn, storeOn] = await Promise.all([isModuleEnabled('analytics'), isModuleEnabled('store')]).catch(() => [false, false])
  return analyticsOn && storeOn ? agent.device : null
}

function bumpStoreProducts(day: string, device: StoreCheckoutDevice, stage: StoreFunnelStage, productIds: readonly number[]) {
  const ids = [...new Set(productIds.filter(id => Number.isSafeInteger(id) && id > 0 && id <= 2147483647))]
    .sort((a, b) => a - b).slice(0, 100)
  if (!ids.length) return
  const dimension = storeFunnelDimension(stage, device)
  const values = Prisma.join(ids.map(id => Prisma.sql`(${day}, ${dimension}, ${String(id)}, 1)`))
  return db.$executeRaw(Prisma.sql`
    INSERT INTO "AnalyticsDimension" ("day", "dim", "value", "count") VALUES ${values}
    ON CONFLICT ("day", "dim", "value") DO UPDATE SET "count" = "AnalyticsDimension"."count" + 1
  `)
}

function collectionFailed(stage: StoreFunnelStage, error: unknown) {
  logEvent('error', 'analytics.collection_failed', { phase: `store-funnel-${stage}`, errorName: error instanceof Error ? error.name : 'unknown' })
}

export async function recordStoreProductStages(stage: Exclude<StoreFunnelStage, 'view'>, headers: Headers, productIds: readonly number[]) {
  if (headers.get('dnt') === '1' || headers.get('sec-gpc') === '1') return
  try {
    const device = await storeCheckoutDevice(headers)
    if (device) await bumpStoreProducts(tehranDay(), device, stage, productIds)
  } catch (error) { collectionFailed(stage, error) }
}

export async function recordStoreVariant(headers: Headers, productId: unknown) {
  if (typeof productId !== 'number' || !Number.isSafeInteger(productId) || productId <= 0 || productId > 2147483647) return
  if (!await db.product.findFirst({ where: { id: productId, ...publicProductWhere, access: 'PUBLIC', variants: { some: { active: true } } }, select: { id: true } })) return
  await recordStoreProductStages('variant', headers, [productId])
}

export async function storeCheckoutCampaign(value: unknown, headers: Headers): Promise<string | null> {
  const tag = storeCampaignTag(value)
  if (!tag || headers.get('dnt') === '1' || headers.get('sec-gpc') === '1') return null
  if (!await storeCheckoutDevice(headers)) return null
  return tag
}

export async function recordStoreProductView(path: string, day: string, device: StoreCheckoutDevice) {
  const match = /^\/products\/([^/]+)$/.exec(path)
  if (!match) return
  try {
    if (!await isModuleEnabled('store')) return
    const product = await db.product.findFirst({ where: { ...publicProductWhere, slug: match[1] }, select: { id: true } })
    if (product) await bumpStoreProducts(day, device, 'view', [product.id])
  } catch (error) { collectionFailed('view', error) }
}
