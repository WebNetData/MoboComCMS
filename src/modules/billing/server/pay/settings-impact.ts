import type { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import type { PaySettingsImpact } from '@/modules/billing/domain/pay-admin-impact'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { payContext, payTransaction, type PayActor } from './context'
import { paySettings } from './settings'
import { terminalBankAccountIssue, terminalBankAccounts } from './bale/collection-context'
import { storedGatewayPolicy } from '@/modules/billing/domain/pay-gateway-access'
import { payUtcTimestamp } from './utc-timestamp'

function pendingPayment(now: Date): Prisma.PayPaymentWhereInput {
  return { status: { in: ['PENDING', 'UNDER_REVIEW'] }, OR: [
    { expiresAt: { gt: now } },
    { invoice: { receipts: { some: { status: 'PENDING' } } } },
  ] }
}

function openQuote(now: Date): Prisma.PayBaleCollectionWhereInput {
  return { invoice: { status: 'UNPAID' }, OR: [
    { status: 'PENDING', expiresAt: { gt: now } },
    { status: 'UNDER_REVIEW' },
    { status: 'REVIEW', OR: [{ noticeId: null }, { notice: { OR: [{ transferReview: null }, { transferReview: { status: 'OPEN' } }] } }] },
    { transferReviews: { some: { status: 'OPEN' } } },
  ] }
}

const terminalPreview = { id: true, name: true, active: true, merchant: { select: { id: true, name: true } } } as const
const bankPreview = { bankName: true, collectionUse: true, archivedAt: true, cardNumber: true } as const
const cardSuffix = (cardNumber: string) => cardNumber.replace(/\D/g, '').slice(-4)
const bindingLimit = 12

function relevantPayments(tx: Prisma.TransactionClient, where: Prisma.PayPaymentWhereInput) {
  return tx.payPayment.findMany({ where, take: bindingLimit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, externalId: true, invoice: { select: { number: true } } },
  })
}

export function bankSettingsImpact(actor: PayActor, id: number, purpose: string): Promise<PaySettingsImpact> {
  return payTransaction(async tx => {
    if ((await requirePerm(actor.req, 'gateways.manage', tx))?.id !== actor.id || actor.machine) throw new PayError('دسترسی مدیریت حساب بانکی لازم است', 403)
    const bank = await tx.bankAccount.findUnique({ where: { id }, select: bankPreview })
    if (!bank) throw new PayError('حساب بانکی پیدا نشد', 404)
    const now = new Date()
    const terminals = { bankAccountId: id, archivedAt: null }
    const destination = { OR: [{ bankAccountId: id }, { assignedBankAccountId: id }] }
    const quotes = { ...openQuote(now), bankAccountId: id }
    const receipts = { bankAccountId: id, status: 'PENDING', invoice: { status: 'UNPAID' } }
    const paymentScope = { OR: [
      { AND: [destination, pendingPayment(now)] },
      { invoice: { baleCollections: { some: quotes } } },
      { invoice: { receipts: { some: { bankAccountId: id, status: 'PENDING', invoice: { status: 'UNPAID' } } } } },
    ] } satisfies Prisma.PayPaymentWhereInput
    const showNames = (await requirePerm(actor.req, 'mobocom-pay.manage', tx))?.id === actor.id
    const [terminalCount, list, openPayments, openQuotes, openReceipts, sources, settings, guardPayments, payments] = await Promise.all([
      tx.payTerminal.count({ where: terminals }),
      showNames ? tx.payTerminal.findMany({ where: terminals, select: terminalPreview, take: bindingLimit, orderBy: [{ name: 'asc' }, { id: 'asc' }] }) : [],
      tx.payPayment.count({ where: paymentScope }),
      tx.payBaleCollection.count({ where: quotes }),
      tx.paymentReceipt.count({ where: receipts }),
      tx.paySmsSource.count({ where: { bankAccountId: id, active: true } }),
      paySettings.read(tx),
      tx.payPayment.count({ where: { ...destination, status: 'PENDING', expiresAt: { gt: now } } }),
      showNames ? relevantPayments(tx, paymentScope) : [],
    ])
    return {
      kind: 'bank', subject: bank.bankName, accountLast4: cardSuffix(bank.cardNumber), current: bank.collectionUse, next: purpose,
      terminalCount, terminals: list, payments, openPayments, openQuotes, openReceipts, activeSources: sources,
      inPool: settings.bankAccountIds.includes(id),
      blocked: bank.archivedAt ? 'ARCHIVED' : openQuotes || openReceipts || guardPayments ? 'OPEN_WORK' : null,
    }
  })
}

export function terminalSettingsImpact(actor: PayActor, id: string, nextId: number | null): Promise<PaySettingsImpact> {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const row = await tx.payTerminal.findFirst({
      where: { id, archivedAt: null },
      select: { ...terminalPreview, bankAccountId: true, bankAccount: { select: bankPreview }, gatewayPolicy: true, merchant: { select: { id: true, name: true, gatewayPolicy: true } } },
    })
    if (!row) throw new PayError('پایانه پیدا نشد', 404)
    const payment = { terminalId: id }
    const now = new Date()
    const paymentScope = { ...payment, OR: [
      pendingPayment(now), { invoice: { baleCollections: { some: openQuote(now) } } },
      { invoice: { status: 'UNPAID', receipts: { some: { status: 'PENDING' } } } },
    ] } satisfies Prisma.PayPaymentWhereInput
    const [openPayments, openQuotes, openReceipts, next, payments] = await Promise.all([
      tx.payPayment.count({ where: paymentScope }),
      tx.payBaleCollection.count({ where: { AND: [openQuote(now), { invoice: { payCollection: payment } }] } }),
      tx.paymentReceipt.count({ where: { status: 'PENDING', invoice: { status: 'UNPAID', payCollection: payment } } }),
      nextId === null ? [] : terminalBankAccounts(tx, nextId),
      relevantPayments(tx, paymentScope),
    ])
    const chosen = next[0]
    const current = row.bankAccount
    const issue = nextId === null ? null : chosen
      ? terminalBankAccountIssue(chosen, storedGatewayPolicy(row.merchant.gatewayPolicy), storedGatewayPolicy(row.gatewayPolicy)) || null
      : 'حساب بانکی فعال پیدا نشد'
    return {
      kind: 'terminal', subject: row.name,
      current: current ? [current.bankName, cardSuffix(current.cardNumber) && '•••• ' + cardSuffix(current.cardNumber)].filter(Boolean).join(' · ') : null,
      next: chosen ? [chosen.bankName, chosen.cardLast4 && '•••• ' + chosen.cardLast4].filter(Boolean).join(' · ') : null,
      terminalCount: 1, terminals: [{ id, name: row.name, active: row.active, merchant: { id: row.merchant.id, name: row.merchant.name } }],
      payments, openPayments, openQuotes, openReceipts, blocked: issue ? 'DESTINATION' : null, issue,
    }
  })
}

export function smsSettingsImpact(actor: PayActor, id: string): Promise<PaySettingsImpact> {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const admin = await requirePerm(actor.req, 'mobocom-pay.manage', tx)
    if (!admin || admin.id !== actor.id || actor.machine) throw new PayError('دسترسی مدیریت پیامک لازم است', 403)
    const source = await tx.paySmsSource.findUnique({ where: { id }, select: { label: true, bankAccountId: true, ownerUserId: true, version: true } })
    if (!source) throw new PayError('منبع پیامک پیدا نشد', 404)
    if (source.ownerUserId !== actor.id && !actorHasFullAccess(admin)) throw new PayError('پیش‌نمایش تغییر برای مالک منبع یا مدیر کل در دسترس است', 403)
    const binding = JSON.stringify({ id, version: source.version })
    const now = new Date()
    const rows = await tx.$queryRaw<{ terminalId: string | null; quotes: number; payments: number; receipts: number }[]>`
      SELECT p."terminalId", COUNT(*)::int AS quotes, COUNT(DISTINCT p."id")::int AS payments,
        COUNT(*) FILTER (WHERE r."status" = 'PENDING')::int AS receipts
      FROM "PayBaleCollection" c
      JOIN "Invoice" i ON i."id" = c."invoiceId"
      LEFT JOIN "PayPayment" p ON p."invoiceId" = i."id"
      LEFT JOIN "PaymentReceipt" r ON r."id" = c."receiptId"
      LEFT JOIN "PayTransferReview" review ON review."noticeId" = c."noticeId"
      WHERE c."bankAccountId" = ${source.bankAccountId} AND i."status" = 'UNPAID'
        AND (
          (c."status" = 'PENDING' AND c."expiresAt" > ${payUtcTimestamp(now)}) OR c."status" = 'UNDER_REVIEW'
          OR (c."status" = 'REVIEW' AND (review."noticeId" IS NULL OR review."status" = 'OPEN'))
          OR EXISTS (SELECT 1 FROM "PayTransferReview" linked WHERE linked."collectionId" = c."id" AND linked."status" = 'OPEN')
        )
        AND strpos(c."sourceTypes", '"SMS"') > 0 AND strpos(c."sourceBindings", ${binding}) > 0
      GROUP BY p."terminalId"`
    const terminalIds = rows.flatMap(row => row.terminalId === null ? [] : [row.terminalId])
    const list = terminalIds.length ? await tx.payTerminal.findMany({
      where: { id: { in: terminalIds } }, select: terminalPreview, take: bindingLimit, orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }) : []
    const payments = await relevantPayments(tx, { invoice: { baleCollections: { some: {
      AND: [openQuote(now), { bankAccountId: source.bankAccountId, sourceTypes: { contains: '"SMS"' }, sourceBindings: { contains: binding } }],
    } } } })
    return {
      kind: 'sms', subject: source.label, version: source.version, terminalCount: terminalIds.length, terminals: list,
      payments,
      openPayments: rows.reduce((sum, row) => sum + row.payments, 0),
      openQuotes: rows.reduce((sum, row) => sum + row.quotes, 0),
      openReceipts: rows.reduce((sum, row) => sum + row.receipts, 0), blocked: null,
    }
  })
}
