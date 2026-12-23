import { Prisma } from '@prisma/client'
import { payOperationalAlertRules as rules, type PayOperationalAlerts } from '@/modules/billing/domain/pay-reconciliation-day'
import { smsInstanceId, smsWatchMs } from '../transfer-operations/sms-health'
import { payUtcTimestamp } from '../utc-timestamp'

// These fields use the frozen SMS binding written by the collection owner.
export const smsTypeMarker = '"SMS"'
export const smsBindingMarker = '"sms":[{'

type RejectionBucket = {
  sourceId: string; sourceLabel: string; bankAccountId: number; version: number
  instanceId: string; received: bigint; rejected: bigint; lastRejectedAt: Date
}

async function rejectedSources(tx: Prisma.TransactionClient, since: Date, now: Date): Promise<PayOperationalAlerts['rejectedSources']> {
  const rows = await tx.$queryRaw<RejectionBucket[]>(Prisma.sql`
    SELECT s."id" AS "sourceId", s."label" AS "sourceLabel", s."bankAccountId", s."version",
      n."instanceId", count(*) AS received,
      count(*) FILTER (WHERE n."status" IN ('REJECTED', 'CONFLICT')) AS rejected,
      max(n."receivedAt") FILTER (WHERE n."status" IN ('REJECTED', 'CONFLICT')) AS "lastRejectedAt"
    FROM "PayBaleNotice" n
    JOIN "PaySmsSource" s ON s."id" = n."smsSourceId" AND s."bankAccountId" = n."bankAccountId"
    JOIN "BankAccount" b ON b."id" = s."bankAccountId"
    WHERE n."sourceType" = 'SMS' AND n."receivedAt" BETWEEN ${payUtcTimestamp(since)} AND ${payUtcTimestamp(now)}
      AND s."active" AND s."verified" AND b."active" AND b."archivedAt" IS NULL
    GROUP BY s."id", n."instanceId"
    HAVING count(*) FILTER (WHERE n."status" IN ('REJECTED', 'CONFLICT')) >= ${rules.rejectionMinimum}
    ORDER BY "lastRejectedAt" DESC, "sourceId" ASC, n."instanceId" ASC
  `)
  // Match the monitor's current-revision rule before counting or applying the example cap.
  const current = rows.filter(row => row.instanceId === smsInstanceId({ id: row.sourceId, version: row.version })
    && row.rejected * 100n >= row.received * BigInt(rules.rejectionPercent))
  return {
    total: current.length,
    items: current.slice(0, rules.exampleLimit).map(row => ({
      sourceId: row.sourceId,
      sourceLabel: row.sourceLabel,
      bankAccountId: row.bankAccountId,
      received: Number(row.received),
      rejected: Number(row.rejected),
      lastRejectedAt: row.lastRejectedAt.toISOString(),
    })),
  }
}

type Unmatched = {
  noticeId: string; sourceId: string; sourceLabel: string; amountMinor: bigint; receivedAt: Date; total: bigint
}

async function unmatchedSms(tx: Prisma.TransactionClient, since: Date, now: Date): Promise<PayOperationalAlerts['unmatchedSms']> {
  const rows = await tx.$queryRaw<Unmatched[]>(Prisma.sql`
    SELECT n."id" AS "noticeId", s."id" AS "sourceId", s."label" AS "sourceLabel",
      n."amountMinor", n."receivedAt", count(*) OVER () AS total
    FROM "PayBaleNotice" n
    JOIN "PaySmsSource" s ON s."id" = n."smsSourceId"
    LEFT JOIN "PayTransferReview" r ON r."noticeId" = n."id"
    WHERE n."sourceType" = 'SMS' AND n."status" = 'ORIGINAL_TRANSFER' AND n."direction" = 'CREDIT'
      AND n."amountMinor" > 0 AND n."receivedAt" BETWEEN ${payUtcTimestamp(since)} AND ${payUtcTimestamp(now)}
      AND (r."noticeId" IS NULL OR (r."status" = 'OPEN' AND r."collectionId" IS NULL))
      AND NOT EXISTS (
        SELECT 1 FROM "PayBaleCollection" c
        WHERE c."noticeId" = n."id" OR (c."collectedRial" = n."amountMinor" AND c."bankAccountId" = n."bankAccountId")
      )
    ORDER BY n."receivedAt" DESC, n."id" DESC
    LIMIT ${rules.exampleLimit}
  `)
  return {
    total: Number(rows[0]?.total ?? 0n),
    items: rows.map(row => ({
      noticeId: row.noticeId, sourceId: row.sourceId, sourceLabel: row.sourceLabel,
      amountRial: row.amountMinor.toString(), receivedAt: row.receivedAt.toISOString(),
    })),
  }
}

type DelayedReview = {
  paymentId: string; order: string; merchant: string; since: Date
  timeBasis: PayOperationalAlerts['delayedReview']['items'][number]['timeBasis']
  reason: string | null; total: bigint
}

async function delayedReview(tx: Prisma.TransactionClient, now: Date): Promise<PayOperationalAlerts['delayedReview']> {
  const cutoff = new Date(+now - rules.reviewMinutes * 60_000)
  const smsCutoff = new Date(+now - smsWatchMs)
  const rows = await tx.$queryRaw<DelayedReview[]>(Prisma.sql`
    WITH pending_review AS (
      SELECT r."invoiceId", r."createdAt" AS since, 'RECEIPT' AS "timeBasis",
        NULL::text AS reason, r."id"::text AS "evidenceId"
      FROM "PaymentReceipt" r WHERE r."status" = 'PENDING' AND r."createdAt" <= ${payUtcTimestamp(cutoff)}
      UNION ALL
      SELECT c."invoiceId", COALESCE(n."receivedAt", r."createdAt", c."createdAt") AS since,
        CASE WHEN n."receivedAt" IS NOT NULL THEN 'SMS'
             WHEN r."createdAt" IS NOT NULL THEN 'RECEIPT'
             ELSE 'REQUEST' END AS "timeBasis",
        c."reviewReason" AS reason, c."id" AS "evidenceId"
      FROM "PayBaleCollection" c
      LEFT JOIN "PayBaleNotice" n ON n."id" = c."noticeId"
      LEFT JOIN "PaymentReceipt" r ON r."id" = c."receiptId"
      WHERE c."status" = 'REVIEW' AND COALESCE(n."receivedAt", r."createdAt", c."createdAt") <= ${payUtcTimestamp(cutoff)}
    ),
    cases AS (
      SELECT DISTINCT ON (p."id") p."id" AS "paymentId", p."externalId" AS "order",
        m."name" AS merchant, pending.since, pending."timeBasis", pending.reason
      FROM pending_review pending
      JOIN "Invoice" i ON i."id" = pending."invoiceId" AND i."status" = 'UNPAID'
      JOIN "PayPayment" p ON p."invoiceId" = i."id" AND p."status" = 'PENDING'
      JOIN "PayMerchant" m ON m."id" = p."merchantId"
      WHERE NOT EXISTS (
        SELECT 1 FROM "PayBaleCollection" c
        JOIN "PaymentReceipt" r ON r."id" = c."receiptId" AND r."status" = 'PENDING'
        WHERE c."invoiceId" = i."id" AND c."status" = 'UNDER_REVIEW' AND c."noticeId" IS NULL
          AND r."createdAt" <= ${smsCutoff}
          AND strpos(c."sourceTypes", ${smsTypeMarker}) > 0
          AND strpos(c."sourceBindings", ${smsBindingMarker}) > 0
      )
      ORDER BY p."id", pending.since ASC, pending."timeBasis" ASC, pending."evidenceId" ASC
    )
    SELECT *, count(*) OVER () AS total FROM cases ORDER BY since ASC, "paymentId" ASC
    LIMIT ${rules.exampleLimit}
  `)
  return {
    total: Number(rows[0]?.total ?? 0n),
    items: rows.map(row => ({
      paymentId: row.paymentId, order: row.order, merchant: row.merchant, since: row.since.toISOString(),
      timeBasis: row.timeBasis, reason: row.reason && /^[A-Z0-9_]{1,80}$/.test(row.reason) ? row.reason : null,
    })),
  }
}

/** Project existing observations and open review work. No match or settlement command runs here. */
export async function operationalAlerts(tx: Prisma.TransactionClient, now: Date): Promise<PayOperationalAlerts> {
  const since = new Date(+now - rules.windowHours * 3_600_000)
  const [rejected, unmatched, delayed] = await Promise.all([
    rejectedSources(tx, since, now),
    unmatchedSms(tx, since, now),
    delayedReview(tx, now),
  ])
  return { rejectedSources: rejected, unmatchedSms: unmatched, delayedReview: delayed }
}
