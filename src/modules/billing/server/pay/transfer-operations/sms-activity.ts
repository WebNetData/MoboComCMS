import { Prisma } from '@prisma/client'
import type { TransferSmsMessage } from '@/modules/billing/domain/pay-transfer-operations'
import { invalidSmsCodePoints } from '@/modules/billing/domain/pay-sms-template'
import { smsInstanceId } from './sms-health'

function auditCodePoints(metadata: string): string[] {
  try {
    const values: unknown = JSON.parse(metadata).invalidCodePoints
    if (!Array.isArray(values)) return []
    return [...new Set(values.filter((value): value is string => {
      if (typeof value !== 'string' || !/^U\+[0-9A-F]{4,6}$/.test(value)) return false
      const point = Number.parseInt(value.slice(2), 16)
      return point <= 0x10ffff && invalidSmsCodePoints(String.fromCodePoint(point)).includes(value)
    }))].slice(0, 50)
  } catch { return [] }
}

/** Bounded current-version history, projected only after the monitor's manage guard. No matcher calls or writes. */
export async function smsRecentActivity(tx: Prisma.TransactionClient, sources: { id: string; version: number }[], since: Date, invoiceScope: Prisma.InvoiceWhereInput) {
  const result = new Map<string, TransferSmsMessage[]>()
  if (!sources.length) return result
  const ids = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM (
      SELECT "id", ROW_NUMBER() OVER (PARTITION BY "smsSourceId" ORDER BY "receivedAt" DESC, "id" DESC) AS position
      FROM "PayBaleNotice" WHERE "sourceType" = 'SMS' AND "receivedAt" >= ${since}
      AND ("smsSourceId", "instanceId") IN (${Prisma.join(sources.map(source => Prisma.sql`(${source.id}, ${smsInstanceId(source)})`))})
    ) recent WHERE position <= 5
  `)
  if (!ids.length) return result
  const notices = await tx.payBaleNotice.findMany({
    where: { id: { in: ids.map(row => row.id) } }, orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
    select: { id: true, smsSourceId: true, receivedAt: true, status: true, code: true, direction: true, amountMinor: true, bankAccountId: true },
  })
  const [audits, quotes] = await Promise.all([
    tx.auditLog.findMany({ where: { action: 'mobocom-pay.sms.received', targetType: 'mobocom-pay', targetId: { in: ids.map(row => row.id) } }, take: ids.length, orderBy: { id: 'desc' }, select: { targetId: true, metadata: true } }),
    tx.payBaleCollection.findMany({
      where: { collectedRial: { in: notices.flatMap(row => row.amountMinor === null ? [] : [row.amountMinor]) }, invoice: invoiceScope },
      select: { collectedRial: true, bankAccountId: true, noticeId: true, status: true, settlementMethod: true, invoice: { select: { number: true } } },
    }),
  ])
  const characters = new Map(audits.map(row => [row.targetId, auditCodePoints(row.metadata)]))
  const amounts = new Map(quotes.map(row => [row.collectedRial.toString(), row]))
  for (const notice of notices) {
    if (!notice.smsSourceId) continue
    const candidate = notice.amountMinor === null ? undefined : amounts.get(notice.amountMinor.toString())
    const quote = candidate?.bankAccountId === notice.bankAccountId ? candidate : undefined
    let outcome: TransferSmsMessage['outcome'] = 'UNRESOLVED'
    if (['REJECTED', 'CONFLICT'].includes(notice.status)) outcome = 'REJECTED'
    else if (notice.status === 'IGNORED' && notice.direction === 'DEBIT') outcome = 'DEBIT'
    else if (notice.status === 'ORIGINAL_TRANSFER' && notice.direction === 'CREDIT') {
      if (!quote) outcome = 'NO_QUOTE'
      else if (quote.status === 'PAID') outcome = quote.noticeId === notice.id && quote.settlementMethod === 'AUTO' ? 'AUTO_PAID' : 'PAID_ELSEWHERE'
      else if (['REVIEW', 'UNDER_REVIEW'].includes(quote.status)) outcome = 'REVIEW'
      else outcome = 'PENDING'
    }
    const item: TransferSmsMessage = {
      id: notice.id, receivedAt: notice.receivedAt.toISOString(), amountRial: notice.amountMinor?.toString() ?? null,
      code: notice.code, outcome, invoiceNumber: outcome === 'REJECTED' || outcome === 'DEBIT' ? null : quote?.invoice.number ?? null,
      invalidCodePoints: notice.code.replace(/^SMS_FORWARDER_/, '') === 'INVALID_MESSAGE' ? characters.get(notice.id) ?? [] : [],
    }
    result.set(notice.smsSourceId, [...(result.get(notice.smsSourceId) ?? []), item])
  }
  return result
}
