import { db } from '@/platform/database/prisma'
import type { Invoice, Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { maskSecret } from '@/modules/billing/server/gateways'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { walletCurrency, walletAmount } from '@/modules/wallet/domain/units'
import { bpsAmount, formatMoney, legacyNumber, minorToDecimal, minorToNumber, normalizeCurrency, toMinor, BASE_CURRENCY } from '@/shared/money'
import { emitExtensionEvent } from '@/extensions/server/runtime'
import { logEvent } from '@/platform/observability/logger'
import { invoicePaidEvent } from '@/modules/notifications/server/inbox'

export const INVOICE_STATUSES = ['DRAFT', 'UNPAID', 'PAID', 'VOID', 'REFUNDED'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]
export const EXPENSE_CATEGORIES = ['SERVER', 'MARKETING', 'SALARY', 'PAYMENT_FEE', 'OTHER'] as const

export function invoiceTotalMinor(subtotalMinor: bigint, discountMinor = 0n, taxMinor = 0n) {
  const result = subtotalMinor - discountMinor + taxMinor
  return result > 0n ? result : 0n
}

/** Legacy boundary helper. New business logic should use *Minor fields. */
export function invoiceTotal(subtotal: number, discount = 0, tax = 0, currency = BASE_CURRENCY) {
  const code = normalizeCurrency(currency)
  return minorToNumber(invoiceTotalMinor(toMinor(subtotal, code), toMinor(discount, code), toMinor(tax, code)), code)
}

/** A paid order, for the automation rules that start from it (kind, amount, what was bought). Never throws. */
async function announcePaidOrder(orderId: number) {
  try {
    const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true, userId: true, totalMinor: true, currency: true, planId: true, productId: true, meta: true, lines: { select: { name: true }, take: 5 } } })
    if (!order) return
    let meta: Record<string, unknown> = {}
    try { meta = JSON.parse(order.meta || '{}') } catch { meta = {} }
    if (meta.kind === 'store-supplement') {
      await (await import('@/modules/store/server/order-services')).notifyServiceChargePaid(orderId)
      return
    }
    const kind = typeof meta.kind === 'string' && ['form', 'content', 'membership'].includes(meta.kind) ? meta.kind : order.planId ? 'plan' : 'product'
    const { emitAutomation } = await import('@/modules/automation/server/engine')
    await emitAutomation('order.paid', `order:${order.id}`, order.userId, { order_id: order.id, amount: minorToNumber(order.totalMinor, order.currency), currency: order.currency, kind, items: order.lines.map((line) => line.name).join('، ') })
  } catch { /* the payment stands; a rule simply does not hear of it */ }
}

/** Atomic monotonic sequence, safe under concurrent invoice creation. */
export async function nextInvoiceNumber(client: Prisma.TransactionClient | typeof db = db): Promise<string> {
  const year = new Date().getFullYear()
  const counter = await client.invoiceSequence.upsert({
    where: { year },
    create: { year, value: 1 },
    update: { value: { increment: 1 } },
  })
  // Prefix is configurable (INVOICE_PREFIX); the yearly counter keeps numbers unique across prefix changes.
  const prefix = (process.env.INVOICE_PREFIX || 'MB').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'MB'
  return `${prefix}-${year}-${String(counter.value).padStart(6, '0')}`
}

export interface CreateInvoiceForOrderInput {
  orderId?: number | null
  userId: number | null
  saleSource?: 'ONLINE' | 'COUNTER'
  planId?: number | null
  productId?: number | null
  subtotal: number | string
  discount?: number | string
  tax?: number | string
  currency?: string
  gatewayId?: number | null
  notes?: string
  status?: InvoiceStatus
  createdBy?: number | null
  kind?: 'BILLING' | 'WALLET_TOPUP' | 'PAY_COLLECTION'
  walletApplied?: number | string
  idempotencyKey?: string | null
  dueDays?: number
}

export function invoiceDueMinor(invoice: { totalMinor: bigint; walletAppliedMinor?: bigint | null }) {
  const due = invoice.totalMinor - (invoice.walletAppliedMinor || 0n)
  return due > 0n ? due : 0n
}

export function invoiceDue(invoice: { totalMinor?: bigint; walletAppliedMinor?: bigint | null; total: number; walletApplied?: number | null; currency?: string }) {
  const currency = normalizeCurrency(invoice.currency || 'USD')
  if (typeof invoice.totalMinor === 'bigint') return minorToNumber(invoiceDueMinor({ totalMinor: invoice.totalMinor, walletAppliedMinor: invoice.walletAppliedMinor }), currency)
  return Math.max(0, invoice.total - (invoice.walletApplied || 0))
}

export async function createInvoiceForOrder(input: CreateInvoiceForOrderInput, client: Prisma.TransactionClient | typeof db = db) {
  const currency = normalizeCurrency(input.currency || BASE_CURRENCY)
  const subtotalMinor = toMinor(input.subtotal, currency)
  const discountMinor = toMinor(input.discount || 0, currency)
  const taxMinor = toMinor(input.tax || 0, currency)
  const totalMinor = invoiceTotalMinor(subtotalMinor, discountMinor, taxMinor)
  const walletAppliedMinor = toMinor(input.walletApplied || 0, currency)
  const collection = input.kind === 'PAY_COLLECTION'
  if (collection && (input.userId !== null || input.orderId || input.planId || input.productId || walletAppliedMinor !== 0n || currency !== 'IRR' || input.saleSource === 'COUNTER')) throw new Error('invalid merchant collection invoice')
  if (!collection && input.userId === null && (input.saleSource !== 'COUNTER' || !input.orderId || walletAppliedMinor !== 0n)) throw new Error('counter invoice requires an order and no wallet credit')
  if (walletAppliedMinor < 0n || walletAppliedMinor > totalMinor) throw new Error('invalid wallet credit on invoice')
  const dueDays = Math.max(0, Math.min(365, Number(input.dueDays ?? 1) || 0))

  if (input.idempotencyKey) {
    const existing = await client.invoice.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
    if (existing) return existing
  }

  return client.invoice.create({
    data: {
      number: await nextInvoiceNumber(client),
      userId: input.userId,
      saleSource: input.saleSource || 'ONLINE',
      orderId: input.orderId ?? null,
      planId: input.planId || null,
      productId: input.productId || null,
      subtotal: legacyNumber(subtotalMinor, currency),
      subtotalMinor,
      discount: legacyNumber(discountMinor, currency),
      discountMinor,
      tax: legacyNumber(taxMinor, currency),
      taxMinor,
      total: legacyNumber(totalMinor, currency),
      totalMinor,
      walletApplied: legacyNumber(walletAppliedMinor, currency),
      walletAppliedMinor,
      currency,
      idempotencyKey: input.idempotencyKey || null,
      status: input.status || 'UNPAID',
      kind: input.kind || 'BILLING',
      gatewayId: input.gatewayId || null,
      notes: input.notes || '',
      createdBy: input.createdBy ?? null,
      dueAt: new Date(Date.now() + dueDays * 24 * 3600_000),
    },
  })
}

export interface MarkPaidInput {
  /** Generic staff settlement must not bypass collection review. */
  genericManualReview?: true
  /** Trusted composed settlement only: separate externally received portions, summing to amount. */
  allocations?: { provider: 'CASH' | 'CARD'; amountMinor: bigint; reference: string }[]
  invoiceId: number
  gatewayId?: number | null
  providerTxnId?: string
  cryptoCurrency?: string
  cryptoAmount?: string
  /** Gateway portion only. */
  amount?: number | string
  raw?: unknown
  feePercent?: number
  feeBps?: number
  provider?: string
}

/**
 * Atomically claims an invoice for settlement. Repeated callbacks return
 * `alreadyPaid` and never duplicate ledger rows or order settlement.
 */
export async function markInvoicePaid(input: MarkPaidInput, client?: Prisma.TransactionClient) {
  const settle = async (tx: Prisma.TransactionClient) => {
    // Collection creation locks the same invoice before inserting its quote.
    if (input.genericManualReview) await tx.invoice.updateMany({ where: { id: input.invoiceId, status: { in: ['UNPAID', 'DRAFT'] } }, data: { totalMinor: { increment: 0n } } })
    const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId } })
    if (!invoice) return { ok: false as const, message: 'invoice not found' }
    if (invoice.status === 'PAID') return { ok: true as const, alreadyPaid: true, invoice }
    if (!['UNPAID', 'DRAFT'].includes(invoice.status)) return { ok: false as const, message: `invoice is ${invoice.status}` }
    if (input.genericManualReview && await tx.payBaleCollection.findFirst({ where: { invoiceId: invoice.id }, select: { id: true } })) {
      throw new PayError('این فاکتور درخواست کارت‌به‌کارت دارد؛ از بخش بررسی رسید یا تطبیق واریز تأیید کنید.', 409)
    }

    const currency = normalizeCurrency(invoice.currency)
    const creditMinor = invoice.walletAppliedMinor || toMinor(invoice.walletApplied || 0, currency)
    const dueMinor = invoiceDueMinor({ totalMinor: invoice.totalMinor || toMinor(invoice.total, currency), walletAppliedMinor: creditMinor })
    const amountMinor = input.amount === undefined ? dueMinor : toMinor(input.amount, currency)
    if (amountMinor < 0n) return { ok: false as const, message: 'payment amount cannot be negative' }
    const totalPaidMinor = creditMinor + amountMinor
    const totalMinor = invoice.totalMinor || toMinor(invoice.total, currency)
    if (totalPaidMinor < totalMinor) return { ok: false as const, message: 'invoice is not fully paid' }
    if (invoice.orderId !== null) {
      const deposit = await tx.storeOrderDeposit.findUnique({
        where: { invoiceId: invoice.id }, select: { orderId: true, depositMinor: true, totalMinor: true, currency: true },
      })
      if (deposit && (deposit.orderId !== invoice.orderId || deposit.currency !== currency ||
        deposit.depositMinor !== creditMinor || deposit.totalMinor !== totalMinor || amountMinor !== deposit.totalMinor - deposit.depositMinor)) {
        return { ok: false as const, message: 'مبلغ پرداخت باید دقیقاً با ماندهٔ فاکتور بیعانه برابر باشد' }
      }
      if (totalPaidMinor > totalMinor && await tx.orderServiceCharge.count({
        where: { childOrderId: invoice.orderId, alternative: { isNot: null } },
      })) {
        return { ok: false as const, message: 'پرداخت باید دقیقاً برابر مبلغ فاکتور اختلاف قیمت باشد' }
      }
    }
    if (invoice.kind === 'PAY_COLLECTION' && (amountMinor !== totalMinor || creditMinor !== 0n)) return { ok: false as const, message: 'merchant payment requires the exact total' }
    const feeBps = Number.isInteger(input.feeBps) ? Number(input.feeBps) : Math.round((Number(input.feePercent) || 0) * 100)
    const feeMinor = bpsAmount(amountMinor, feeBps)
    const now = new Date()

    const claimed = await tx.invoice.updateMany({
      where: { id: invoice.id, status: { in: ['UNPAID', 'DRAFT'] } },
      data: {
        status: 'PAID',
        paidAt: now,
        paidAmount: legacyNumber(totalPaidMinor, currency),
        paidAmountMinor: totalPaidMinor,
        paidCrypto: input.cryptoCurrency || invoice.paidCrypto,
        providerTxnId: input.providerTxnId || invoice.providerTxnId,
        gatewayId: input.gatewayId ?? invoice.gatewayId,
      },
    })
    if (claimed.count !== 1) {
      // Lost the claim: only "another settlement got there first" is a success. An invoice that was
      // voided meanwhile is not paid, and reporting it as paid would have its order fulfilled.
      const fresh = await tx.invoice.findUnique({ where: { id: invoice.id } })
      if (fresh?.status === 'PAID') return { ok: true as const, alreadyPaid: true, invoice: fresh }
      return { ok: false as const, message: `invoice is ${fresh?.status || 'missing'}` }
    }

    if (input.genericManualReview && invoice.kind === 'WALLET_TOPUP' && invoice.userId !== null) {
      const pending = await tx.walletTx.findFirst({ where: { invoiceId: invoice.id, type: 'TOPUP', status: { not: 'FAILED' } }, orderBy: { id: 'desc' } })
      const credit = await moveWallet({ userId: invoice.userId, amount: minorToDecimal(invoice.totalMinor, currency), currency, type: 'TOPUP', invoiceId: invoice.id,
        description: `Wallet top-up ${invoice.number}`, txId: pending?.id ?? null, idempotencyKey: pending ? undefined : `wallet-topup-invoice:${invoice.id}` }, tx)
      if (!credit.ok) throw new PayError(credit.message || 'wallet top-up failed', 409)
    }

    const gateway = input.gatewayId ? await tx.gateway.findUnique({ where: { id: input.gatewayId } }) : null

    if (creditMinor > 0n) {
      await tx.payment.create({
        data: {
          userId: invoice.userId,
          orderId: invoice.orderId,
          invoiceId: invoice.id,
          gatewayId: null,
          provider: 'WALLET',
          providerTxnId: '',
          eventKey: `invoice:${invoice.id}:wallet`,
          amount: legacyNumber(creditMinor, currency),
          amountMinor: creditMinor,
          currency,
          fee: 0,
          feeMinor: 0n,
          status: 'CONFIRMED',
          raw: JSON.stringify({ source: 'wallet-credit', invoice: invoice.number }),
          confirmedAt: now,
        },
      })
    }

    const allocations = input.allocations || (amountMinor > 0n ? [{ provider: input.provider || gateway?.provider || 'MANUAL', amountMinor, reference: input.providerTxnId || '' }] : [])
    if (input.allocations && (allocations.some(row => row.amountMinor <= 0n) || allocations.reduce((sum,row)=>sum+row.amountMinor,0n) !== amountMinor || new Set(allocations.map(row=>row.provider)).size !== allocations.length)) throw new Error('invalid payment allocations')
    for (const allocation of allocations) {
      const provider = allocation.provider
      const providerTxnId = allocation.reference
      await tx.payment.create({
        data: {
          userId: invoice.userId,
          orderId: invoice.orderId,
          invoiceId: invoice.id,
          gatewayId: gateway?.id ?? invoice.gatewayId,
          provider,
          providerTxnId,
          eventKey: `invoice:${invoice.id}:payment:${provider}:${providerTxnId || 'manual'}`,
          amount: legacyNumber(allocation.amountMinor, currency),
          amountMinor: allocation.amountMinor,
          currency,
          cryptoCurrency: input.cryptoCurrency || '',
          cryptoAmount: input.cryptoAmount || '',
          fee: legacyNumber(input.allocations ? 0n : feeMinor, currency),
          feeMinor: input.allocations ? 0n : feeMinor,
          status: 'CONFIRMED',
          raw: JSON.stringify(input.raw ?? {}),
          confirmedAt: now,
        },
      })
    }

    if (invoice.orderId) {
      const paidOrder = await tx.order.updateMany({
        where: { id: invoice.orderId, status: 'PENDING' },
        data: {
          status: 'PAID',
          paidCrypto: input.cryptoCurrency || undefined,
          paidAmount: input.cryptoAmount || String(legacyNumber(totalPaidMinor, currency)),
        },
      })
      if (paidOrder.count !== 1 && (await tx.order.findUnique({ where: { id: invoice.orderId }, select: { status: true } }))?.status !== 'PAID') throw new Error('order is no longer payable')
      await tx.promotionRedemption.updateMany({ where: { orderId: invoice.orderId, status: 'RESERVED' }, data: { status: 'USED' } })
    }

    if (invoice.kind === 'PAY_COLLECTION') await (await import('@/modules/billing/server/pay')).creditPayInvoice(tx, invoice.id)
    const settled = await tx.invoice.findUnique({ where: { id: invoice.id } })
    return { ok: true as const, alreadyPaid: false, invoice: settled || invoice }
  }
  const result = await (client ? settle(client) : db.$transaction(settle))
  if (!client && result.ok && !result.alreadyPaid) await publishInvoiceSettlement(result.invoice)
  return result
}

/** Publish after committing a composed settlement. */
export async function publishInvoiceSettlement(invoice: Invoice) {
  await invoicePaidEvent(invoice).catch(error => logEvent('error', 'inbox.payment_failed', { invoiceId: invoice.id, error }))
  logEvent('info', 'payment.settled', { invoiceId: invoice.id, orderId: invoice.orderId, userId: invoice.userId, totalMinor: invoice.paidAmountMinor, currency: invoice.currency })
  void import('@/modules/sms/server/sms').then(({ notifyAdmins }) => notifyAdmins('ADMIN_ORDER', { invoice: invoice.number, amount: formatMoney(invoice.paidAmountMinor, invoice.currency, 'fa-IR') }))
    .catch(error => logEvent('error', 'sms.admin_failed', { invoiceId: invoice.id, error }))
  if (invoice.orderId) await announcePaidOrder(invoice.orderId)
  if (invoice.userId !== null) await emitExtensionEvent('payment.completed', { invoiceId: invoice.id, orderId: invoice.orderId, userId: invoice.userId, totalMinor: invoice.paidAmountMinor.toString(), currency: invoice.currency })
  const { awardReferralForInvoice } = await import('@/modules/referrals/server/referrals')
  await awardReferralForInvoice(invoice.id).catch(error => logEvent('error', 'referral.reward_failed', { invoiceId: invoice.id, message: error instanceof Error ? error.message : 'unknown' }))
}
/**
 * Closes an open invoice for good and gives back the wallet credit reserved on it. The invoice is
 * claimed first (UNPAID or DRAFT to VOID): settlement claims the same states, so an invoice is
 * either paid or voided, never both, and the credit is only released for one that can no longer be
 * paid. `voided` is false when the invoice was not open any more (already paid, voided, refunded).
 * A release that fails leaves the invoice void with its credit still recorded; the order worker
 * releases it later (`recoverVoidInvoiceCredit`).
 */
export async function voidOpenInvoice(invoiceId: number, description?: string) {
  const claimed = await db.invoice.updateMany({ where: { id: invoiceId, status: { in: ['UNPAID', 'DRAFT'] }, baleCollections: { none: { receipt: { status: 'PENDING' } } } }, data: { status: 'VOID', paymentUrl: '' } })
  if (claimed.count !== 1) return { voided: false as const, released: 0, creditOk: true }
  const credit = await releaseInvoiceCredit(invoiceId, description).catch(error => ({ ok: false as const, message: error instanceof Error ? error.message : String(error) }))
  if (!credit.ok) logEvent('error', 'invoice.void_credit_release_failed', { invoiceId, message: credit.message })
  return { voided: true as const, released: credit.ok ? credit.released : 0, creditOk: credit.ok }
}

/** Worker step: void invoices whose reserved wallet credit was not given back (the release failed or never ran). */
export async function recoverVoidInvoiceCredit(limit = 20, now = new Date()) {
  const rows = await db.invoice.findMany({ where: { status: 'VOID', walletAppliedMinor: { gt: 0n }, updatedAt: { lte: new Date(now.getTime() - 10 * 60_000) } }, orderBy: { id: 'asc' }, take: Math.max(1, Math.min(100, Math.trunc(limit) || 20)), select: { id: true, number: true } })
  let released = 0
  let failed = 0
  for (const row of rows) {
    const credit = await releaseInvoiceCredit(row.id, `credit released ${row.number} (void)`).catch((error) => ({ ok: false as const, message: String(error) }))
    if (credit.ok) released++
    else { failed++; logEvent('error', 'invoice.void_credit_recovery_failed', { invoiceId: row.id, message: credit.message }) }
  }
  return { checked: rows.length, released, failed }
}

export async function releaseInvoiceCredit(invoiceId: number, description?: string) {
  return db.$transaction(async tx => {
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } })
    if (!invoice) return { ok: false as const, message: 'invoice not found', released: 0 }
    const currency = normalizeCurrency(invoice.currency)
    const creditMinor = invoice.walletAppliedMinor || toMinor(invoice.walletApplied || 0, currency)
    if (creditMinor <= 0n) return { ok: true as const, released: 0 }
    if (invoice.userId === null) return { ok: false as const, message: 'wallet credit requires an account', released: 0 }
    if (invoice.status === 'PAID') return { ok: false as const, message: 'a paid invoice keeps its credit', released: 0 }
    const claimed = await tx.invoice.updateMany({ where: { id: invoice.id, status: invoice.status, walletAppliedMinor: invoice.walletAppliedMinor }, data: { walletApplied: 0, walletAppliedMinor: 0n, ...(invoice.status === 'UNPAID' || invoice.status === 'DRAFT' ? { status: 'VOID', paymentUrl: '' } : {}) } })
    if (claimed.count !== 1) return { ok: false as const, message: 'invoice credit changed', released: 0 }
    const original = await tx.walletTx.findFirst({ where: {
      invoiceId: invoice.id, userId: invoice.userId, type: 'PURCHASE', status: 'DONE',
      OR: [{ currency, amountMinor: -creditMinor }, { currency: walletCurrency(currency), amountMinor: walletAmount(-creditMinor, currency) }],
    }, orderBy: { id: 'asc' } })
    const move = await moveWallet({ userId: invoice.userId, amount: minorToDecimal(creditMinor, currency), currency, type: 'REFUND', description: description || 'credit released for ' + invoice.number, orderId: invoice.orderId, invoiceId: invoice.id, idempotencyKey: 'invoice-credit-release:' + invoice.id, reversalOfId: original?.id }, tx)
    if (!move.ok) throw new Error(move.message || 'wallet credit release failed')
    return { ok: true as const, released: minorToNumber(creditMinor, currency), balance: move.balance, currency }
  })
}

export async function recordProviderEvent(input: {
  provider: string
  event: string
  status: string
  gatewayId?: number | null
  orderId?: number | null
  invoiceId?: number | null
  userId?: number | null
  amount?: number | string
  currency?: string
  providerTxnId?: string
  cryptoCurrency?: string
  cryptoAmount?: string
  raw?: unknown
  eventKey?: string
}) {
  const currency = normalizeCurrency(input.currency || BASE_CURRENCY)
  const amountMinor = toMinor(input.amount || 0, currency)
  const data = {
    userId: input.userId ?? null,
    orderId: input.orderId ?? null,
    invoiceId: input.invoiceId ?? null,
    gatewayId: input.gatewayId ?? null,
    provider: input.provider,
    providerTxnId: input.providerTxnId || '',
    eventKey: input.eventKey || null,
    amount: legacyNumber(amountMinor, currency),
    amountMinor,
    currency,
    cryptoCurrency: input.cryptoCurrency || '',
    cryptoAmount: input.cryptoAmount || '',
    status: input.status,
    raw: JSON.stringify({ event: input.event, ...(input.raw as object) }),
    confirmedAt: input.status === 'CONFIRMED' ? new Date() : null,
  }
  if (input.eventKey) {
    return db.payment.upsert({ where: { eventKey: input.eventKey }, create: data, update: { raw: data.raw, status: data.status } })
  }
  return db.payment.create({ data })
}

export function safeCredentials(gateway: { apiKey: string; secretKey: string }) {
  return { apiKey: maskSecret(gateway.apiKey), secretKey: maskSecret(gateway.secretKey) }
}
