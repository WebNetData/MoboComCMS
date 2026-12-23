ALTER TABLE "Promotion"
    ADD COLUMN "clubPrizeEntryId" INTEGER,
    ADD COLUMN "clubScope" TEXT,
    ADD CONSTRAINT "Promotion_clubPrizeEntryId_fkey"
        FOREIGN KEY ("clubPrizeEntryId") REFERENCES "LoyaltyEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Promotion_club_coupon_shape" CHECK (
        ("clubPrizeEntryId" IS NULL AND "clubScope" IS NULL)
        OR ("clubPrizeEntryId" IS NOT NULL AND "clubScope" IS NOT NULL AND "clubScope" IN ('STORE', 'MEMBERSHIP')
            AND "kind" = 'FIXED' AND "currency" = 'IRT' AND "salesChannel" = 'ONLINE'
            AND "amountMinor" > 0 AND "minSubtotalMinor" >= "amountMinor"
            AND "maxUses" = 1 AND "perUserLimit" = 1 AND "reservedCount" BETWEEN 0 AND 1
            AND "planId" IS NULL AND "membershipPlanId" IS NULL AND NOT "membersOnly" AND "endsAt" IS NOT NULL)
    );

CREATE UNIQUE INDEX "Promotion_clubPrizeEntryId_key" ON "Promotion"("clubPrizeEntryId");

CREATE FUNCTION enforce_club_coupon_redemption() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    entry_id INTEGER;
    coupon_scope TEXT;
    reserved INTEGER;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW."promotionId" = OLD."promotionId" AND NEW."userId" = OLD."userId" AND NEW."orderId" = OLD."orderId"
            AND (NEW.status NOT IN ('RESERVED', 'USED') OR OLD.status IN ('RESERVED', 'USED')) THEN
            RETURN NEW;
        END IF;
    END IF;
    SELECT p."clubPrizeEntryId", p."clubScope", p."reservedCount" INTO entry_id, coupon_scope, reserved
    FROM "Promotion" p WHERE p.id = NEW."promotionId" AND p."clubPrizeEntryId" IS NOT NULL FOR UPDATE;
    IF entry_id IS NULL THEN RETURN NEW; END IF;

    IF NOT EXISTS (
        SELECT 1 FROM "LoyaltyEntry" e
        JOIN "User" u ON u.id = e."userId"
        JOIN "Order" o ON o.id = NEW."orderId"
        WHERE e.id = entry_id AND e.kind = 'PRIZE' AND e.points < 0
          AND e."userId" = NEW."userId" AND o."userId" = e."userId"
          AND u.status = 'ACTIVE' AND u."erasedAt" IS NULL
          AND o.currency = 'IRT' AND o."planId" IS NULL
          AND ((coupon_scope = 'STORE' AND o."productId" IS NOT NULL AND o.meta::jsonb->>'kind' = 'product')
            OR (coupon_scope = 'MEMBERSHIP' AND o."productId" IS NULL AND o.meta::jsonb->>'kind' = 'membership'
                AND o.meta::jsonb->>'gift' IS DISTINCT FROM 'true'))
    ) THEN
        RAISE EXCEPTION 'club coupon does not belong to this order and member' USING ERRCODE = '23514';
    END IF;
    IF NEW.status IN ('RESERVED', 'USED') AND (reserved <> 1 OR EXISTS (
        SELECT 1 FROM "PromotionRedemption" redemption
        WHERE redemption."promotionId" = NEW."promotionId" AND redemption.id IS DISTINCT FROM NEW.id
          AND redemption.status IN ('RESERVED', 'USED')
    )) THEN
        RAISE EXCEPTION 'club coupon has no additional redemption capacity' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "PromotionRedemption_club_coupon_scope"
    BEFORE INSERT OR UPDATE OF "promotionId", "userId", "orderId", status ON "PromotionRedemption"
    FOR EACH ROW EXECUTE FUNCTION enforce_club_coupon_redemption();
