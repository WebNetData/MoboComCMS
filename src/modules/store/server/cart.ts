import { randomBytes } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { preorderIssue, readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { accountLineLabels, independentAccountsAllowed } from '@/modules/store/domain/account-lines'
import { accountAddRequest, replayAccountAdd, assertIndependentAccountsEnabled } from './cart/accounts'
import { destinationPauseNotice } from '@/modules/store/server/order-acceptance'
import { db } from '@/platform/database/prisma'
import { isMember, opensMembersOnly } from '@/modules/membership/server/membership'
import { MAX_CART_LINES, StoreError, lineLimit, normalizeQuantity } from '@/modules/store/domain/store'
import { unitPrice } from '@/modules/store/server/pricing'
import { getDeliverySettings } from '@/modules/shipping/server/shipping'
import { shippingFeeMinor } from '@/modules/shipping/domain/shipping'
import { getCarrierSettings } from '@/modules/shipping/server/carriers'
import { freeShippingOffers, rialToMinor } from '@/modules/shipping/domain/carriers'
import { minorToNumber } from '@/shared/money'
import { isPublishedProduct } from '@/modules/catalog/domain/product-publication'
import { deliversInstantly } from '@/modules/store/domain/digital-codes'
import { answersComplete, maskAnswers, parseOpenAmount, readOrderFields, validateAnswers } from '@/modules/store/domain/order-inputs'
import { asStoreError, openAmountPrice, openAnswers, sealAnswers } from '@/modules/store/server/order-inputs'
import { userOpensAudience } from '@/modules/account/server/item-audience'
import { groupDeal } from '@/modules/account/server/user-groups'
import { tierStanding } from '@/modules/membership/server/tiers'
import { ruleRefusal } from '@/modules/membership/server/rules'

// A cart belongs to a signed-in customer (userId) or to a browser (token
// cookie). Guests only ever reach carts without an owner; on sign-in the
// browser's guest cart is merged into the customer's cart.

export { assertAccountCheckoutLines } from './cart/accounts'
export const CART_COOKIE = 'mc_cart'
export type CartOwner = { userId: number | null; token: string | null }

const validToken = (token: string | null | undefined) => (token && /^[A-Za-z0-9_-]{20,64}$/.test(token) ? token : null)
const newToken = () => randomBytes(24).toString('base64url')

/**
 * Moves the guest lines into the owned cart, oldest first, up to the cart size
 * limit. Lines that do not fit stay in the guest cart and move on a later
 * read once the customer has made room; nothing is dropped.
 */
async function mergeInto(tx: Prisma.TransactionClient, targetId: number, sourceId: number, apply = true) {
  const lines = await tx.cartLine.findMany({ where: { cartId: sourceId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })
  const owned = await tx.cartLine.findMany({ where: { cartId: targetId }, select: { productId: true, variantKey: true, accountKey: true, accountRequestHash: true } })
  const identity = (line: { productId: number; variantKey: number; accountKey: string }) => `${line.productId}:${line.variantKey}:${line.accountKey}`
  const taken = new Map(owned.map(line => [identity(line), line]))
  let room = MAX_CART_LINES - owned.length
  if (!apply) return !lines.length || room > 0 || lines.some(line => taken.has(identity(line)))
  const settled: number[] = []
  for (const line of lines) {
    const found = taken.get(identity(line))
    if (found && line.accountKey && found.accountRequestHash !== line.accountRequestHash) throw new StoreError('مشخصات یک حساب در سبد مهمان و حساب شما متفاوت است؛ سبد را بررسی کنید', 409, 'ACCOUNT_ADD_CHANGED')
    if (!found) {
      if (room <= 0) continue
      await tx.cartLine.upsert({
        where: { cartId_productId_variantKey_accountKey: { cartId: targetId, productId: line.productId, variantKey: line.variantKey, accountKey: line.accountKey } },
        create: { cartId: targetId, productId: line.productId, variantKey: line.variantKey, accountKey: line.accountKey, accountRequestHash: line.accountRequestHash, quantity: line.quantity, inputs: line.inputs, openAmountMinor: line.openAmountMinor, openCurrency: line.openCurrency },
        update: {},
      })
      taken.set(identity(line), line)
      room--
    }
    settled.push(line.id)
  }
  if (settled.length === lines.length) await tx.cart.delete({ where: { id: sourceId } })
  else if (settled.length) await tx.cartLine.deleteMany({ where: { cartId: sourceId, id: { in: settled } } })
  return true
}

/** The owner's cart, or null. Claims/merges a guest cart after sign-in. */
export async function findCart(owner: CartOwner, readOnly = false) {
  const token = validToken(owner.token)
  if (readOnly) {
    const mine = owner.userId ? await db.cart.findUnique({ where: { userId: owner.userId } }) : null
    return mine || (token ? await db.cart.findFirst({ where: { token, userId: null } }) : null)
  }
  for (let attempt = 0; ; attempt++) {
    const guest = token ? await db.cart.findFirst({ where: { token, userId: null } }) : null
    if (!owner.userId) return guest
    const userId = owner.userId
    if (!guest) return db.cart.findUnique({ where: { userId } })
    try {
      return await db.$transaction(async tx => {
        // Lock only a still-guest source. Competing claimers cannot overwrite its owner.
        const held = await tx.cart.updateMany({ where: { id: guest.id, token: token!, userId: null }, data: { updatedAt: new Date() } })
        const mine = await tx.cart.findUnique({ where: { userId } })
        if (!held.count) return mine
        if (!mine) return tx.cart.update({ where: { id: guest.id }, data: { userId } })
        // Waiting lines must not touch a full owned cart (its lock restarts the reminder cycle).
        if (!await mergeInto(tx, mine.id, guest.id, false)) return mine
        await lockCart(tx, mine.id, owner)
        await mergeInto(tx, mine.id, guest.id)
        return tx.cart.findUnique({ where: { id: mine.id } })
      })
    } catch (error) {
      // Another first request may have created this user's owned cart meanwhile.
      if (attempt === 0 && error && typeof error === 'object' && 'code' in error && error.code === 'P2002') continue
      throw error
    }
  }
}

/** Finds or creates the owner's cart; returns the token the browser should keep. */
export async function ensureCart(owner: CartOwner) {
  const found = await findCart(owner)
  if (found) return found
  const token = validToken(owner.token)
  const reusable = !owner.userId && token && !(await db.cart.findUnique({ where: { token }, select: { id: true } }))
  try {
    return await db.cart.create({ data: { token: reusable ? token : newToken(), userId: owner.userId } })
  } catch (error) {
    // Concurrent first additions can create the same owner's cart. Reuse only
    // the cart resolved through the existing ownership rules.
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      const concurrent = await findCart(owner)
      if (concurrent) return concurrent
      // A browser token may now belong to the account that claimed it. Start a
      // fresh guest cart rather than colliding with or reaching that owned cart.
      if (!owner.userId && validToken(owner.token)) return db.cart.create({ data: { token: newToken(), userId: null } })
    }
    throw error
  }
}

/** The parent write serializes line mutations on PostgreSQL and SQLite. */
async function lockCart(tx: Prisma.TransactionClient, cartId: number, owner: CartOwner) {
  const binding = owner.userId ? { userId: owner.userId } : { userId: null, token: validToken(owner.token) || '' }
  const held = await tx.cart.updateMany({ where: { id: cartId, ...binding }, data: { updatedAt: new Date(), reminderCount: 0 } })
  if (!held.count) throw new StoreError('سبد خرید تغییر کرده است؛ دوباره تلاش کنید', 409, 'CART_CHANGED')
}

export type CartLineView = {
  accountKey: string
  accountLabel: string
  purchaseInfo?: import('@/modules/store/domain/purchase-info').PurchaseInfo
  id: number
  productId: number
  variantId: number | null
  slug: string
  name: string
  variantName: string
  attributes: Record<string, string>
  image: string
  brand: string
  kind: string
  /** A virtual product that hands over its code by itself on payment. */
  instant: boolean
  quantity: number
  maxQuantity: number
  unitPrice: number
  listPrice: number
  lineTotal: number
  currency: string
  /** What the buyer gave for this order, as the buyer may see it again (a password is never sent back). */
  inputs: { label: string; value: string }[]
  /** The foreign amount the buyer typed, for a pay-a-foreign-site service. */
  openAmount: { amount: string; currency: string } | null
  /** Why the line cannot be bought right now (empty = fine). */
  issue: string
}

export type CartView = {
  token: string
  lines: CartLineView[]
  count: number
  currency: string
  itemsTotal: number
  listTotal: number
  saving: number
  bundleOffer?: { name: string; discount: number; amountMinor: string }
  shipping: number
  total: number
  hasPhysical: boolean
  /** Shipping is priced per carrier and address at checkout. */
  shippingByAddress?: boolean
  /** Open free-shipping offers (carriers on, physical items): the minimum in the cart's currency and where it applies. */
  freeShipping?: { id: string; label: string; place: string; min: number }[]
  /** Lines that block checkout (stock, availability, mixed currency). */
  blocked: boolean
  /** Lines from before sign-in that wait in the browser's cart until this cart has room. */
  waiting?: number
  /** Lines above the cart size limit (carts merged before the limit applied); checkout needs them removed. */
  overLimit?: number
}

const EMPTY = (token: string): CartView => ({ token, lines: [], count: 0, currency: 'IRT', itemsTotal: 0, listTotal: 0, saving: 0, shipping: 0, total: 0, hasPhysical: false, blocked: false })

/** Prices and availability of every line, recomputed from the catalogue. */
export type CartLineSnapshot = { accountKey?: string; lineId: number; quantity: number; updatedAt: Date; inputs: string; openAmountMinor: bigint; openCurrency: string }

async function readCart(owner: CartOwner, snapshot?: CartLineSnapshot[], readOnly = false): Promise<CartView> {
  const cart = await findCart(owner, readOnly)
  if (!cart) return EMPTY(validToken(owner.token) || '')
  const rows = await db.cartLine.findMany({
    where: { cartId: cart.id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { product: { include: { brand: { select: { name: true } }, variants: true } } },
  })
  snapshot?.push(...rows.map(row => ({ accountKey: row.accountKey, lineId: row.id, quantity: row.quantity, updatedAt: row.updatedAt, inputs: row.inputs, openAmountMinor: row.openAmountMinor, openCurrency: row.openCurrency })))
  // A guest cart that survived the sign-in merge holds the lines that did not fit.
  const guestToken = owner.userId ? validToken(owner.token) : null
  const overLimit = Math.max(0, rows.length - MAX_CART_LINES)
  const waiting = guestToken ? await db.cartLine.count({ where: { cart: { token: guestToken, userId: null } } }) : 0
  const member = owner.userId ? await isMember(owner.userId) : false
  const opens = await opensMembersOnly(owner.userId, member)
  const deal = await groupDeal(owner.userId, [...new Set(rows.map((row) => row.productId))])
  const hidden = new Set<string>()
  for (const raw of new Set(rows.map((row) => row.product.audienceGroups))) if (!await userOpensAudience(raw, 'product', owner.userId)) hidden.add(raw)
  const currency = rows[0]?.product.currency || 'IRT'
  let itemsMinor = 0n
  let listMinor = 0n
  let physicalMinor = 0n
  const bundleLines: BundlePriceLine[] = []
  let blocked = false
  // A typed foreign amount is priced now, with the current rate (checkout prices it once more).
  const openPrices = new Map<number, { unitMinor: bigint } | { issue: string }>()
  for (const row of rows) {
    if (!row.product.openAmount) continue
    if (row.openAmountMinor <= 0n) { openPrices.set(row.id, { issue: 'مبلغ این خدمت را در صفحهٔ محصول وارد کنید' }); continue }
    openPrices.set(row.id, await openAmountPrice(row.product, row.openAmountMinor, row.openCurrency).then((quote) => ({ unitMinor: quote.priceMinor }), (error) => {
      if (error instanceof StoreError) return { issue: error.message }
      throw error
    }))
  }
  const labels = accountLineLabels(rows), productQuantities = new Map<number, number>(), skuQuantities = new Map<string, number>()
  const asOf = Date.now()
  for (const row of rows) { productQuantities.set(row.productId, (productQuantities.get(row.productId) || 0) + row.quantity); const sku = `${row.productId}:${row.variantKey}`; skuQuantities.set(sku, (skuQuantities.get(sku) || 0) + row.quantity) }
  const lines: CartLineView[] = rows.map((row) => {
    const product = row.product
    const variant = row.variantKey ? product.variants.find((v) => v.id === row.variantKey) || null : null
    const paused = destinationPauseNotice(product, variant?.id ?? null, asOf) || preorderIssue(readPurchaseInfo(product.purchaseInfo).preorder, new Date(asOf))
    const open = openPrices.get(row.id)
    const listed = unitPrice(product, variant, member, undefined, deal)
    const price = open && 'unitMinor' in open ? { ...listed, unitMinor: open.unitMinor, listMinor: 0n } : listed
    const otherProduct = (productQuantities.get(product.id) || 0) - row.quantity, otherSku = (skuQuantities.get(`${row.productId}:${row.variantKey}`) || 0) - row.quantity
    const limit = Math.max(0, Math.min(product.openAmount ? 1 : Number.MAX_SAFE_INTEGER, lineLimit(product.stock, variant ? variant.stock : null, product.maxPerOrder) - otherSku, lineLimit(product.stock, null, product.maxPerOrder) - otherProduct))
    const answers = openAnswers(row.inputs)
    let issue = ''
    if (!isPublishedProduct(product) || hidden.has(product.audienceGroups) || (row.variantKey && (!variant || !variant.active))) issue = 'این کالا دیگر فروخته نمی‌شود'
    else if (!row.variantKey && product.variants.some((v) => v.active)) issue = 'نوع کالا را دوباره انتخاب کنید'
    else if (product.access === 'MEMBERS' && !opens) issue = 'مخصوص اعضای ویژه'
    else if (row.accountKey && !independentAccountsAllowed(product, variant?.name || '')) issue = 'این نوع محصول دیگر حساب‌های مستقل نمی‌پذیرد؛ ردیف را بررسی کنید'
    else if (paused) issue = paused
    else if (limit === 0) issue = 'موجودی یا سقف خرید برای مجموع ردیف‌های این محصول کافی نیست'
    else if (row.quantity > limit) issue = `حداکثر ${limit.toLocaleString('fa-IR')} عدد قابل سفارش است`
    else if (price.currency !== currency) issue = 'واحد پول این کالا با بقیهٔ سبد یکسان نیست'
    else if (open && 'issue' in open) issue = open.issue
    else if (!answersComplete(readOrderFields(product.orderFields), variant?.name || '', answers)) issue = 'اطلاعات لازم این سفارش وارد نشده است؛ از صفحهٔ محصول دوباره به سبد اضافه کنید'
    if (issue) blocked = true
    const quantity = row.quantity
    const lineMinor = price.unitMinor * BigInt(quantity)
    if (!issue) {
      itemsMinor += lineMinor
      listMinor += (price.listMinor || price.unitMinor) * BigInt(quantity)
      if (product.kind === 'PHYSICAL') physicalMinor += lineMinor
      bundleLines.push({ productId: product.id, variantId: variant?.id ?? null, quantity, kind: product.kind, totalMinor: lineMinor })
    }
    let attributes: Record<string, string> = {}
    try { attributes = variant ? JSON.parse(variant.attributes || '{}') : {} } catch { attributes = {} }
    return {
      accountKey: row.accountKey, accountLabel: labels.get(row) || '',
      id: row.id, productId: product.id, variantId: variant?.id ?? null, slug: product.slug, name: product.name,
      variantName: variant?.name || '', attributes, image: product.image, brand: product.brand?.name || '', kind: product.kind, instant: deliversInstantly(product),
      quantity, maxQuantity: limit,
      purchaseInfo: readPurchaseInfo(product.purchaseInfo),
      unitPrice: minorToNumber(price.unitMinor, price.currency), listPrice: price.listMinor ? minorToNumber(price.listMinor, price.currency) : 0,
      lineTotal: minorToNumber(lineMinor, price.currency), currency: price.currency,
      inputs: maskAnswers(answers).map((answer) => ({ label: answer.label, value: answer.value })),
      openAmount: product.openAmount && row.openAmountMinor > 0n ? { amount: (Number(row.openAmountMinor) / 100).toFixed(2), currency: row.openCurrency } : null,
      issue,
    }
  })
  // With carriers on, the fee depends on the address and carrier chosen at checkout.
  const carrierSettings = physicalMinor > 0n ? await getCarrierSettings() : null
  const bundle = blocked ? null : await bundleDiscount(bundleLines)
  const bundleMinor = bundle?.amount ?? 0n
  const byAddress = !!carrierSettings?.enabled
  // What the shopper can be told while filling the cart: "X more and shipping is free in our city".
  const freeShipping = byAddress && carrierSettings ? freeShippingOffers(carrierSettings, new Date()).flatMap((offer) => {
    const minor = rialToMinor(offer.minRial, currency)
    return minor === null ? [] : [{ id: offer.id, label: offer.label, place: offer.place, min: minorToNumber(minor, currency) }]
  }) : []
  const shippingMinor = physicalMinor > 0n && !byAddress && !(await tierStanding(owner.userId))?.freeShipping ? shippingFeeMinor(await getDeliverySettings(), currency, physicalMinor - bundleMinor) : 0n
  return {
    // The browser keeps the guest token while lines wait, so they can still move.
    token: waiting && guestToken ? guestToken : cart.token,
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    currency,
    itemsTotal: minorToNumber(itemsMinor, currency),
    listTotal: minorToNumber(listMinor, currency),
    saving: minorToNumber(listMinor - itemsMinor, currency),
    shipping: minorToNumber(shippingMinor, currency),
    total: minorToNumber(itemsMinor + shippingMinor - bundleMinor, currency),
    ...(bundle ? { bundleOffer: { name: bundle.name, discount: minorToNumber(bundle.amount, currency), amountMinor: bundle.amount.toString() } } : {}),
    hasPhysical: lines.some((line) => line.kind === 'PHYSICAL' && !line.issue),
    shippingByAddress: byAddress,
    ...(freeShipping.length ? { freeShipping } : {}),
    blocked: blocked || overLimit > 0,
    ...(waiting ? { waiting } : {}),
    ...(overLimit ? { overLimit } : {}),
  }
}

/** Public cart DTO excludes the internal cleanup revisions. */
export async function cartView(owner: CartOwner): Promise<CartView> {
  return readCart(owner)
}

/** Number of items for the header badge (no pricing work). */
export async function cartCount(owner: CartOwner): Promise<number> {
  const token = validToken(owner.token)
  const where = owner.userId ? { cart: { userId: owner.userId } } : token ? { cart: { token, userId: null } } : null
  if (!where) return 0
  const sum = await db.cartLine.aggregate({ where, _sum: { quantity: true } })
  return sum._sum.quantity || 0
}

async function purchasable(productId: number, variantId: number | null, userId: number | null, client: Pick<Prisma.TransactionClient, 'product'> = db) {
  const product = await client.product.findUnique({ where: { id: productId }, include: { variants: { where: { active: true }, select: { id: true, name: true, stock: true } } } })
  if (!product || !isPublishedProduct(product) || !await userOpensAudience(product.audienceGroups, 'product', userId)) throw new StoreError('کالا پیدا نشد', 404, 'PRODUCT_NOT_FOUND')
  if (await ruleRefusal(userId, [{ ownerType: 'product', ownerId: productId }])) throw new StoreError('این محصول برای سطح اشتراک شما باز نیست', 403, 'MEMBERS_ONLY')
  if (product.variants.length && !variantId) throw new StoreError('نوع کالا را انتخاب کنید', 400, 'VARIANT_REQUIRED')
  const variant = variantId ? product.variants.find((v) => v.id === variantId) : null
  if (variantId && !variant) throw new StoreError('نوع انتخاب‌شده موجود نیست', 404, 'VARIANT_NOT_FOUND')
  return { product, limit: lineLimit(product.stock, variant ? variant.stock : null, product.maxPerOrder) }
}

/** `detail` is set for a product that asks its buyer something: it replaces the line instead of adding to it. */
type CartAddition = { accountKey?: string; accountRequestHash?: string; productId: number; variantId: number | null; quantity: number; detail?: { inputs: string; openAmountMinor: bigint; openCurrency: string } }

/** One canonical mutation path for ordinary capped additions and complete bundles. */
async function writeCartAdditions(tx: Prisma.TransactionClient, cartId: number, owner: CartOwner, requests: CartAddition[], strict: boolean, opens = false) {
  await lockCart(tx, cartId, owner)
  const lines = await tx.cartLine.findMany({ where: { cartId }, include: { product: { select: { currency: true } } } })
  const currencies = new Set(lines.map(line => line.product.currency))
  const additions = []
  const productTotals = new Map<number, number>(), variantTotals = new Map<string, number>()
  for (const line of lines) {
    productTotals.set(line.productId, (productTotals.get(line.productId) || 0) + line.quantity)
    const sku = `${line.productId}:${line.variantKey}`; variantTotals.set(sku, (variantTotals.get(sku) || 0) + line.quantity)
  }
  for (const request of requests) {
    const accountKey = request.accountKey || '', variantKey = request.variantId || 0, sku = `${request.productId}:${variantKey}`
    const existing = lines.find(line => line.productId === request.productId && line.variantKey === variantKey && line.accountKey === accountKey)
    if (accountKey && existing) {
      if (existing.accountRequestHash !== request.accountRequestHash) throw new StoreError('شناسهٔ این حساب با مشخصات دیگری ثبت شده است', 409, 'ACCOUNT_ADD_CHANGED')
      additions.push({ request, existing, quantity: existing.quantity, limited: false, replayed: true })
      continue
    }
    if (accountKey) await assertIndependentAccountsEnabled(tx)
    const { product, limit: unitLimit } = await purchasable(request.productId, request.variantId, owner.userId, tx)
    const paused = destinationPauseNotice(product, request.variantId, Date.now()) || preorderIssue(readPurchaseInfo(product.purchaseInfo).preorder)
    if (paused) throw new StoreError(paused, 409, 'STORE_DESTINATION_PAUSED')
    if (unitLimit === 0) throw new StoreError('این کالا ناموجود است', 409, 'OUT_OF_STOCK')
    if (accountKey && !independentAccountsAllowed(product, product.variants.find(row => row.id === variantKey)?.name || '')) throw new StoreError('حساب مستقل فقط برای خدمت دستیِ دارای مشخصات و بدون فروشندهٔ دیگر مجاز است')
    if (strict && product.access === 'MEMBERS' && !opens) throw new StoreError('این بسته مخصوص اعضای ویژه است', 403, 'MEMBERS_ONLY')
    currencies.add(product.currency)
    if (currencies.size > 1) throw new StoreError('کالاهای سبد باید با یک واحد پول قیمت‌گذاری شده باشند', 409, 'MIXED_CURRENCY')
    const otherProduct = (productTotals.get(product.id) || 0) - (existing?.quantity || 0), otherVariant = (variantTotals.get(sku) || 0) - (existing?.quantity || 0)
    const limit = Math.max(0, Math.min(unitLimit - otherVariant, lineLimit(product.stock, null, product.maxPerOrder) - otherProduct))
    const wanted = (request.detail ? 0 : existing?.quantity || 0) + request.quantity
    const quantity = Math.min(limit, wanted)
    if (quantity < 1 || (strict || !!accountKey) && quantity < wanted) throw new StoreError('موجودی یا سقف خرید برای مجموع ردیف‌های این محصول کافی نیست', 409, 'QUANTITY_LIMIT')
    productTotals.set(product.id, otherProduct + quantity); variantTotals.set(sku, otherVariant + quantity)
    additions.push({ request, existing, quantity, limited: quantity < wanted, replayed: false })
  }
  if (lines.length + additions.filter(item => !item.existing).length > MAX_CART_LINES) throw new StoreError('سبد خرید پر است', 409, 'CART_FULL')
  for (const { request, existing, quantity, replayed } of additions) {
    if (replayed) continue
    if (existing) await tx.cartLine.update({ where: { id: existing.id }, data: { quantity, ...request.detail } })
    else await tx.cartLine.create({ data: { cartId, productId: request.productId, variantKey: request.variantId || 0, accountKey: request.accountKey || '', accountRequestHash: request.accountRequestHash || '', quantity, ...request.detail } })
  }
  return additions
}

/** Adds an entire fixed selection or nothing; normal pricing/checkout stay unchanged. */
export async function addCartComponents(owner: CartOwner, requests: CartAddition[]) {
  if (!Array.isArray(requests) || requests.length < 2 || requests.length > 12) throw new StoreError('بسته نامعتبر است')
  const seen = new Set<string>()
  for (const request of requests) {
    if (!Number.isSafeInteger(request.productId) || request.productId <= 0 || (request.variantId !== null && (!Number.isSafeInteger(request.variantId) || request.variantId <= 0)) || !Number.isSafeInteger(request.quantity) || normalizeQuantity(request.quantity) < 1) throw new StoreError('بسته نامعتبر است')
    const key = `${request.productId}:${request.variantId || 0}`
    if (seen.has(key)) throw new StoreError('بسته دارای کالای تکراری است')
    seen.add(key)
    await purchasable(request.productId, request.variantId, owner.userId)
  }
  const member = owner.userId ? await isMember(owner.userId) : false
  const opens = await opensMembersOnly(owner.userId, member)
  const cart = await ensureCart(owner)
  await db.$transaction(tx => writeCartAdditions(tx, cart.id, { ...owner, token: cart.token }, requests, true, opens))
  return { token: cart.token, limited: false, productIds: requests.map(request => request.productId) }
}

/** Reviewed shared selections use the same strict cart write, with a transactional replay/version check. */
export async function addReviewedCartSelection(owner: CartOwner, requests: CartAddition[], beforeWrite: (tx: Prisma.TransactionClient, cartId: number) => Promise<boolean>) {
  if (!requests.length || requests.length > 50 || new Set(requests.map(row => `${row.productId}:${row.variantId || 0}`)).size !== requests.length) throw new StoreError('انتخاب سبد معتبر نیست')
  const member = owner.userId ? await isMember(owner.userId) : false
  const opens = await opensMembersOnly(owner.userId, member), cart = await ensureCart(owner)
  await db.$transaction(async tx => {
    await lockCart(tx, cart.id, { ...owner, token: cart.token })
    if (!await beforeWrite(tx, cart.id)) return
    await writeCartAdditions(tx, cart.id, { ...owner, token: cart.token }, requests, true, opens)
  }, { isolationLevel: 'Serializable' })
  return { token: cart.token }
}

/** Adds (or increases) a line. Returns the cart token. */
export async function addToCart(owner: CartOwner, input: { productId: unknown; variantId?: unknown; quantity?: unknown; inputs?: unknown; openAmount?: unknown; separateAccount?: unknown; requestKey?: unknown }) {
  const productId = Number(input.productId)
  const variantId = Number(input.variantId) || null
  if (!Number.isSafeInteger(productId) || productId <= 0) throw new StoreError('کالا مشخص نیست')
  const account = accountAddRequest(input)
  if (account) { const replay = await replayAccountAdd(db, owner, productId, variantId || 0, account); if (replay) return { ...replay, productIds: [] }; await assertIndependentAccountsEnabled(db) }
  let quantity = Math.max(1, normalizeQuantity(input.quantity ?? 1))
  // Keep the existing pre-creation validation; recheck after taking the cart lock.
  const available = await purchasable(productId, variantId, owner.userId)
  const paused = destinationPauseNotice(available.product, variantId, Date.now()) || preorderIssue(readPurchaseInfo(available.product.purchaseInfo).preorder)
  if (paused) throw new StoreError(paused, 409, 'STORE_DESTINATION_PAUSED')
  if (available.limit === 0) throw new StoreError('این کالا ناموجود است', 409, 'OUT_OF_STOCK')
  const variantName = available.product.variants.find(variant => variant.id === variantId)?.name || ''
  if (account && !independentAccountsAllowed(available.product, variantName)) throw new StoreError('حساب مستقل فقط برای خدمت دستیِ دارای مشخصات و بدون فروشندهٔ دیگر مجاز است')
  // A product that asks its buyer something: the answers and the typed amount are checked here and kept
  // on the line, encrypted. Adding it again replaces what was given before.
  const fields = readOrderFields(available.product.orderFields)
  let detail: CartAddition['detail']
  if (fields.length || available.product.openAmount) {
    try {
      const answers = validateAnswers(fields, variantName, input.inputs)
      const open = available.product.openAmount ? parseOpenAmount(available.product, input.openAmount) : null
      // The rate must be there before the line is: a service nobody can price is not put in the cart.
      if (open) { await openAmountPrice(available.product, open.amountMinor, open.currency); quantity = 1 }
      detail = { inputs: sealAnswers(answers), openAmountMinor: open?.amountMinor ?? 0n, openCurrency: open?.currency ?? '' }
    } catch (error) { asStoreError(error) }
  }
  const cart = await ensureCart(owner)
  return db.$transaction(async tx => {
    const [added] = await writeCartAdditions(tx, cart.id, { ...owner, token: cart.token }, [{ productId, variantId, quantity, detail, ...(account ? { accountKey: account.key, accountRequestHash: account.hash } : {}) }], false)
    return { token: cart.token, quantity: added.quantity, limited: added.limited, productIds: added.replayed ? [] : [productId] }
  })
}

/** Sets a line's quantity (0 removes it). */
export async function updateCartLine(owner: CartOwner, lineId: number, quantityInput: unknown) {
  const cart = await findCart(owner)
  if (!cart) throw new StoreError('این ردیف در سبد شما نیست', 404, 'LINE_NOT_FOUND')
  return db.$transaction(async tx => {
    await lockCart(tx, cart.id, owner)
    const line = await tx.cartLine.findFirst({ where: { id: lineId, cartId: cart.id } })
    if (!line) throw new StoreError('این ردیف در سبد شما نیست', 404, 'LINE_NOT_FOUND')
    const quantity = normalizeQuantity(quantityInput)
    if (quantity === 0) {
      await tx.cartLine.delete({ where: { id: line.id } })
      return { removed: true }
    }
    const found = await purchasable(line.productId, line.variantKey || null, owner.userId, tx).catch(() => null)
    const paused = found && (destinationPauseNotice(found.product, line.variantKey || null, Date.now()) || preorderIssue(readPurchaseInfo(found.product.purchaseInfo).preorder))
    if (paused && quantity > line.quantity) throw new StoreError(paused, 409, 'STORE_DESTINATION_PAUSED')
    // One payment per line: a typed foreign amount is not multiplied.
    const others = await tx.cartLine.findMany({ where: { cartId: cart.id, productId: line.productId, id: { not: line.id } }, select: { quantity: true, variantKey: true } })
    const otherProduct = others.reduce((sum,row) => sum + row.quantity, 0), otherSku = others.filter(row => row.variantKey === line.variantKey).reduce((sum,row) => sum + row.quantity, 0)
    const limit = found ? Math.max(0, Math.min(found.product.openAmount ? 1 : Number.MAX_SAFE_INTEGER, found.limit - otherSku, lineLimit(found.product.stock, null, found.product.maxPerOrder) - otherProduct)) : 0
    if (limit === 0) throw new StoreError('این کالا ناموجود است', 409, 'OUT_OF_STOCK')
    await tx.cartLine.update({ where: { id: line.id }, data: { quantity: Math.min(limit, quantity) } })
    return { removed: false, quantity: Math.min(limit, quantity) }
  })
}

export async function clearCart(owner: CartOwner) {
  const cart = await findCart(owner)
  if (cart) await db.$transaction(async tx => {
    await lockCart(tx, cart.id, owner)
    await tx.cartLine.deleteMany({ where: { cartId: cart.id } })
  })
}

/** Removes the purchased lines once an order was placed from the cart. */
export async function removePurchasedLines(owner: CartOwner, lineIds: number[], snapshot?: CartLineSnapshot[]) {
  const cart = await findCart(owner)
  if (cart && lineIds.length) await db.$transaction(async tx => {
    await lockCart(tx, cart.id, owner)
    await tx.cartLine.deleteMany({ where: {
      cartId: cart.id, id: { in: lineIds },
      ...(snapshot ? { OR: snapshot.map(row => ({ id: row.lineId, accountKey: row.accountKey || '', quantity: row.quantity, updatedAt: row.updatedAt })) } : {}),
    } })
  })
}

/** The lines checkout will buy (only lines without issues). */
export async function cartCheckoutLines(owner: CartOwner, readOnly = false) {
  const snapshot: CartLineSnapshot[] = []
  const view = await readCart(owner, snapshot, readOnly)
  if (!view.lines.length) throw new StoreError('سبد خرید شما خالی است', 409, 'CART_EMPTY')
  if (view.overLimit) throw new StoreError(`سبد خرید بیش از ${MAX_CART_LINES.toLocaleString('fa-IR')} ردیف دارد؛ ${view.overLimit.toLocaleString('fa-IR')} ردیف را حذف کنید`, 409, 'CART_FULL')
  if (view.blocked) throw new StoreError('بعضی کالاهای سبد قابل خرید نیستند؛ سبد را بررسی کنید', 409, 'CART_BLOCKED')
  return { view, snapshot, lines: view.lines.map((line) => {
    const kept = snapshot.find((row) => row.lineId === line.id)
    return { accountKey: line.accountKey, lineId: line.id, productId: line.productId, variantId: line.variantId, quantity: line.quantity, inputs: kept?.inputs || '', openAmountMinor: kept?.openAmountMinor ?? 0n, openCurrency: kept?.openCurrency || '' }
  }) }
}

/** Old guest carts are deleted after 60 days, owned carts after 180 days of inactivity. */
export async function pruneCarts(now = new Date()) {
  const day = 86_400_000
  const guests = await db.cart.deleteMany({ where: { userId: null, updatedAt: { lt: new Date(now.getTime() - 60 * day) } } })
  const owned = await db.cart.deleteMany({ where: { userId: { not: null }, updatedAt: { lt: new Date(now.getTime() - 180 * day) } } })
  return guests.count + owned.count
}
import { bundleDiscount, type BundlePriceLine } from '@/modules/store/server/bundle-discount'
