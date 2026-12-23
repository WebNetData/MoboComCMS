ALTER TABLE "LoyaltyAccount" ADD COLUMN "leaderboardOptIn" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "LoyaltyAccount_leaderboardOptIn_lifetime_userId_idx"
    ON "LoyaltyAccount"("leaderboardOptIn", "lifetime" DESC, "userId");
