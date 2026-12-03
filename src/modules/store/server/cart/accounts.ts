import type { Prisma } from '@prisma/client'
import { accountRequestKey } from '@/modules/store/domain/account-lines'
import { readJsonSetting } from '@/modules/settings/server'
import { StoreError, normalizeStoreSettings } from '@/modules/store/domain/store'
import { digitalFingerprint } from '@/modules/catalog/server/digital-delivery'

export async function assertIndependentAccountsEnabled(tx: Pick<Prisma.TransactionClient,'setting'>) {
  if (!normalizeStoreSettings(await readJsonSetting('store.merchandising.v1', tx)).independentAccountsEnabled) throw new StoreError('ثبت حساب جداگانه در این فروشگاه فعال نیست', 403, 'ACCOUNT_ORDERS_DISABLED')
}

export function accountAddRequest(input: { separateAccount?: unknown; requestKey?: unknown; productId: unknown; variantId?: unknown; quantity?: unknown; inputs?: unknown; openAmount?: unknown }) {
  if (input.separateAccount === undefined || input.separateAccount === false) return null
  const key = accountRequestKey(input.requestKey), quantity = Number(input.quantity ?? 1), productId = Number(input.productId), variantId = input.variantId === undefined || input.variantId === null ? 0 : Number(input.variantId)
  if (input.separateAccount !== true || !key || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2147483647 || !Number.isSafeInteger(productId) || productId < 1 || productId > 2147483647 || !Number.isSafeInteger(variantId) || variantId < 0 || variantId > 2147483647) throw new StoreError('شناسه یا مشخصات حساب مستقل معتبر نیست')
  const inputs = input.inputs && typeof input.inputs === 'object' && !Array.isArray(input.inputs) ? Object.entries(input.inputs).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0) : input.inputs ?? null
  const open = input.openAmount && typeof input.openAmount === 'object' ? input.openAmount as Record<string, unknown> : null
  return { key, hash: digitalFingerprint(JSON.stringify({ productId, variantId, quantity, inputs, openAmount: open ? { amount: open.amount, currency: open.currency } : null })) }
}

/** A UUID is never cart ownership; bind it to the owned or still-guest browser cart. */
export async function replayAccountAdd(tx: Pick<Prisma.TransactionClient,'cartLine'>, owner: { userId: number | null; token: string | null }, productId: number, variantKey: number, account: { key: string; hash: string }) {
  const row = await tx.cartLine.findFirst({ where: { productId, variantKey, accountKey: account.key, cart: { is: { OR: [ ...(owner.userId ? [{ userId: owner.userId }] : []), ...(owner.token && /^[A-Za-z0-9_-]{20,64}$/.test(owner.token) ? [{ userId: null, token: owner.token }] : []) ] } } }, include: { cart: { select: { token: true } } } })
  if (!row) return null
  if (row.accountRequestHash !== account.hash) throw new StoreError('شناسهٔ این حساب قبلاً با اطلاعات دیگری ثبت شده است', 409, 'ACCOUNT_ADD_CHANGED')
  return { token: row.cart.token, quantity: row.quantity, limited: false, replayed: true }
}

export type AccountCheckoutLine = { lineId?: number; accountKey?: string; productId: number; variantId?: number | null; quantity?: number; inputs?: string | null; openAmountMinor?: bigint | null; openCurrency?: string | null }

/** Additional line identity never authorizes another buyer's cart or arbitrary sealed inputs. */
export async function assertAccountCheckoutLines(tx: Prisma.TransactionClient, userId: number, requested: readonly AccountCheckoutLine[], options: { claim?: boolean; previewGuestToken?: string } = {}) {
  if (!requested.some(row => !!row.accountKey)) return
  if (options.claim) await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`
  const ids = requested.flatMap(row => row.lineId === undefined ? [] : [row.lineId])
  if (ids.length !== requested.length || new Set(ids).size !== ids.length || ids.some(id => !Number.isSafeInteger(id) || id < 1 || id > 2147483647)) throw new StoreError('ردیف‌های حساب را از سبد خودتان انتخاب کنید', 409, 'CART_CHANGED')
  const owned = await tx.cart.findUnique({ where: { userId }, select: { id: true } })
  const guestToken = options.previewGuestToken
  const guest = !owned && !options.claim && guestToken && /^[A-Za-z0-9_-]{20,64}$/.test(guestToken)
    ? await tx.cart.findFirst({ where: { token: guestToken, userId: null }, select: { id: true } }) : null
  const cart = owned || guest
  if (!cart) throw new StoreError('سبد حساب‌ها تغییر کرده است؛ دوباره بررسی کنید', 409, 'CART_CHANGED')
  const rows = await tx.cartLine.findMany({ where: { id: { in: ids }, cartId: cart.id, cart: { is: { userId: owned ? userId : null } } } })
  if (rows.length !== ids.length) throw new StoreError('سبد حساب‌ها تغییر کرده است؛ دوباره بررسی کنید', 409, 'CART_CHANGED')
  for (const want of requested) {
    const row = rows.find(item => item.id === want.lineId)
    if (!row || row.productId !== want.productId || row.variantKey !== (want.variantId || 0) || row.quantity !== (want.quantity ?? 1) || row.accountKey !== (want.accountKey || '') || row.inputs !== (want.inputs || '') || row.openAmountMinor !== (want.openAmountMinor ?? 0n) || row.openCurrency !== (want.openCurrency || '')) throw new StoreError('مشخصات یکی از حساب‌ها در سبد تغییر کرده است؛ بازبینی را تکرار کنید', 409, 'CART_CHANGED')
  }
}
