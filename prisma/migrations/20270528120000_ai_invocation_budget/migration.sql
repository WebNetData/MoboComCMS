ALTER TABLE "AiInvocation" ADD COLUMN "budgetTokens" INTEGER NOT NULL DEFAULT 0 CHECK ("budgetTokens" >= 0);
