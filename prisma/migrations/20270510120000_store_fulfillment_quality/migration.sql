CREATE TABLE "OrderLineQualityEvaluation" (
  "lineId" INTEGER PRIMARY KEY,
  "userId" INTEGER NOT NULL,
  "rating" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderLineQualityEvaluation_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "OrderLineQualityEvaluation_lineId_fkey"
    FOREIGN KEY ("lineId") REFERENCES "OrderLine" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OrderLineQualityEvaluation_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
