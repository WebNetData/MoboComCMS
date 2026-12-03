import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { normalizeCurrency, toMinor } from '@/shared/money'
import { isAutomaticTransfer } from '@/modules/billing/domain/auto-transfer'
import type { GatewayRuntime } from '@/modules/billing/server/gateways'
import { walletAmount, walletCurrency } from '@/modules/wallet/domain/units'
import {
  quoteStoreDeposit, storeDepositProductEligible, type StoreDepositQuote, type StoreDepositView,
} from '@/modules/store/domain/deposit-plan'
import { StoreError } from '@/modules/store/domain/store'

type Tx = Prisma.TransactionClient
type DepositLine = { productId: number | null; variantId?: number | null; kind: string; deliveryMode: string; quantity: number; sellerId: number | null }

export async function configuredStoreDeposit(client: Tx, lines: readonly DepositLine[], totalMinor: bigint, currency: string) {
  const [line] = lines
  if (lines.length !== 1 || !line?.productId || line.variantId || line.quantity !== 1 ||
    line.kind !== 'VIRTUAL' || line.deliveryMode !== 'MANUAL' || line.sellerId !== null) return null
  const product = await client.product.findUnique({
    where: { id: line.productId },
    select: {
      active: true, kind: true, digitalMode: true, pricingMode: true, stock: true, openAmount: true,
      purchaseInfo: true, sellerId: true, currency: true, storeDepositBps: true,
      variants: { where: { active: true }, take: 1, select: { id: true } },
    },
  })
  if (!product?.active || normalizeCurrency(product.currency) !== currency ||
    !storeDepositProductEligible({ ...product, hasVariants: product.variants.length > 0 })) return null
  return quoteStoreDeposit(totalMinor, currency, product.storeDepositBps)
}

export function eligibleStoreDepositGateway(gateway: GatewayRuntime | null, balanceMinor: bigint, currency: string) {
  if (!gateway?.id || balanceMinor <= 0n || gateway.feePercent || gateway.feeBps) return false
  if (gateway.provider === 'CARD_TRANSFER') return ['IRR', 'IRT', 'TMN'].includes(currency) && !isAutomaticTransfer(gateway)
  if (gateway.provider !== 'MANUAL' || normalizeCurrency(gateway.fiat) !== currency || !gateway.instructions.trim()) return false
  return balanceMinor >= (gateway.minAmountMinor || toMinor(gateway.minAmount || 0, currency))
}

/** Called only in the placement transaction, after the invoice-specific debit. */
export async function recordStoreDeposit(tx: Tx, orderId: number, invoiceId: number, quote: StoreDepositQuote) {
  const order = await tx.order.findFirst({
    where: { id: orderId, status: 'PENDING', saleSource: 'ONLINE', totalMinor: quote.totalMinor, currency: quote.currency },
    select: {
      userId: true, lines: { select: { productId: true, variantId: true, kind: true, deliveryMode: true, quantity: true, sellerId: true } },
      invoice: { select: { id: true, status: true, userId: true, totalMinor: true, currency: true, walletAppliedMinor: true, gatewayId: true } },
    },
  })
  if (!order?.userId || order.invoice?.id !== invoiceId || order.invoice.userId !== order.userId ||
    order.invoice.status !== 'UNPAID' || order.invoice.totalMinor !== quote.totalMinor ||
    order.invoice.currency !== quote.currency || order.invoice.walletAppliedMinor !== quote.depositMinor) {
    throw new StoreError('فاکتور بیعانه با سفارش سازگار نیست', 409, 'STORE_DEPOSIT_CHANGED')
  }
  const gatewayId = order.invoice.gatewayId
  await tx.$queryRaw`SELECT id FROM "Gateway" WHERE id = ${gatewayId} FOR SHARE`
  const gateway = gatewayId ? await tx.gateway.findUnique({ where: { id: gatewayId } }) : null
  if (!gateway?.active || !eligibleStoreDepositGateway(gateway, quote.balanceMinor, quote.currency) ||
    (gateway.provider === 'CARD_TRANSFER' && !await tx.bankAccount.count({ where: { active: true, collectionUse: 'GENERAL' } }))) {
    throw new StoreError('روش پرداخت مانده تغییر کرده است. سفارش را دوباره بررسی کنید.', 409, 'STORE_DEPOSIT_GATEWAY_CHANGED')
  }
  const current = await configuredStoreDeposit(tx, order.lines, quote.totalMinor, quote.currency)
  if (!current || current.bps !== quote.bps || current.depositMinor !== quote.depositMinor || current.balanceMinor !== quote.balanceMinor) {
    throw new StoreError('شرایط بیعانه تغییر کرده است. سفارش را دوباره بررسی کنید.', 409, 'STORE_DEPOSIT_CHANGED')
  }
  const debit = await tx.walletTx.aggregate({
    where: { userId: order.userId, orderId, invoiceId, type: 'PURCHASE', status: 'DONE', currency: walletCurrency(quote.currency) },
    _sum: { amountMinor: true },
    _count: true,
  })
  if (debit._count !== 1 || debit._sum.amountMinor !== -walletAmount(quote.depositMinor, quote.currency)) {
    throw new StoreError('برداشت بیعانه از کیف پول تأیید نشد', 409, 'STORE_DEPOSIT_WALLET_MISMATCH')
  }
  await tx.storeOrderDeposit.create({
    data: { orderId, invoiceId, depositMinor: quote.depositMinor, totalMinor: quote.totalMinor, currency: quote.currency, bps: quote.bps },
  })
}

/** Staff callers assert their current order scope first. */
export async function storeDepositSummary(orderId: number, userId?: number): Promise<StoreDepositView | null> {
  const row = await db.storeOrderDeposit.findFirst({
    where: { orderId, ...(userId === undefined ? {} : { order: { userId } }) },
    select: {
      currency: true, totalMinor: true, depositMinor: true,
      order: { select: { status: true } },
      invoice: { select: { number: true, status: true, dueAt: true } },
    },
  })
  if (!row) return null
  const status = row.invoice.status === 'UNPAID' && row.order.status === 'PENDING' ? 'AWAITING_BALANCE'
    : row.invoice.status === 'PAID' && ['PAID', 'COMPLETED'].includes(row.order.status) ? 'PAID' : 'CLOSED'
  return {
    currency: row.currency, totalMinor: row.totalMinor.toString(), depositMinor: row.depositMinor.toString(),
    balanceMinor: (row.totalMinor - row.depositMinor).toString(), status, invoiceNumber: row.invoice.number,
    availableUntil: row.invoice.dueAt?.toISOString() ?? null,
  }
}
