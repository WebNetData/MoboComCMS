import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { decryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { readDeliveryDetails, type DeliveryDetails, type DeliveryFileView } from '@/modules/store/domain/delivery-details'
import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { LINE_DELIVERY_LABEL, lineDeliveryMode, returnedLineQuantity, type LineDeliveryMode } from '@/modules/store/domain/line-delivery'
import { productFileAccess } from '@/modules/store/server/product-files'

export type CustomerLineDelivery = {
  lineId: number; line: number; productId: number | null; name: string; variantName: string; image: string; quantity: number; kind: string
  mode: LineDeliveryMode; staffFallback: boolean; status: string; statusLabel: string; version: number; deliveredAt: string | null; expiresAt: string | null
  canAccess: boolean; canComplete: boolean; purchaseInfo: ReturnType<typeof readPurchaseInfo>; details: DeliveryDetails | null; codes: string[]
  files: (DeliveryFileView & { href: string })[]; orderHref: string; supportHref: string; legacyShared: boolean
}

/** Exact-buyer, current money/refund gates precede any decryption. List mode never decrypts results. */
export async function customerOrderLineDeliveries(userId: number, orderId: number, includeDetails = false, reader: Prisma.TransactionClient = db): Promise<CustomerLineDelivery[]> {
  const order = await reader.order.findFirst({ where: { id: orderId, userId }, include: {
    invoice: { select: { status: true, paidAt: true } }, productDelivery: true,
    lines: { orderBy: { line: 'asc' }, include: { delivery: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } },
    returns: { where: { status: 'REFUNDED' }, select: { lines: true } },
  } })
  if (!order) return []
  const codes = await reader.productDigitalCode.findMany({ where: { orderId, returnedAt: null }, orderBy: { id: 'asc' }, select: { orderLine: true, productId: true, ...(includeDetails ? { secret: true } : {}), deliveredAt: true } })
  const uploads = await reader.orderDeliveryFile.findMany({ where: { orderId }, orderBy: { id: 'asc' }, select: { id: true, lineId: true, label: true, filename: true, sizeBytes: true } })
  const paid = order.status === 'PAID' && order.invoice?.status === 'PAID'
  const dead = ['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')
  const legacyShared = order.lines.length > 1 && order.lines.every(line => !line.deliveryMode) && order.productDelivery?.status === 'DELIVERED'
  return Promise.all(order.lines.map(async line => {
    const mode = lineDeliveryMode(line), purchaseInfo = readPurchaseInfo(line.purchaseInfo)
    const returned = returnedLineQuantity(line.line, line.quantity, order.returns)
    const held = codes.filter(code => code.orderLine === line.line && code.productId === line.productId)
    const result = line.delivery, shared = legacyShared && !result
    let status = 'PENDING', details: DeliveryDetails | null = null, files: CustomerLineDelivery['files'] = [], values: string[] = []
    let deliveredAt = result?.deliveredAt || null, expiresAt = result?.expiresAt || null
    let canAccess = paid && !dead && line.sellerStatus !== 'CANCELLED' && returned < line.quantity && !result?.erasedAt
    const legacySingle = !line.deliveryMode && order.lines.length === 1 && order.productDelivery?.status === 'DELIVERED'
    if (!paid) status = ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(order.status) ? 'RETURNED' : order.status === 'CANCELLED' ? 'CANCELLED' : 'UNPAID'
    else if (dead || line.sellerStatus === 'CANCELLED' || returned >= line.quantity) status = 'RETURNED'
    else if (mode === 'PHYSICAL') status = order.productDelivery?.status || 'PENDING'
    else if (mode === 'FILES' && line.productId) {
      const access = await productFileAccess(line.productId, userId)
      status = access?.open ? 'DELIVERED' : 'UNAVAILABLE'; canAccess &&= !!access?.open
      if (canAccess && includeDetails && access) files = access.files.map(file => ({ ...file, href: `/api/store/files/${file.id}` }))
      deliveredAt ||= status === 'DELIVERED' ? order.invoice?.paidAt || null : null
    } else if (result || legacySingle || shared || order.saleSource === 'COUNTER' && order.productDelivery?.status === 'DELIVERED') {
      status = 'DELIVERED'; deliveredAt ||= order.productDelivery?.deliveredAt || null
      if (canAccess && includeDetails && !shared) {
        const sealed = result?.digitalDelivery || (legacySingle ? order.productDelivery?.digitalDelivery : '')
        if (sealed) { try { details = readDeliveryDetails(decryptDigitalDelivery(sealed)) } catch { canAccess = false; status = 'UNAVAILABLE' } }
        files = uploads.filter(file => file.lineId === line.id || legacySingle && file.lineId === null).map(file => ({ ...file, sizeBytes: file.sizeBytes.toString(), href: `/api/store/orders/${order.id}/files/${file.id}` }))
      }
    } else if (mode === 'CODES' && held.length) {
      status = held.length >= line.quantity - returned ? 'DELIVERED' : 'PARTIAL'
      deliveredAt = held.find(code => code.deliveredAt)?.deliveredAt || null
    } else status = order.assigneeId ? 'PROCESSING' : 'PENDING'
    if (mode !== 'PHYSICAL' && !expiresAt && deliveredAt && purchaseInfo.validityDays > 0) expiresAt = new Date(deliveredAt.getTime() + purchaseInfo.validityDays * 86400000)
    if (expiresAt && expiresAt <= new Date() && ['DELIVERED', 'PARTIAL'].includes(status)) { status = 'EXPIRED'; canAccess = false }
    if (!['DELIVERED', 'PARTIAL'].includes(status)) canAccess = false
    if (canAccess && includeDetails && held.length) {
      try { values = held.map(row => decryptDigitalDelivery('secret' in row ? String(row.secret) : '')) } catch { values = []; canAccess = false; status = 'UNAVAILABLE' }
    }
    if (!canAccess) { details = null; files = []; values = [] }
    return { lineId: line.id, line: line.line, productId: line.productId, name: line.name, variantName: line.variantName, image: line.image, quantity: line.quantity, kind: line.kind,
      mode, staffFallback: mode === 'CODES' && line.product?.codesWhenEmpty === 'STAFF', status, statusLabel: LINE_DELIVERY_LABEL[status] || status, version: result?.version || 0, deliveredAt: deliveredAt?.toISOString() || null, expiresAt: expiresAt?.toISOString() || null,
      canAccess, canComplete: paid && !dead && line.kind === 'VIRTUAL' && !result && line.sellerStatus !== 'CANCELLED' && returned < line.quantity && (mode === 'MANUAL' || mode === 'CODES' && line.product?.codesWhenEmpty === 'STAFF' && !held.length) && status !== 'DELIVERED',
      purchaseInfo, details, codes: values, files, orderHref: `/dashboard/orders/${order.id}`, supportHref: `/dashboard/orders/${order.id}#order-conversation`, legacyShared: shared && mode === 'MANUAL' }
  }))
}
