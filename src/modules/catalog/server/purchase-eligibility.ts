import { db } from '@/platform/database/prisma'
import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'

const validId = (id: number) => Number.isSafeInteger(id) && id > 0
const purchasedProduct = (userId: number, productId: number) => ({
      userId, status: 'PAID', invoice: { status: 'PAID' },
      OR: [
        { lines: { some: { productId, quantity: { gt: 0 }, sellerStatus: { not: 'CANCELLED' } } } },
        { productId, lines: { none: {} } },
      ],
})

export async function eligibleProductOrderIds(userId: number, productId: number, activeAccess: boolean, orderId?: number, reader: Pick<typeof db, 'order'> = db) {
  if (![userId, productId].every(validId) || (orderId !== undefined && !validId(orderId))) return []
  const orders = await reader.order.findMany({
    where: { ...purchasedProduct(userId, productId), ...(orderId !== undefined && { id: orderId }) },
    select: { id: true, invoice: { select: { paidAt: true } }, productDelivery: { select: { status: true } }, lines: { where: { productId, sellerStatus: { not: 'CANCELLED' } }, select: { line: true, quantity: true, purchaseInfo: true, delivery: { select: { erasedAt: true, expiresAt: true } } } }, returns: { where: { status: 'REFUNDED' }, select: { lines: true } } },
  })
  return orders.filter(order => (order.lines.length ? order.lines : [{ line: 0, quantity: 1, purchaseInfo: '{}', delivery: null }]).some(line => {
    if (activeAccess) {
      if (['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) return false
      if (line.delivery?.erasedAt) return false
      const days = readPurchaseInfo(line.purchaseInfo).validityDays
      const expiresAt = line.delivery?.expiresAt || (days && order.invoice?.paidAt ? new Date(order.invoice.paidAt.getTime() + days * 86400000) : null)
      if (expiresAt && expiresAt <= new Date()) return false
    }
    let returned = 0
    for (const request of order.returns) {
      try {
        const choices = JSON.parse(request.lines)
        if (!Array.isArray(choices) || !choices.length) return false
        for (const choice of choices) { if (!Number.isSafeInteger(choice.line) || !Number.isSafeInteger(choice.quantity) || choice.quantity <= 0) return false; if (choice.line === line.line) returned += choice.quantity }
      } catch { return false }
    }
    return returned < line.quantity
  })).map(order => order.id)
}

/** Existing verified-buyer policy, including every item in a modern cart order. */
export async function hasVerifiedProductPurchase(userId: number, productId: number, unreturned = false, activeAccess = false): Promise<boolean> {
  if (![userId, productId].every(validId)) return false
  if (unreturned) return (await eligibleProductOrderIds(userId, productId, activeAccess)).length > 0
  const order = await db.order.findFirst({
    where: purchasedProduct(userId, productId),
    select: { id: true },
  })
  return Boolean(order)
}
