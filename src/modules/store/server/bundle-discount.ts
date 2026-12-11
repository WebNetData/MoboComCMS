import { db } from '@/platform/database/prisma'
import type { Prisma } from '@prisma/client'
import { getStoreSettings } from '@/modules/store/server/catalog'

export type BundlePriceLine = { productId: number | null; variantId: number | null; quantity: number; kind: string; totalMinor: bigint }
export const bundleSavings = (subtotal: bigint, bps: number) => subtotal * BigInt(bps) / 10_000n

/** At most one configured offer. The exact physical cart must still match every component. */
export async function bundleDiscount(lines: readonly BundlePriceLine[], tx?: Prisma.TransactionClient) {
  if (lines.length < 2 || lines.length > 12 || lines.some(line => line.kind !== 'PHYSICAL' || !line.productId || line.totalMinor <= 0n)) return null
  const rows = new Map(lines.map(line => [line.productId!, line]))
  if (rows.size !== lines.length || !(await getStoreSettings()).showProductBundles) return null
  const bundles = await (tx ?? db).productBundle.findMany({
    where: { productId: { in: [...rows.keys()] }, active: true, discountBps: { gt: 0 }, product: { active: true, approval: 'APPROVED', audienceGroups: '' } },
    select: { id: true, name: true, discountBps: true, components: { select: {
      productId: true, variantKey: true, selectable: true, quantity: true,
      product: { select: { kind: true, pricingMode: true, openAmount: true, sellerId: true, audienceGroups: true, active: true, approval: true } },
    } } },
    orderBy: [{ discountBps: 'desc' }, { id: 'asc' }],
  })
  const bundle = bundles.find(item => item.components.length === rows.size && item.components.every(component => {
    const line = rows.get(component.productId ?? 0)
    const product = component.product
    return !!line && line.quantity === component.quantity && (component.selectable ? !!line.variantId : (line.variantId ?? 0) === component.variantKey)
      && product?.kind === 'PHYSICAL' && product.active && product.approval === 'APPROVED' && product.sellerId === null
      && !product.audienceGroups && !product.openAmount && product.pricingMode === 'FIXED'
  }))
  if (!bundle) return null
  const amount = bundleSavings(lines.reduce((sum, line) => sum + line.totalMinor, 0n), bundle.discountBps)
  return amount > 0n ? { id: bundle.id, name: bundle.name, amount } : null
}
