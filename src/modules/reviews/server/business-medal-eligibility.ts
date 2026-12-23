import { Prisma } from '@prisma/client'

/** Counts published experiences in either of the two owned business review stores. */
export async function hasPublishedBusinessExperience(reader: Prisma.TransactionClient, userId: number) {
  const [result] = await reader.$queryRaw<{ earned: boolean }[]>(Prisma.sql`
    SELECT (
      EXISTS (SELECT 1 FROM "ItemReview" review
        JOIN "BusinessProfile" profile ON profile."id" = review."itemId"
        WHERE review."userId" = ${userId} AND review."itemType" = 'business'
          AND review."status" = 'APPROVED' AND BTRIM(review."body") <> ''
          AND profile."status" = 'PUBLISHED' AND profile."kind" IN ('EXTERNAL', 'SITE'))
      OR EXISTS (SELECT 1 FROM "SellerReview" review
        JOIN "BusinessProfile" profile ON profile."sellerId" = review."sellerId"
        JOIN "Seller" seller ON seller."id" = review."sellerId"
        WHERE review."userId" = ${userId}
          AND review."status" = 'APPROVED' AND BTRIM(review."body") <> ''
          AND profile."status" = 'PUBLISHED' AND profile."kind" = 'SELLER' AND seller."status" = 'ACTIVE')
    ) AS earned
  `)
  return result.earned
}
