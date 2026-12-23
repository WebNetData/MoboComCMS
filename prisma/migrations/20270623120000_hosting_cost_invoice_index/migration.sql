-- Keep customer invoice history reads scoped and ordered while invoice writes continue.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Invoice_userId_issuedAt_id_idx"
    ON "Invoice"("userId", "issuedAt", "id");
