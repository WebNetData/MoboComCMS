ALTER TABLE "RepoRelease" ADD COLUMN "sectionTarget" TEXT;

ALTER TABLE "RepoRelease" ADD CONSTRAINT "RepoRelease_section_palette_check"
  CHECK ("sectionTarget" IS NULL OR ("runtime" = 'declarative' AND "sectionTarget" IN (
    'businesses', 'account', 'cloud', 'pay-merchant', 'admin', 'journal', 'music',
    'cinema', 'games', 'software', 'forum', 'store', 'community', 'support', 'crm',
    'retail', 'repair'
  )));
