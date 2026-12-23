-- Permit time-bounded capacity samples without scanning the permanent reservation ledger.
CREATE INDEX CONCURRENTLY "PayBaleCollection_createdAt_principalRial_idx" ON "PayBaleCollection"("createdAt", "principalRial");
