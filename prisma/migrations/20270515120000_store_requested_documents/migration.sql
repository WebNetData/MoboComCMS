ALTER TABLE "OrderSecureRequest"
  DROP CONSTRAINT "OrderSecureRequest_shape",
  ADD CONSTRAINT "OrderSecureRequest_shape" CHECK (
    "kind" IN ('CODE','TEXT','DOCUMENT') AND "status" IN ('OPEN','ANSWERED','CONSUMED','CANCELLED') AND
    (("kind" = 'DOCUMENT' AND "encryptedValue" = '' AND ("status" <> 'ANSWERED' OR "answeredAt" IS NOT NULL)) OR
     ("kind" <> 'DOCUMENT' AND (
       ("status" = 'ANSWERED' AND "encryptedValue" <> '' AND "answeredAt" IS NOT NULL AND "consumedAt" IS NULL) OR
       ("status" <> 'ANSWERED' AND "encryptedValue" = '')
     )))
  );

CREATE TABLE "OrderSecureDocument" (
  "id" SERIAL PRIMARY KEY,
  "requestId" INTEGER NOT NULL,
  "version" INTEGER NOT NULL,
  "uploadKey" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "correction" TEXT,
  "encryptedBytes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "OrderSecureDocument_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "OrderSecureRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OrderSecureDocument_shape" CHECK (
    "version" BETWEEN 1 AND 3 AND "sizeBytes" BETWEEN 1 AND 2097152 AND "format" IN ('pdf','png','jpg') AND
    (("status" = 'SUBMITTED' AND "encryptedBytes" <> '' AND "correction" IS NULL AND "reviewedAt" IS NULL) OR
     ("status" = 'RETURNED' AND "encryptedBytes" = '' AND "correction" IS NOT NULL AND
       "correction" IN ('ILLEGIBLE','INCOMPLETE','WRONG_DOCUMENT') AND "reviewedAt" IS NOT NULL) OR
     ("status" IN ('ACCEPTED','CLOSED') AND "encryptedBytes" = '' AND "correction" IS NULL AND "reviewedAt" IS NOT NULL))
  )
);
CREATE UNIQUE INDEX "OrderSecureDocument_requestId_version_key" ON "OrderSecureDocument"("requestId", "version");
CREATE UNIQUE INDEX "OrderSecureDocument_requestId_uploadKey_key" ON "OrderSecureDocument"("requestId", "uploadKey");
CREATE UNIQUE INDEX "OrderSecureDocument_one_pending" ON "OrderSecureDocument"("requestId") WHERE "status" = 'SUBMITTED';
CREATE INDEX "OrderSecureDocument_status_id_idx" ON "OrderSecureDocument"("status", "id");
