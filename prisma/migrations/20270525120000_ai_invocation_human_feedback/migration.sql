ALTER TABLE "AiInvocation" ADD COLUMN "humanFeedback" TEXT;

ALTER TABLE "AiInvocation" ADD CONSTRAINT "AiInvocation_humanFeedback_check"
  CHECK ("humanFeedback" IS NULL OR (
    "humanFeedback" IN ('useful', 'needs_changes') AND "purpose" = 'operations'
    AND "kind" = 'text' AND "status" = 'SUCCEEDED' AND "outcome" = 'format_valid'
  ));
