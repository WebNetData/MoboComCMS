-- Non-secret buyer-owned service destinations. Paid inputs remain immutable snapshots.
CREATE TABLE "StoreServiceDestination" (
 "id" SERIAL PRIMARY KEY,
 "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 "label" TEXT NOT NULL,
 "email" TEXT NOT NULL DEFAULT '',
 "account" TEXT NOT NULL DEFAULT '',
 "region" TEXT NOT NULL DEFAULT '',
 "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "StoreServiceDestination_text_check" CHECK (
  length("label") BETWEEN 1 AND 80 AND length("email")<=190 AND
  length("account")<=120 AND length("region")<=80 AND
  ("email"<>'' OR "account"<>'' OR "region"<>'')
 )
);
CREATE INDEX "StoreServiceDestination_userId_id_idx" ON "StoreServiceDestination"("userId","id");
