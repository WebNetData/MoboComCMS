ALTER TABLE "ServiceIncident" ADD COLUMN "cloudArea" TEXT;

ALTER TABLE "ServiceIncident"
    ADD CONSTRAINT "ServiceIncident_cloud_scope_check"
    CHECK (
        "cloudArea" IS NULL
        OR (
            "cloudArea" IN ('GENERAL', 'HOSTING', 'SERVERS', 'DOMAINS')
            AND "panelId" IS NULL
            AND "status" IN ('INVESTIGATING', 'MAINTENANCE', 'RESOLVED', 'WITHDRAWN')
        )
    );

CREATE INDEX "ServiceIncident_cloudArea_status_updatedAt_idx"
    ON "ServiceIncident"("cloudArea", "status", "updatedAt");
