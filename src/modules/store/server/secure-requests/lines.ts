import type { Prisma } from '@prisma/client'
import { accountLineLabels } from '@/modules/store/domain/account-lines'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { StoreError } from '@/modules/store/domain/store'

export async function secureLineContext(tx: Prisma.TransactionClient, orderId: number) {
  const [lines, refunds] = await Promise.all([
    tx.orderLine.findMany({ where: { orderId }, orderBy: { line: 'asc' }, select: { id: true, line: true, productId: true, variantId: true, accountKey: true, accountLabel: true, name: true, kind: true, deliveryMode: true, quantity: true, sellerId: true, sellerStatus: true, delivery: { select: { id: true } } } }),
    tx.returnRequest.findMany({ where: { orderId, status: 'REFUNDED' }, select: { lines: true } }),
  ])
  const ordinals = accountLineLabels(lines), labels = new Map(lines.map(line => [line.id, `${line.name}${ordinals.get(line) ? ` · ${ordinals.get(line)}` : ` · ردیف ${(line.line + 1).toLocaleString('fa-IR')}`}`]))
  return { requiresLineSelection: lines.some(line => !!line.accountKey), labels,
    accountLines: lines.filter(line => line.kind === 'VIRTUAL' && line.deliveryMode === 'MANUAL' && line.sellerId === null && line.sellerStatus !== 'CANCELLED' && !line.delivery && returnedLineQuantity(line.line, line.quantity, refunds) < line.quantity).map(line => ({ lineId: line.id, label: labels.get(line.id)! })),
  }
}

export async function assertSecureLine(tx: Prisma.TransactionClient, orderId: number, rawLineId: unknown, opening = false) {
  const lineId = rawLineId === undefined || rawLineId === null ? null : rawLineId
  if (lineId !== null && (typeof lineId !== 'number' || !Number.isSafeInteger(lineId) || lineId < 1 || lineId > 2147483647)) throw new StoreError('ردیف حساب معتبر نیست')
  const context = await secureLineContext(tx, orderId)
  if (opening && context.requiresLineSelection && lineId === null) throw new StoreError('حساب مربوط به درخواست امن را انتخاب کنید', 400, 'SECURE_LINE_REQUIRED')
  if (lineId !== null && !context.accountLines.some(line => line.lineId === lineId)) throw new StoreError('این حساب دیگر برای درخواست امن در دسترس نیست', 409, 'SECURE_LINE_CLOSED')
  return lineId as number | null
}

export async function expireInactiveLineRequests(tx: Prisma.TransactionClient, orderId: number) {
  const context = await secureLineContext(tx, orderId)
  await tx.orderSecureRequest.updateMany({ where: { orderId, lineId: { not: null, notIn: context.accountLines.map(line => line.lineId) }, status: { in: ['OPEN','ANSWERED'] } }, data: { status: 'CANCELLED', encryptedValue: '' } })
}
