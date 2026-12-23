ALTER TABLE "ContentTranslation" ADD COLUMN "liveSearchText" TEXT;

CREATE INDEX "ContentTranslation_search_body_pending_idx" ON "ContentTranslation" ("id")
  WHERE "liveSearchText" IS NULL AND "publishedAt" IS NOT NULL AND "publicationUpdated" IS NOT NULL;
