import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { decryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { readDeliveryDetails, type DeliveryDetails, type DeliveryFileView } from '@/modules/store/domain/delivery-details'
import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { accountLineLabels } from '@/modules/store/domain/account-lines'
import { LINE_DELIVERY_LABEL, lineDeliveryMode, returnedLineQuantity, type LineDeliveryMode } from '@/modules/store/domain/line-delivery'
import { productFileAccess } from '@/modules/store/server/product-files'
import { deliveryVersion, type DeliveryVersionSummary } from './version'

export type CustomerLineDelivery = {
  accountLabel: string
  alternative: { id: number; title: string } | null
  lineId: number; line: number; productId: number | null; name: string; variantName: string; image: string; quantity: number; kind: string
  mode: LineDeliveryMode; staffFallback: boolean; status: string; statusLabel: string; version: number; deliveredAt: string | null; expiresAt: string | null
  currentVersion: number; versions: DeliveryVersionSummary[]; canRevise: boolean
  canAccess: boolean; canComplete: boolean; canEvaluate: boolean; canGift: boolean; purchaseInfo: ReturnType<typeof readPurchaseInfo>; details: DeliveryDetails | null; codes: string[]
  files: (DeliveryFileView & { href: string })[]; orderHref: string; supportHref: string; legacyShared: boolean
}

/** Exact-buyer, current money/refund gates precede any decryption. List mode never decrypts results. */
export async function customerOrderLineDeliveries(userId: number, orderId: number, includeDetails = false, reader: Prisma.TransactionClient = db, selected?: { lineId: number; version?: number }): Promise<CustomerLineDelivery[]> {
  const order = await reader.order.findFirst({ where: { id: orderId, userId }, include: {
    invoice: { select: { status: true, paidAt: true } }, productDelivery: true,
    lines: { orderBy: { line: 'asc' }, include: { delivery: { select: { version: true, digitalDelivery: includeDetails, deliveredAt: true, expiresAt: true, erasedAt: true, revisions: { orderBy: { version: 'desc' }, take: 49, select: { version: true, reason: true, createdAt: true, erasedAt: true } } } }, product: { select: { digitalMode: true, codesWhenEmpty: true } } } },
    returns: { where: { status: 'REFUNDED' }, select: { lines: true } },
    alternatives: { where: { status: 'ACCEPTED' }, take: 1, select: { id: true, lineId: true, title: true } },
  } })
  if (!order) return []
  if (selected?.version !== undefined) {
    const line = order.lines.find(item => item.id === selected.lineId)
    if (!line?.delivery || !deliveryVersion(line.delivery, selected.version)) return []
  }
  // History lists are metadata only. Fetch at most the selected/current revision
  // per line, rather than loading up to49 ciphertexts for every product summary.
  const targets = includeDetails ? order.lines.flatMap(line => {
    const version = (selected?.lineId === line.id ? selected.version : undefined) ?? line.delivery?.revisions[0]?.version ?? 1
    return line.delivery && !line.delivery.erasedAt && version > 1 ? [{ lineId: line.id, version }] : []
  }) : []
  const revisionSecrets = targets.length ? await reader.orderLineDeliveryRevision.findMany({ where: { OR: targets, erasedAt: null }, select: { lineId: true, version: true, digitalDelivery: true, fileIds: true } }) : []
  const secretByVersion = new Map(revisionSecrets.map(row => [`${row.lineId}:${row.version}`, row]))
  const codes = await reader.productDigitalCode.findMany({ where: { orderId, returnedAt: null }, orderBy: { id: 'asc' }, select: { orderLine: true, productId: true, ...(includeDetails ? { secret: true } : {}), recalledAt: true, deliveredAt: true } })
  const hideAggregateCodes = codes.some(code => code.recalledAt) && !order.productDelivery?.completionKey
  const uploads = await reader.orderDeliveryFile.findMany({ where: { orderId, recalledAt: null }, orderBy: { id: 'asc' }, select: { id: true, lineId: true, deliveryVersion: true, label: true, filename: true, sizeBytes: true } })
  const paid = order.status === 'PAID' && order.invoice?.status === 'PAID'
  const dead = ['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')
  const legacyShared = order.lines.length > 1 && order.lines.every(line => !line.deliveryMode) && order.productDelivery?.status === 'DELIVERED'
  const mixedPhysical = legacyShared && order.lines.some(line => line.kind === 'PHYSICAL')
  const accountLabels = accountLineLabels(order.lines)
  const scopedLines = selected ? order.lines.filter(line => line.id === selected.lineId) : order.lines
  return Promise.all(scopedLines.map(async line => {
    const mode = lineDeliveryMode(line), purchaseInfo = readPurchaseInfo(line.purchaseInfo)
    const returned = returnedLineQuantity(line.line, line.quantity, order.returns)
    const held = codes.filter(code => code.orderLine === line.line && code.productId === line.productId)
    const result = line.delivery, shared = legacyShared && !result
    const receipt = result ? deliveryVersion({ ...result, revisions: result.revisions.map(revision => ({ ...revision, ...secretByVersion.get(`${line.id}:${revision.version}`) })) }, selected?.lineId === line.id ? selected.version : undefined) : null
    let status = 'PENDING', details: DeliveryDetails | null = null, files: CustomerLineDelivery['files'] = [], values: string[] = []
    let giftableFiles = false
    let deliveredAt = receipt?.deliveredAt || result?.deliveredAt || null, expiresAt = result?.expiresAt || null
    let canAccess = paid && !dead && line.sellerStatus !== 'CANCELLED' && returned < line.quantity && !result?.erasedAt && (!result || !!receipt?.valid)
    const legacySingle = !line.deliveryMode && order.lines.length === 1 && order.productDelivery?.status === 'DELIVERED'
    if (!paid) status = ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(order.status) ? 'RETURNED' : order.status === 'CANCELLED' ? 'CANCELLED' : 'UNPAID'
    else if (dead || line.sellerStatus === 'CANCELLED' || returned >= line.quantity) status = 'RETURNED'
    else if (mode === 'PHYSICAL') status = order.productDelivery?.status || 'PENDING'
    else if (mode === 'FILES' && line.productId) {
      const access = await productFileAccess(line.productId, userId, orderId)
      status = access?.open ? 'DELIVERED' : 'UNAVAILABLE'; canAccess &&= !!access?.open
      giftableFiles = access?.reason === 'purchased' && !!access.files.length && !result
      if (canAccess && includeDetails && access) files = access.files.map(file => ({
        ...file, href: `/api/store/files/${file.id}${access.reason === 'purchased' ? `?order=${orderId}` : ''}`,
      }))
      deliveredAt ||= status === 'DELIVERED' ? order.invoice?.paidAt || null : null
    } else if (result || legacySingle || shared || order.saleSource === 'COUNTER' && order.productDelivery?.status === 'DELIVERED') {
      status = 'DELIVERED'; deliveredAt ||= order.productDelivery?.deliveredAt || null
      if (canAccess && includeDetails && !shared) {
        const sealed = result ? receipt?.digitalDelivery : legacySingle && !hideAggregateCodes ? order.productDelivery?.digitalDelivery : ''
        if (sealed) { try { details = readDeliveryDetails(decryptDigitalDelivery(sealed)) } catch { canAccess = false; status = 'UNAVAILABLE' } }
        files = uploads.filter(file => (file.lineId === line.id || legacySingle && file.lineId === null) && (receipt?.fileIds ? receipt.fileIds.includes(file.id) : file.deliveryVersion === null)).map(({ deliveryVersion: _version, ...file }) => ({ ...file, sizeBytes: file.sizeBytes.toString(), href: `/api/store/orders/${order.id}/files/${file.id}${receipt && (receipt.version > 1 || selected) ? `?version=${receipt.version}` : ''}` }))
      }
    } else if (mode === 'CODES' && held.length) {
      status = held.length >= line.quantity - returned ? 'DELIVERED' : 'PARTIAL'
      deliveredAt = held.find(code => code.deliveredAt)?.deliveredAt || null
    } else status = order.assigneeId ? 'PROCESSING' : 'PENDING'
    const ambiguousLegacyDelivery = shared && mixedPhysical && (mode === 'MANUAL' || mode === 'CODES' && held.length < line.quantity)
    const canEvaluate = status === 'DELIVERED' && canAccess && selected?.version === undefined && returned === 0 && line.sellerId === null && order.saleSource === 'ONLINE' && !ambiguousLegacyDelivery
    if (mode !== 'PHYSICAL' && !expiresAt && deliveredAt && purchaseInfo.validityDays > 0) expiresAt = new Date(deliveredAt.getTime() + purchaseInfo.validityDays * 86400000)
    if (expiresAt && expiresAt <= new Date() && ['DELIVERED', 'PARTIAL'].includes(status)) { status = 'EXPIRED'; canAccess = false }
    if (!['DELIVERED', 'PARTIAL'].includes(status)) canAccess = false
    if (canAccess && includeDetails && held.length) {
      try { values = held.filter(row => !row.recalledAt).map(row => decryptDigitalDelivery('secret' in row ? String(row.secret) : '')) } catch { values = []; canAccess = false; status = 'UNAVAILABLE' }
    }
    if (!canAccess) { details = null; files = []; values = [] }
    const giftableCodes = mode === 'CODES' && purchaseInfo.format === 'CODE' && !result && !shared &&
      (includeDetails ? values.length === 1 : held.filter(code => !code.recalledAt).length === 1)
    const canGift = canAccess && status === 'DELIVERED' && (giftableFiles || giftableCodes) &&
      line.kind === 'VIRTUAL' && line.sellerId === null && line.quantity === 1 && returned === 0 && order.saleSource === 'ONLINE'
    const choice = order.alternatives[0]
    return { accountLabel: accountLabels.get(line) || '', alternative: choice?.lineId === line.id ? { id: choice.id, title: choice.title } : null,
      lineId: line.id, line: line.line, productId: line.productId, name: line.name, variantName: line.variantName, image: line.image, quantity: line.quantity, kind: line.kind,
      mode, staffFallback: mode === 'CODES' && line.product?.codesWhenEmpty === 'STAFF', status, statusLabel: LINE_DELIVERY_LABEL[status] || status, version: receipt?.version || 0, currentVersion: receipt?.currentVersion || 0, versions: receipt?.versions || [], canRevise: canAccess && !!result && (mode === 'MANUAL' || mode === 'CODES' && line.product?.codesWhenEmpty === 'STAFF' && !held.length) && (receipt?.currentVersion || 0) < 50, deliveredAt: deliveredAt?.toISOString() || null, expiresAt: expiresAt?.toISOString() || null,
      canAccess, canEvaluate, canGift, canComplete: paid && !dead && line.kind === 'VIRTUAL' && !result && line.sellerStatus !== 'CANCELLED' && returned < line.quantity && (mode === 'MANUAL' || mode === 'CODES' && line.product?.codesWhenEmpty === 'STAFF' && !held.length) && status !== 'DELIVERED',
      purchaseInfo, details, codes: values, files, orderHref: `/dashboard/orders/${order.id}`, supportHref: `/dashboard/orders/${order.id}#order-conversation`, legacyShared: shared && mode === 'MANUAL' }
  }))
}
