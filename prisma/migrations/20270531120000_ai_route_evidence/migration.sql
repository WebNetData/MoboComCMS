ALTER TABLE "AiInvocation" ADD COLUMN "routeEvidence" TEXT;
CREATE INDEX "AiInvocation_route_evidence_idx" ON "AiInvocation" ("purpose", "routeEvidence", "startedAt");
