CREATE TABLE "ContentTranslation" (
  "id" SERIAL PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "pageId" INTEGER REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "postId" INTEGER REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "slug" TEXT NOT NULL DEFAULT '',
  "title" TEXT NOT NULL DEFAULT '',
  "summary" TEXT NOT NULL DEFAULT '',
  "document" TEXT NOT NULL DEFAULT '',
  "liveSlug" TEXT NOT NULL DEFAULT '',
  "liveTitle" TEXT NOT NULL DEFAULT '',
  "liveSummary" TEXT NOT NULL DEFAULT '',
  "liveDocument" TEXT NOT NULL DEFAULT '',
  "publishedAt" TIMESTAMP(3),
  "publicationUpdated" TIMESTAMP(3),
  "reviewedSource" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ContentTranslation_owner_check" CHECK (
    ("kind" = 'pages' AND "pageId" IS NOT NULL AND "postId" IS NULL)
    OR ("kind" = 'posts' AND "postId" IS NOT NULL AND "pageId" IS NULL)
  ),
  CONSTRAINT "ContentTranslation_publish_check" CHECK (
    "publishedAt" IS NULL OR (
      length("liveSlug") > 0 AND length("liveTitle") > 0 AND length("liveDocument") > 0
      AND "publicationUpdated" IS NOT NULL AND length("reviewedSource") > 0
    )
  )
);
CREATE UNIQUE INDEX "ContentTranslation_pageId_locale_key" ON "ContentTranslation"("pageId", "locale");
CREATE UNIQUE INDEX "ContentTranslation_postId_locale_key" ON "ContentTranslation"("postId", "locale");
CREATE UNIQUE INDEX "ContentTranslation_id_kind_locale_key" ON "ContentTranslation"("id", "kind", "locale");
CREATE INDEX "ContentTranslation_locale_kind_publishedAt_idx" ON "ContentTranslation"("locale", "kind", "publishedAt");

CREATE TABLE "ContentTranslationPath" (
  "kind" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "translationId" INTEGER NOT NULL,
  CONSTRAINT "ContentTranslationPath_pkey" PRIMARY KEY ("kind", "locale", "slug"),
  CONSTRAINT "ContentTranslationPath_translationId_kind_locale_fkey"
    FOREIGN KEY ("translationId", "kind", "locale") REFERENCES "ContentTranslation"("id", "kind", "locale")
    ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ContentTranslationPath_translationId_kind_locale_idx" ON "ContentTranslationPath"("translationId", "kind", "locale");
