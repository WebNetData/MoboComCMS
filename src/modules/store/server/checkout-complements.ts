import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { hasRule } from '@/modules/membership/server/rules'
import { db } from '@/platform/database/prisma'
import { preorderIssue, readPurchaseInfo } from '../domain/purchase-info'
import { lineLimit, type StoreSettings } from '../domain/store'
import type { CartView } from './cart'
import { destinationPauseNotice } from './order-acceptance'

const sourceLimit = 8
const suggestionLimit = 4

/** Use only the cart already authorized by checkout and editorial Catalog relationships. */
export async function checkoutComplements(
  cart: Pick<CartView, 'lines' | 'currency' | 'blocked'>,
  settings: Pick<StoreSettings, 'showProductRelationships' | 'ordersPaused'>,
  now = Date.now(),
) {
  if (!settings.showProductRelationships || settings.ordersPaused || cart.blocked) return []
  const inCart = [...new Set(cart.lines.map(line => line.productId))]
  if (!inCart.length) return []

  const links = await db.productRelationship.findMany({
    where: {
      productId: { in: inCart.slice(0, sourceLimit) },
      kind: 'COMPLEMENTARY',
      product: publicProductWhere,
      target: {
        ...publicProductWhere, id: { notIn: inCart },
        access: 'PUBLIC', sellerId: null, currency: cart.currency, stock: { not: 0 },
      },
    },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    take: sourceLimit * 12,
    select: { target: { select: {
      id: true, slug: true, name: true, nameEn: true, stock: true, maxPerOrder: true,
      kind: true, digitalMode: true, sellerId: true, onlineSalePauses: true, purchaseInfo: true,
      variants: { where: { active: true }, select: { id: true, stock: true } },
    } } },
  })
  const seen = new Set<number>()
  const suggestions = []
  const asOf = new Date(now)
  for (const { target } of links) {
    if (seen.has(target.id)) continue
    seen.add(target.id)
    if (preorderIssue(readPurchaseInfo(target.purchaseInfo).preorder, asOf)) continue
    const variants = target.variants.length ? target.variants : [{ id: null, stock: null }]
    const available = variants.some(variant => lineLimit(target.stock, variant.stock, target.maxPerOrder) > 0 &&
      !destinationPauseNotice(target, variant.id, now))
    if (!available || await hasRule([{ ownerType: 'product', ownerId: target.id }])) continue
    suggestions.push({ id: target.id, slug: target.slug, name: target.name, nameEn: target.nameEn })
    if (suggestions.length === suggestionLimit) break
  }
  return suggestions
}
