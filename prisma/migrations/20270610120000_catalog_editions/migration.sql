CREATE TABLE "CatalogEdition" (
  "type" TEXT NOT NULL,
  "itemId" INTEGER NOT NULL CHECK ("itemId" > 0),
  "locale" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "sourceHash" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "editedBy" INTEGER NOT NULL,
  "liveHash" TEXT NOT NULL DEFAULT '',
  "liveTitle" TEXT NOT NULL DEFAULT '',
  "liveSummary" TEXT NOT NULL DEFAULT '',
  "liveBody" TEXT NOT NULL DEFAULT '',
  "publishedBy" INTEGER,
  "publishedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CatalogEdition_pkey" PRIMARY KEY ("type", "itemId", "locale"),
  CONSTRAINT "CatalogEdition_live_check" CHECK ("publishedAt" IS NULL OR ("publishedBy" IS NOT NULL AND "liveHash" <> '' AND "liveTitle" <> ''))
);
CREATE INDEX "CatalogEdition_locale_publishedAt_idx" ON "CatalogEdition" ("locale", "publishedAt");
