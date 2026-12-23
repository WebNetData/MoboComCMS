import { Prisma } from '@prisma/client'

/** Attach payment fees and recorded expenses to a settled invoice aliased as a. */
export function storeOrderCostJoins(asOf: Date) {
  const at = Prisma.sql`(${asOf}::timestamptz AT TIME ZONE 'UTC')`
  return Prisma.sql`
    LEFT JOIN LATERAL (
      SELECT CASE WHEN COUNT(*) > 0
        AND BOOL_AND(p.currency = a.currency AND (p."feeMinor" <> 0 OR p.fee = 0))
        THEN SUM(p."feeMinor")
        WHEN COUNT(*) = 0 AND a."walletAppliedMinor" >= a.gross THEN 0 END AS fee
      FROM "Payment" p
      WHERE p."invoiceId" = a."invoiceId" AND p.status = 'CONFIRMED' AND p."amountMinor" > 0
        AND COALESCE(p."confirmedAt", p."createdAt") <= ${at}
        AND COALESCE(p."eventKey", '') NOT LIKE 'store-adjustment:%'
    ) payment_cost ON true
    LEFT JOIN LATERAL (
      SELECT revision.version, revision.currency, revision."packagingMinor", revision."handlingMinor", revision."otherMinor", revision.note,
        revision."packagingMinor" + revision."handlingMinor" + revision."otherMinor" AS total
      FROM "StoreOrderOverhead" revision
      WHERE revision."orderId" = a."orderId" AND revision."recordedAt" <= ${at}
      ORDER BY revision.version DESC LIMIT 1
    ) overhead ON overhead.currency = a.currency
  `
}

/** Read one row per settled invoice from the supplied sales CTE. */
export function invoiceContributionCosts(source: Prisma.Sql, asOf: Date) {
  return Prisma.sql`
    SELECT a.*,
      CASE WHEN lines."allKnown" AND NOT a.restocked THEN lines.cost END AS goods,
      CASE WHEN EXISTS (SELECT 1 FROM "ShipmentConsolidationMember" c WHERE c."orderId" = a."orderId") THEN NULL
        WHEN s.id IS NOT NULL AND s.currency = a.currency AND s."costMinor" > 0 THEN s."costMinor"
        WHEN s.id IS NULL AND (lines.physical = false OR pickup.status = 'COLLECTED') THEN 0 END AS shipping,
      payment_cost.fee,
      overhead.version AS "overheadVersion", overhead."packagingMinor" AS packaging,
      overhead."handlingMinor" AS handling, overhead."otherMinor" AS other, overhead.note AS "overheadNote"
    FROM (${source}) a
    LEFT JOIN LATERAL (
      SELECT SUM(l."unitCostMinor"::numeric * l.quantity) AS cost,
        BOOL_AND(l."unitCostMinor" IS NOT NULL AND l.currency = a.currency AND l."sellerStatus" <> 'CANCELLED') AS "allKnown",
        BOOL_OR(l.kind = 'PHYSICAL') AS physical
      FROM "OrderLine" l WHERE l."orderId" = a."orderId"
    ) lines ON true
    LEFT JOIN "Shipment" s ON s."orderId" = a."orderId"
    LEFT JOIN "StorePickup" pickup ON pickup."orderId" = a."orderId"
    ${storeOrderCostJoins(asOf)}
  `
}

export type AllocatedOrderCosts = {
  knownPaymentFee: string
  knownOverheadCost: string
  ordersWithUnknownFee: number
  ordersWithUnknownOverhead: number
  ordersWithUnknownExtras: number
  marginAfterCosts: string | null
}
