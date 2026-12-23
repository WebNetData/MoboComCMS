import { Prisma } from '@prisma/client'
import { transferCardState, type TransferMonitor } from '@/modules/billing/domain/pay-transfer-operations'
import { payContext, payTransaction, type PayActor } from '../context'
import { requirePerm } from '@/modules/identity/server/access'
import { smsInstanceId, smsObservations, smsRejections, smsSourceInclude, smsSourceSignal, smsWatchMs } from './sms-health'
import { automaticSettlement, reviewedSettlement, merchantBankPayments, paidBotUndelivered } from './health-metrics'
import { payUtcTimestamp } from '../utc-timestamp'
import { smsRecentActivity } from './sms-activity'
import { smsConnection } from '@/modules/billing/domain/pay-sms-heartbeat'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { smsGatewayAccountIds } from '../bale/collection-context'
import { PayError } from '@/modules/billing/domain/pay'
import { smsRejectionAlert } from '@/modules/billing/domain/pay-sms-insights'
import { bankCapacityPools } from './capacity'

export function transferMonitor(actor: PayActor, noticeId?: string | null): Promise<TransferMonitor> {
  return payTransaction(async tx => {
    const { settings } = await payContext(actor, tx, 'mobocom-pay.manage')
    if (noticeId != null && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(noticeId)) {
      throw new PayError('شناسهٔ پیام معتبر نیست', 422)
    }
    const now = new Date(), since = new Date(now.getTime() - 86400000)
    const olderThanMinutes = 30
    const [observations, rejections, sms, confirmations, awaitingReview, overdue, oldest, pools, receipts, canSeeInvoices] = await Promise.all([
      smsObservations(tx, since),
      smsRejections(tx, since),
      tx.paySmsSource.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 101, include: smsSourceInclude }),
      tx.$queryRaw<{ count: bigint; p50: number | null; p95: number | null }[]>(Prisma.sql`SELECT count(*) AS count,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY GREATEST(0,EXTRACT(EPOCH FROM(c."paidAt"-n."sourceSentAt"))*1000)) FILTER (WHERE n."sourceType"='SMS' AND n."code" NOT LIKE 'SMS_FORWARDER%') AS p50,
        percentile_cont(0.95) WITHIN GROUP (ORDER BY GREATEST(0,EXTRACT(EPOCH FROM(c."paidAt"-n."sourceSentAt"))*1000)) FILTER (WHERE n."sourceType"='SMS' AND n."code" NOT LIKE 'SMS_FORWARDER%') AS p95
        FROM "PayBaleCollection" c LEFT JOIN "PayBaleNotice" n ON n."id"=c."noticeId"
        WHERE c."status"='PAID' AND c."paidAt" BETWEEN ${payUtcTimestamp(since)} AND ${payUtcTimestamp(now)}`),
      tx.payBaleCollection.count({ where: { status: { in: ['UNDER_REVIEW','REVIEW'] }, invoice: { status: 'UNPAID' } } }),
      tx.payBaleCollection.count({ where: { status: 'PENDING', expiresAt: { lt: now }, invoice: { status: 'UNPAID' } } }),
      tx.payBaleCollection.findFirst({ where: { status: { in: ['UNDER_REVIEW','REVIEW'] }, invoice: { status: 'UNPAID' } }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      bankCapacityPools(tx, settings.bale),
      tx.paymentReceipt.aggregate({
        where: { status: 'PENDING', createdAt: { lte: new Date(now.getTime() - olderThanMinutes * 60000) }, invoice: { kind: 'PAY_COLLECTION' } },
        _count: true, _min: { createdAt: true },
      }),
      requirePerm(actor.req, 'invoices.manage', tx),
    ])
    const sourcesTruncated = sms.length > 100
    if (sourcesTruncated) {
      sms.pop()
      // Keep the dashboard bounded, but allow an exact search on an older source.
      if (noticeId) {
        const hit = await tx.payBaleNotice.findFirst({
          where: { id: noticeId.toLowerCase(), sourceType: 'SMS', receivedAt: { gte: since, lte: now } },
          select: { smsSourceId: true, instanceId: true, bankAccountId: true },
        })
        if (hit?.smsSourceId && !sms.some(source => source.id === hit.smsSourceId)) {
          const extra = await tx.paySmsSource.findUnique({ where: { id: hit.smsSourceId }, include: smsSourceInclude })
          if (extra && hit.bankAccountId === extra.bankAccountId && hit.instanceId === smsInstanceId(extra)) sms.push(extra)
        }
      }
    }
    const accountIds = await smsGatewayAccountIds(tx, settings.bankAccountIds)
    const invoiceScope = canSeeInvoices ? {} : { payCollection: { isNot: null } }
    const operator = !actor.machine ? await requirePerm(actor.req, 'mobocom-pay.manage', tx) : null
    const recentMessages = await smsRecentActivity(tx, sms, since, invoiceScope, noticeId?.toLowerCase())
    // AuditLog.createdAt uses the DB clock. Use that same clock for its rolling window.
    const retries = sms.length ? await tx.$queryRaw<{ targetId: string; count: bigint }[]>(Prisma.sql`
      SELECT "targetId", count(*) AS count FROM "AuditLog"
      WHERE "action" = 'mobocom-pay.sms.duplicate' AND "targetType" = 'mobocom-pay'
        AND "createdAt" BETWEEN (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '24 hours' AND (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
        AND "targetId" IN (${Prisma.join(sms.map(smsInstanceId))})
      GROUP BY "targetId"
    `) : []
    // Same invoice visibility as the message detail. Only the exact linked notice
    // counts, never another message with the same amount or a manual settlement.
    const posted = await tx.$queryRaw<{ instanceId: string; confirmed: bigint }[]>(Prisma.sql`
      SELECT n."instanceId", count(*) AS confirmed
      FROM "PayBaleNotice" n JOIN "PayBaleCollection" c ON c."noticeId" = n."id"
      WHERE n."sourceType" = 'SMS' AND n."receivedAt" BETWEEN ${payUtcTimestamp(since)} AND ${payUtcTimestamp(now)}
        AND n."status" = 'ORIGINAL_TRANSFER'
        AND n."direction" = 'CREDIT' AND n."amountMinor" = c."collectedRial" AND n."bankAccountId" = c."bankAccountId"
        AND c."status" = 'PAID' AND c."settlementMethod" = 'AUTO'
        ${canSeeInvoices ? Prisma.empty : Prisma.sql`AND EXISTS (SELECT 1 FROM "PayPayment" p WHERE p."invoiceId" = c."invoiceId")`}
      GROUP BY n."instanceId"
    `)
    const [automatic, reviewed, botUndelivered, reasons] = await Promise.all([
      tx.payBaleCollection.count({ where: merchantBankPayments(automaticSettlement, now) }),
      tx.payBaleCollection.count({ where: merchantBankPayments(reviewedSettlement, now) }),
      tx.payPayment.count({ where: paidBotUndelivered }),
      tx.payBaleCollection.groupBy({ by: ['reviewReason'], where: {
        status: { in: ['UNDER_REVIEW', 'REVIEW'] }, reviewReason: { not: '' }, invoice: { ...invoiceScope, status: 'UNPAID' },
      }, _count: { reviewReason: true }, orderBy: { _count: { reviewReason: 'desc' } }, take: 6 }),
    ])
    const sources: TransferMonitor['sources'] = await Promise.all(sms.map(async source => {
      const instanceId = smsInstanceId(source)
      const observation = observations.find(row => row.smsSourceId === source.id && row.instanceId === instanceId)
      const signal = await smsSourceSignal(tx, source, accountIds.has(source.bankAccountId), now, invoiceScope, observation)
      const recent = Number(observation?.recent ?? 0), recentRejected = Number(observation?.recentRejected ?? 0)
      const notices = Number(observation?.count ?? 0), rejected = Number(observation?.rejected ?? 0)
      return {
        id: source.id, label: source.label, type: 'SMS', ...signal,
        insights: {
          bank: source.bankAccount.bankName, accountId: source.bankAccountId, autoEnabled: source.bankAccount.smsAutoVerify,
          deposits: Number(observation?.deposits ?? 0), debits: Number(observation?.debits ?? 0), paused: Number(observation?.paused ?? 0),
          duplicates: Number(retries.find(row => row.targetId === instanceId)?.count ?? 0),
          confirmed: Number(posted.find(row => row.instanceId === instanceId)?.confirmed ?? 0),
          recent, recentRejected,
          alert: source.active && source.verified && source.bankAccount.active && !source.bankAccount.archivedAt
            ? smsRejectionAlert(notices, rejected, recent, recentRejected) : null,
        },
        recentMessages: recentMessages.get(source.id) ?? [],
        connection: smsConnection(source, now, Boolean(operator && (source.ownerUserId === actor.id || actorHasFullAccess(operator)))),
        observed: Boolean(observation && +observation.last >= +now - smsWatchMs),
        lastReceivedAt: observation?.last.toISOString() ?? null,
        lastOutcome: !observation ? null : +observation.last === +(observation.lastRejected ?? -1) ? 'REJECTED' :
          +observation.last === +(observation.lastValid ?? -1) ? 'VALID' : 'OTHER',
        lastValidAt: observation?.lastValid?.toISOString() ?? null,
        notices, rejected,
        p95DeliveryMs: observation?.p95 == null ? null : Math.round(observation.p95),
        reasons: rejections.filter(row => row.smsSourceId === source.id && row.instanceId === instanceId)
          .map(row => ({ code: row.code, count: row._count._all }))
          .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)),
      }
    }))
    const accounts = await tx.bankAccount.findMany({
      where: { id: { in: [...accountIds] }, active: true, archivedAt: null, removedAt: null, cardNumber: { not: '' } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      take: 101,
      select: { id: true, bankName: true, cardNumber: true, smsAutoVerify: true, automaticRoutingPaused: true },
    })
    const cardHealth = {
      truncated: sourcesTruncated || accounts.length > 100,
      accounts: accounts.slice(0, 100).map(account => ({
        id: account.id, bankName: account.bankName, cardLast4: account.cardNumber.replace(/\D/g, '').slice(-4),
        rotationPaused: account.automaticRoutingPaused,
        state: transferCardState(account.smsAutoVerify, sources.filter(source => source.insights?.accountId === account.id), !sourcesTruncated),
      })),
    }
    return { asOf: now.toISOString(), windowHours: 24, sources, sourcesTruncated, cardHealth,
      merchantHealth: { automatic, reviewed, botUndelivered, reviewReasons: reasons.map(row => ({ code: row.reviewReason, count: row._count.reviewReason })) },
      receiptBacklog: { count: receipts._count, olderThanMinutes, oldestAt: receipts._min.createdAt?.toISOString() ?? null },
      totals: { received: observations.reduce((n,o) => n + Number(o.count), 0), paid: Number(confirmations[0].count), awaitingReview, overdue, oldestReviewAt: oldest?.createdAt.toISOString() || null, p50ConfirmationMs: confirmations[0].p50 === null ? null : Math.round(confirmations[0].p50), p95ConfirmationMs: confirmations[0].p95 === null ? null : Math.round(confirmations[0].p95) }, pools }
  })
}
