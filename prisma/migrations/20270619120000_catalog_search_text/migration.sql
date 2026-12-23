ALTER TABLE "CatalogEdition" ADD COLUMN "liveSearchText" TEXT;

CREATE INDEX "CatalogEdition_search_body_pending_idx" ON "CatalogEdition" ("type", "itemId", "locale")
  WHERE "liveSearchText" IS NULL AND "publishedAt" IS NOT NULL;
