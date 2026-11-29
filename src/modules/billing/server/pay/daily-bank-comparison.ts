import { Prisma } from '@prisma/client'
import type { DailyBankComparison, DailyBankEntry, DailyBankKind } from '@/modules/billing/domain/pay-reconciliation-day'

/** Payments are dated by confirmation. Incoming signals are dated independently. */
export async function dailyBankComparison(tx: Prisma.TransactionClient, day: string, filter?: { kind: DailyBankKind; id?: string; offset?: number }): Promise<DailyBankComparison> {
  const rows = await tx.$queryRaw<{ kind: DailyBankKind; count: number; expected: string; observed: string; entries: DailyBankEntry[]; fingerprint: string }[]>(Prisma.sql`
    WITH boundary AS (
      SELECT (${day}::date::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC' AS start,
        ((${day}::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'UTC' AS finish
    ), bankDay AS (
      SELECT e.* FROM "PayBankEvent" e CROSS JOIN boundary
      WHERE e."occurredAt" >= boundary.start AND e."occurredAt" < boundary.finish
    ), unmatched AS (
      SELECT * FROM bankDay WHERE "status" = 'UNMATCHED'
    ), confirmed AS (
      SELECT p."id", p."externalId" AS "order", i."number" AS invoice, b."bankName" AS bank,
        COALESCE(c."paidCollectedRial", p."totalMinor") AS expected,
        proof.amount AS observed, proof.source,
        COALESCE(NULLIF(proof.reference, ''), p."transferReference", '') AS reference,
        proof.at < boundary.start OR proof.at >= boundary.finish AS "differentDay",
        proof.at AS "evidenceAt",
        b."id" AS "bankAccountId",
        p."paidAt" AS at
      FROM "PayPayment" p CROSS JOIN boundary
      LEFT JOIN "Invoice" i ON i."id" = p."invoiceId"
      LEFT JOIN LATERAL (
        SELECT "bankAccountId", "paidCollectedRial", "noticeId", "settlementMethod" FROM "PayBaleCollection"
        WHERE "invoiceId" = i."id" AND "status" = 'PAID'
        ORDER BY "paidAt" DESC NULLS LAST, "id" DESC LIMIT 1
      ) c ON true
      LEFT JOIN "PayBankEvent" e ON e."paymentId" = p."id" AND e."status" = 'MATCHED'
      LEFT JOIN "PayBaleNotice" n ON n."id" = c."noticeId" AND c."settlementMethod" IN ('AUTO', 'REVIEWED_NOTICE')
        AND n."sourceType" = 'SMS' AND n."direction" = 'CREDIT' AND n."bankAccountId" = c."bankAccountId"
      LEFT JOIN LATERAL (
        SELECT candidate.* FROM (VALUES
          ('BANK', e."amountMinor", e."transferReference", e."occurredAt", 0),
          ('SMS', n."amountMinor", n."transferReference", n."receivedAt", 1)
        ) candidate(source, amount, reference, at, priority)
        WHERE candidate.amount IS NOT NULL
        ORDER BY (candidate.amount <> COALESCE(c."paidCollectedRial", p."totalMinor")) DESC, priority
        LIMIT 1
      ) proof ON true
      JOIN "BankAccount" b ON b."id" = COALESCE(c."bankAccountId", e."bankAccountId", p."bankAccountId")
      WHERE p."status" = 'PAID' AND p."paidAt" >= boundary.start AND p."paidAt" < boundary.finish
        AND (c."bankAccountId" IS NOT NULL OR e."id" IS NOT NULL OR p."gatewayAttemptProvider" = 'CARD_TRANSFER')
    ), attestations AS (
      SELECT DISTINCT ON (p."id") p."id" AS "paymentId", e."id", e."amountMinor", e."transferReference", e."occurredAt"
      FROM "PayBankEvent" e JOIN confirmed p ON p."id" = e."targetPaymentId" AND p."bankAccountId" = e."bankAccountId"
      WHERE p.observed IS NULL AND e."status" = 'UNMATCHED'
      ORDER BY p."id", (p.expected <> e."amountMinor") DESC, e."occurredAt" DESC, e."id"
    ), paid AS (
      SELECT p."id", p."order", p.invoice, p.bank, p.expected, COALESCE(d."amountMinor", p.observed) AS observed,
        CASE WHEN d."id" IS NOT NULL THEN 'BANK' ELSE p.source END AS source,
        COALESCE(d."transferReference", p.reference) AS reference, p."differentDay", p.at,
        d."id" IS NOT NULL AS attested, COALESCE(d."occurredAt", p."evidenceAt") AS "evidenceAt"
      FROM confirmed p LEFT JOIN attestations d ON p."id" = d."paymentId"
    ), comparisons AS (
      SELECT CASE WHEN observed IS NULL THEN 'NO_EVIDENCE' WHEN expected <> observed THEN 'AMOUNT_MISMATCH'
        WHEN attested THEN 'BANK_ATTESTED' WHEN "differentDay" THEN 'DATE_SHIFT' WHEN source = 'BANK' THEN 'BANK_MATCHED' ELSE 'SMS_MATCHED' END AS kind,
        "id", "id" AS "paymentId", "order", invoice, bank, expected, observed, source, reference, at, "evidenceAt"
      FROM paid
      UNION ALL
      SELECT 'BANK_ACTIVITY', e."id", NULL, NULL, NULL, b."bankName", NULL, e."amountMinor",
        'BANK', e."transferReference", e."occurredAt", NULL
      FROM bankDay e JOIN "BankAccount" b ON b."id" = e."bankAccountId"
      UNION ALL
      SELECT 'UNLINKED_BANK', e."id", p."id", p."externalId", i."number", b."bankName", NULL, e."amountMinor",
        'BANK', e."transferReference", e."occurredAt", NULL
      FROM unmatched e
      JOIN "BankAccount" b ON b."id" = e."bankAccountId"
      LEFT JOIN "PayPayment" p ON p."id" = e."targetPaymentId"
      LEFT JOIN "Invoice" i ON i."id" = p."invoiceId"
      WHERE NOT EXISTS (SELECT 1 FROM attestations d WHERE d."id" = e."id")
      UNION ALL
      SELECT 'UNLINKED_SMS', n."id", p."id", p."externalId", i."number", b."bankName", NULL, n."amountMinor",
        'SMS', n."transferReference", n."receivedAt", NULL
      FROM "PayBaleNotice" n CROSS JOIN boundary
      JOIN "BankAccount" b ON b."id" = n."bankAccountId"
      LEFT JOIN "PayBaleCollection" linked ON linked."noticeId" = n."id"
      LEFT JOIN "PayTransferReview" review ON review."noticeId" = n."id"
      LEFT JOIN "PayBaleCollection" candidate ON candidate."id" = COALESCE(linked."id", review."collectionId")
      LEFT JOIN "PayPayment" p ON p."invoiceId" = candidate."invoiceId"
      LEFT JOIN "Invoice" i ON i."id" = p."invoiceId"
      WHERE n."sourceType" = 'SMS' AND n."status" = 'ORIGINAL_TRANSFER' AND n."direction" = 'CREDIT'
        AND n."receivedAt" >= boundary.start AND n."receivedAt" < boundary.finish
        AND (candidate."id" IS NULL OR p."id" IS NOT NULL)
        AND COALESCE(review."status", 'OPEN') = 'OPEN'
        AND NOT (COALESCE(linked."status", '') = 'PAID' AND COALESCE(linked."settlementMethod", '') IN ('AUTO', 'REVIEWED_NOTICE'))
    ), ranked AS (
      SELECT *, row_number() OVER(PARTITION BY kind ORDER BY at DESC, "id") AS position
      FROM comparisons
      ${filter ? Prisma.sql`WHERE kind = ${filter.kind} ${filter.id === undefined ? Prisma.empty : Prisma.sql`AND "id" = ${filter.id}`}` : Prisma.empty}
    )
    SELECT kind, count(*)::int AS count, coalesce(sum(expected), 0)::text AS expected, coalesce(sum(observed), 0)::text AS observed,
      coalesce(jsonb_agg(jsonb_build_object('id', "id", 'paymentId', "paymentId", 'order', "order", 'invoice', invoice,
        'bank', bank, 'expected', expected::text, 'observed', observed::text, 'source', source,
        'reference', reference, 'at', to_char(at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'evidenceAt', to_char("evidenceAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) ORDER BY position)
        FILTER (WHERE position BETWEEN ${(filter?.offset ?? 0) + 1} AND ${(filter?.offset ?? 0) + 15} AND kind NOT IN ('BANK_MATCHED', 'SMS_MATCHED', 'BANK_ACTIVITY')), '[]'::jsonb) AS entries,
      md5(string_agg(row_to_json(ranked)::text, '' ORDER BY position)) AS fingerprint
    FROM ranked GROUP BY kind ORDER BY kind
  `)
  const groups = Object.fromEntries(rows.map(({ kind, count, expected, observed, entries }) => [kind, { count, expected, observed, entries }]))
  return { day, groups, fingerprint: rows.map(row => row.fingerprint).join(':') }
}
