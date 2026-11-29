# Operations development pack — 2026-11-29

Continue in `.mobocom/pay-followup-impact` on `feat/pay-followup-impact`,
from `3b523393`. Scope and acceptance are in
[the scenario](../../specs/operations-pack/SPEC.md).

1. **Expert work**. Store Orders and Forms Inbox use the same Expert SLA desk.
   Managers set deadlines and can assign or release work. Specialists see
   unassigned work or their own queue and can claim a free item. The existing
   optional contextual ticket follows source ownership while it is open,
   unless Support assigned it independently.
2. **CRM profile**. The existing activity timeline adds explicit Billing
   payments and Hosting service records with source permission and module
   checks. The payment link opens the exact admin invoice; the Cloud link
   opens that exact service; repair links select the correct submission.
   Billing uses explicit user links and checks for conflicting ownership.
3. **Pay account replacement**. Full admins use Admin Bank Accounts to
   preview and confirm a one-transaction change to receiving pool, pinned
   gateways and affected terminals. Validate the replacement's purpose,
   active destination, verified source and bank-suffix ambiguity before a
   transaction with strict audit and a settings revision. Existing bound
   payment records and accepted or pending checkout quotes remain on their
   old destination. A previous payment that starts after cutover still
   resolves the old route through the audited swap and current source checks.
   The old account remains active for this work and other usages. Sources are
   configured separately, with no transfer of their credentials.
4. **Cloud operations**. The existing Hosting operations page shows
   expiring fixed-term services, renewal failures belonging to the current
   term and unfinished provisioning. Rows show the latest safe action and
   exact service history link. Existing actions stay in their own owner.
5. **Publication quality**. Section editor links open the shared dashboard
   for Magazine, Movies, Series, Games, Software and Store. It scans a
   page of drafts/scheduled or published items using owner checks, highlights
   missing requirements and useful recommendations and links to the exact
   editor field or panel. Manager and author scopes follow the source section.
   Existing public layouts and publish commands continue through their
   owners.

## Local verification

- On a new disposable PostgreSQL database, all 17 connected Pay checks
  passed. Re-ran the targeted replacement and collection cases after
  independent review added coverage for pre-existing unstarted payments
  and ambiguous SMS account suffixes. The expert, CRM and publication
  checks also passed on disposable PostgreSQL. Hosting passed its four
  renewal/operations/services/workspace connected checks in its own DB.
- Local Edge with scoped axe passed the expert claim flow, CRM-to-invoice
  link, bank preview and confirmation, publication-to-Games editor link
  and Hosting queues. Viewports were 1440 px light and dark and 390 px
  dark. Evidence is in `var/operations-pack/` and `var/hosting-attention/`.
  The cross-section publication check in the browser exercised Games.
- TypeScript, source, architecture, security and migration manifest checks
  passed. Gitleaks and a scoped OpenGrep raw-SQL rule reported zero findings.
  React Doctor returned zero blocking errors and advisory warnings.

No new schema migration in this batch. If the app is rolled back, an
already committed bank swap still needs the cutover-aware checkout until
the old pinned payments finish or are resolved. No funds, live accounts
or provider callbacks were used.
