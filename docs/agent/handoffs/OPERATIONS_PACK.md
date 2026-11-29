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

## Customer and payment follow-through — 2026-11-29

- **Pay** uses the daily report's canonical issue rows and the existing Billing
  audit owner. The operator opens an issue, assigns eligible Pay staff and
  selects a Tehran calendar deadline. The paged queue includes open cases from
  any report day and completed cases with their outcome. Evidence is captured
  when the case is opened. Assignment and resolution are versioned and do
  not change the report snapshot, the payment or the wallet.
- **Customer requests** combines paid Forms and qualifying Store service work.
  The tracker displays the first provable assignment time, current work stage
  and whether the existing ticket is waiting for a customer reply. A link is
  issued only when the ticket key, order and owner all agree. Historic
  acceptance without a timestamp in an event or fulfilled audit stays
  unrecorded. Forms and Store can be enabled independently.
- **CRM** attaches follow-ups to an existing payment, support ticket, repair
  submission or cloud service in the customer's activity. The module owner
  checks the exact resource and current viewer or assignee authority.
  Completion requires an outcome in the same CRM profile. If original access
  ends, the task hides its contextual title, link and outcome and permits the
  assigned staff or full Admin to cancel it. Existing generic and opportunity
  follow-ups continue to use their established routes and behavior.
- **Cloud** shows the current term's amount, due/expiration date, invoice and
  known recovery state in the existing member workspace. An available
  invoice is offered again in place. Admin sees the renewal attempts, linked
  invoices and operational failure summaries in the focused service view.
  A retry of a paid renewal runs the same owned job under its existing lease
  and backoff. Checkout serializes new orders for a quoted term. A complete
  wallet debit, invoice settlement and fulfillment job are committed together.
  Fulfillment locks the service and resolves its action and any refund in the
  same transaction. A late payment against a replaced term returns to the
  wallet once. Older orders retain their original renewal behavior.

Migration `20270418220000_contextual_operations_followup` adds the Pay case table
and optional CRM source columns and outcome. Historical generic follow-ups
keep their null source and empty result. A code rollback can leave the
additive migration and saved cases in place so operations can resume when the
new code returns. No production migration or outside provider activity took
place.

### Verification

- All 17 connected Pay checks passed on a fresh disposable PostgreSQL schema.
  The daily suite checked unknown source rejection, assignment and resolution
  races, cross-day carryover and unchanged financial snapshots.
- Connected checks for customer expert orders, CRM follow-ups/queue/opportunities,
  Hosting renewal/operations/services and the Cloud workspace passed. The
  renewal test covers concurrent customer/scheduler requests, two delivery
  workers, a late payment refund and wallet rollback when job insertion fails.
  Shared Pay checkout and the Store cart snapshot were also rechecked.
- Edge and scoped axe covered Pay and CRM, and the customer request list and
  order detail at 1440 px light/dark and 390 px dark. Hosting used the mobile
  overview/service and desktop Admin history panels, with an existing invoice
  resumed and a paid job recovered without a new Checkout request. The local evidence is in
  `var/operations-pack2/`, `var/service-order-tracker-browser/` and
  `var/hosting-renewal-pack/`.
- React Doctor had no blocking errors. Its advisory warnings include existing
  effect-based fetches and component complexity. The reviewed new async reads
  use AbortController guards. The browser used the checked-in SDS tokens.
- TypeScript, source syntax/imports, architecture, schema parity, money
  schema, migration manifest, security and audit checks passed. The staged
  Gitleaks scan and scoped OpenGrep raw-SQL rule had zero findings.
