import { db } from '@/platform/database/prisma'
import { isPublicProduct } from '@/modules/catalog/domain/product-publication'
import { productBundleDefinition, productBundleDefinitions } from '@/modules/catalog/server/product-bundles'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { isMember, opensMembersOnly } from '@/modules/membership/server/membership'
import { lineLimit, StoreError } from '@/modules/store/domain/store'
import { getStoreSettings } from '@/modules/store/server/catalog'
import { addCartComponents, type CartOwner } from '@/modules/store/server/cart'
import { unitPrice } from '@/modules/store/server/pricing'
import { minorToNumber } from '@/shared/money'
import { groupDeal } from '@/modules/account/server/user-groups'
import type { GroupDeal } from '@/modules/account/domain/user-groups'
import { bundleSavings } from '@/modules/store/server/bundle-discount'

type Definition = NonNullable<Awaited<ReturnType<typeof productBundleDefinition>>>
export type ProductBundleCard = {
  id: number; name: string; nameEn: string; currency: string; total: number; discountBps: number; buyable: boolean; issue: string
  components: { id: number; productId: number; variantId: number | null; slug: string; name: string; nameEn: string; image: string; isService: boolean; variantName: string; quantity: number; unitPrice: number; total: number; available: boolean;
    choices: { id: number; name: string; unitPrice: number; available: boolean }[] }[]
}

function bundleCard(definition: Definition, member: boolean, opens: boolean, deal?: GroupDeal | null, selection = new Map<number, number>()): ProductBundleCard | null {
  if (!definition.active || !isPublicProduct(definition.product) || definition.components.length < 2 || definition.components.length > 12 || !definition.components.some(component => component.productId === definition.productId)) return null
  const components: ProductBundleCard['components'] = [], totals = new Map<number, number>()
  let currency = '', totalMinor = 0n, issue = ''
  for (const component of definition.components) {
    const product = component.product
    if (!product || !isPublicProduct(product)) return null
    const quantity = component.quantity
    const selectable = component.selectable && product.kind === 'PHYSICAL' && product.pricingMode === 'FIXED' && !product.openAmount && product.sellerId === null
    const variants = product.variants.filter(item => item.active)
    const selected = selection.get(component.id)
    if (selected !== undefined && !selectable) return null
    const choiceId = selected ?? component.variantKey
    const variant = (choiceId ? variants.find(item => item.id === choiceId) : undefined)
      ?? (selectable && selected === undefined ? variants.find(item => quantity <= lineLimit(product.stock, item.stock, product.maxPerOrder)) ?? variants[0] : undefined) ?? null
    if ((!variant && (choiceId || variants.length)) || selectable && !variant) return null
    const price = unitPrice(product, variant, member, undefined, deal)
    if (currency && currency !== price.currency) return null
    currency = price.currency
    totals.set(product.id, (totals.get(product.id) || 0) + quantity)
    const available = quantity <= lineLimit(product.stock, variant?.stock ?? null, product.maxPerOrder) && totals.get(product.id)! <= lineLimit(product.stock, null, product.maxPerOrder)
    if (product.access === 'MEMBERS' && !opens) issue = 'MEMBERS_ONLY'
    else if (!issue && !available) issue = 'QUANTITY_LIMIT'
    const minor = price.unitMinor * BigInt(quantity); totalMinor += minor
    const isService = product.kind === 'VIRTUAL' && product.isService
    const choices = selectable ? variants.map(item => ({
      id: item.id, name: item.name, available: quantity <= lineLimit(product.stock, item.stock, product.maxPerOrder),
      unitPrice: minorToNumber(unitPrice(product, item, member, undefined, deal).unitMinor, currency),
    })) : []
    components.push({ id: component.id, productId: product.id, variantId: variant?.id ?? null, slug: product.slug, name: isService ? `${product.name} (خدمت)` : product.name, nameEn: isService ? `${product.nameEn || product.name} (Service)` : product.nameEn, image: product.image, isService, variantName: variant?.name || '', quantity, unitPrice: minorToNumber(price.unitMinor, currency), total: minorToNumber(minor, currency), choices, available })
  }
  const discountBps = components.every(component => component.choices.length || definition.components.some(row => row.id === component.id && row.product?.kind === 'PHYSICAL' && row.product.pricingMode === 'FIXED' && row.product.sellerId === null && !row.product.openAmount)) ? definition.discountBps : 0
  return { id: definition.id, name: definition.name, nameEn: definition.nameEn, components, currency, total: minorToNumber(totalMinor - bundleSavings(totalMinor, discountBps), currency), discountBps, buyable: !issue, issue }
}

async function enabled() {
  return await isStoreEnabled() && (await getStoreSettings()).showProductBundles
}

export async function readProductBundles(productId: number, userId: number | null) {
  if (!await enabled()) return null
  const source = await db.product.findUnique({ where: { id: productId }, select: { active: true, approval: true, audienceGroups: true } })
  if (!source || !isPublicProduct(source)) return null
  const member = userId ? await isMember(userId) : false
  const opens = await opensMembersOnly(userId, member)
  const definitions = await productBundleDefinitions(productId)
  const deal = await groupDeal(userId, [...new Set(definitions.flatMap(definition => definition.components.flatMap(component => (component.product ? [component.product.id] : []))))])
  return { items: definitions.flatMap(definition => { const card = bundleCard(definition, member, opens, deal); return card ? [card] : [] }) }
}

export async function addProductBundle(owner: CartOwner, bundleId: unknown, rawSelection?: unknown) {
  if (!Number.isSafeInteger(bundleId) || Number(bundleId) <= 0) throw new StoreError('بسته نامعتبر است')
  if (!await enabled()) throw new StoreError('بسته در دسترس نیست', 404, 'BUNDLE_NOT_FOUND')
  const definition = await productBundleDefinition(Number(bundleId))
  const selections = new Map<number, number>()
  if (rawSelection !== undefined) {
    if (!rawSelection || typeof rawSelection !== 'object' || Array.isArray(rawSelection) || Object.keys(rawSelection).length > 12) throw new StoreError('طرح‌های بسته معتبر نیستند')
    for (const [componentKey, variant] of Object.entries(rawSelection)) {
      const id = Number(componentKey)
      if (!Number.isSafeInteger(id) || !Number.isSafeInteger(variant) || Number(variant) <= 0 || !definition?.components.some(row => row.id === id && row.selectable)) throw new StoreError('طرح‌های بسته معتبر نیستند')
      selections.set(id, Number(variant))
    }
  }
  const member = owner.userId ? await isMember(owner.userId) : false
  const card = definition ? bundleCard(definition, member, await opensMembersOnly(owner.userId, member), undefined, selections) : null
  if (!card) throw new StoreError('بسته در دسترس نیست', 404, 'BUNDLE_NOT_FOUND')
  if (!card.buyable) throw new StoreError(card.issue === 'MEMBERS_ONLY' ? 'این بسته مخصوص اعضای ویژه است' : 'تعداد کامل بسته موجود نیست', card.issue === 'MEMBERS_ONLY' ? 403 : 409, card.issue)
  return addCartComponents(owner, card.components.map(component => ({ productId: component.productId, variantId: component.variantId, quantity: component.quantity })))
}
