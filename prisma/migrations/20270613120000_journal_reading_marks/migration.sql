CREATE TABLE "JournalReadingMark" (
  "userId" INTEGER NOT NULL,
  "postId" INTEGER NOT NULL,
  "edition" TEXT NOT NULL,
  "percent" INTEGER NOT NULL,
  "postUpdatedAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JournalReadingMark_pkey" PRIMARY KEY ("userId", "postId", "edition"),
  CONSTRAINT "JournalReadingMark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "JournalReadingMark_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "JournalReadingMark_edition_check" CHECK ("edition" IN ('fa', 'en')),
  CONSTRAINT "JournalReadingMark_percent_check" CHECK ("percent" BETWEEN 1 AND 99)
);

CREATE INDEX "JournalReadingMark_userId_updatedAt_idx" ON "JournalReadingMark"("userId", "updatedAt");
CREATE INDEX "JournalReadingMark_postId_idx" ON "JournalReadingMark"("postId");
