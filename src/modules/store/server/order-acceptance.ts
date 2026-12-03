import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { DEFAULT_ORDER_PAUSE_NOTICE, StoreError, type StoreSettings } from '@/modules/store/domain/store'
import { activeSalePause, readSalePauses, SalePauseError } from '@/modules/catalog/domain/sale-pauses'
import { preorderIssue, readPurchaseInfo } from '@/modules/store/domain/purchase-info'

type SaleProduct = { kind: string; digitalMode: string; sellerId: number | null; onlineSalePauses: string }

export function destinationPauseNotice(product: SaleProduct, variantId: number | null, now: number): string {
  if (product.kind !== 'VIRTUAL' || product.digitalMode !== 'MANUAL' || product.sellerId !== null) return ''
  try { return activeSalePause(readSalePauses(product.onlineSalePauses), variantId, now)?.notice || '' }
  catch (error) {
    if (error instanceof SalePauseError) return error.message
    throw error
  }
}

/** Recheck acceptance and previewed preorder terms under the Catalog row lock. */
export async function assertDestinationSalesOpen(tx: Prisma.TransactionClient, lines: readonly { productId: number; variantId: number | null; purchaseInfo?: string }[]) {
  if (!lines.length) return
  const ids = [...new Set(lines.map(line => line.productId))].sort((a, b) => a - b)
  if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '')) {
    await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`
  }
  const products = await tx.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, kind: true, digitalMode: true, sellerId: true, onlineSalePauses: true, purchaseInfo: true } })
  const byId = new Map(products.map(product => [product.id, product]))
  const now = Date.now()
  for (const line of lines) {
    const product = byId.get(line.productId)
    if (!product) continue
    const notice = destinationPauseNotice(product, line.variantId, now)
    if (notice) throw new StoreError(`${product.name}: ${notice}`, 409, 'STORE_DESTINATION_PAUSED')
    if (line.purchaseInfo === undefined) continue
    const current = readPurchaseInfo(product.purchaseInfo).preorder
    const previewed = readPurchaseInfo(line.purchaseInfo).preorder
    if (current?.expectedOn !== previewed?.expectedOn || current?.delayPolicy !== previewed?.delayPolicy) {
      throw new StoreError('شرایط پیش‌سفارش تغییر کرده است. بازبینی نهایی را دوباره انجام دهید.', 409, 'REVIEW_CHANGED')
    }
    const expired = preorderIssue(current, new Date(now))
    if (expired) throw new StoreError(`${product.name}: ${expired}`, 409, 'STORE_PREORDER_ENDED')
  }
}

export function orderPauseMessage(settings: Pick<StoreSettings, 'ordersPaused' | 'orderPauseNotice'>): string {
  return settings.ordersPaused ? settings.orderPauseNotice || DEFAULT_ORDER_PAUSE_NOTICE : ''
}

/** Read authoritative state without a fallback/cache before accepting a new online Store order. */
export async function assertStoreAcceptsOrders(client: Prisma.TransactionClient = db): Promise<void> {
  const stored = await client.setting.findUnique({ where: { key: 'store.merchandising.v1' }, select: { value: true } })
  if (!stored) return
  let value: unknown
  try { value = JSON.parse(stored.value) } catch { throw new StoreError('تنظیمات پذیرش سفارش در دسترس نیست؛ کمی بعد دوباره تلاش کنید', 503, 'STORE_SETTINGS_UNAVAILABLE') }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new StoreError('تنظیمات پذیرش سفارش نیاز به بررسی دارد', 503, 'STORE_SETTINGS_UNAVAILABLE')
  const settings = value as Record<string, unknown>
  if (settings.ordersPaused === true) {
    const notice = typeof settings.orderPauseNotice === 'string' ? settings.orderPauseNotice.replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, 300) : ''
    throw new StoreError(notice || DEFAULT_ORDER_PAUSE_NOTICE, 409, 'STORE_ORDERS_PAUSED')
  }
}
